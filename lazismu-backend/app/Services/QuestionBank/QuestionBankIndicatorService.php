<?php

namespace App\Services\QuestionBank;

use App\Models\AssessmentType;
use App\Models\Indicator;
use App\Models\Question;
use App\Models\QuestionBankConfiguration;
use App\Models\QuestionBankConfigurationItem;
use App\Models\QuestionVersion;
use App\Models\User;
use App\Support\DeadlockRetry;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class QuestionBankIndicatorService
{
    public function __construct(
        private readonly QuestionBankPublicationValidator $publicationValidator,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function create(User $actor, array $data): Indicator
    {
        $actor = $this->authorizeSda($actor);
        $typeSnapshot = AssessmentType::query()
            ->where('code', $data['assessment_type'])
            ->where('is_active', true)
            ->firstOrFail();

        return $this->withUniqueConflictHandling(fn (): Indicator => DeadlockRetry::transaction(
            function () use ($actor, $data, $typeSnapshot): Indicator {
                $type = AssessmentType::query()
                    ->lockForUpdate()
                    ->findOrFail($typeSnapshot->id);

                if (! $type->is_active || $type->code !== $data['assessment_type']) {
                    throw ValidationException::withMessages([
                        'assessment_type' => 'Jenis asesmen tidak lagi aktif.',
                    ]);
                }

                $this->assertValidScale($data['scale_min'] ?? 1, $data['scale_max'] ?? 10);
                $configurations = $this->lockConfigurationsForType((int) $type->id);

                if ($configurations->contains(
                    fn (QuestionBankConfiguration $configuration): bool => $configuration->status
                        === QuestionBankConfiguration::STATUS_PUBLISHED,
                )) {
                    throw new ConflictHttpException(
                        'Indikator aktif baru tidak dapat ditambahkan saat konfigurasi jenis asesmen sudah PUBLISHED.',
                    );
                }

                $indicators = Indicator::query()
                    ->where('assessment_type_id', $type->id)
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();
                $displayOrder = $data['display_order'] ?? ((int) $indicators->max('display_order') + 1);

                return Indicator::query()->create([
                    'indicator_code' => $data['indicator_code'],
                    'assessment_type_id' => (int) $type->id,
                    'name' => $data['name'],
                    'description' => $data['description'] ?? null,
                    'weight' => $data['weight'],
                    'scale_min' => $data['scale_min'] ?? 1,
                    'scale_max' => $data['scale_max'] ?? 10,
                    'display_order' => $displayOrder,
                    'is_active' => true,
                    'created_by' => $actor->id,
                ])->load('assessmentType:id,code,name');
            },
        ));
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function update(User $actor, Indicator $indicator, array $data): Indicator
    {
        $actor = $this->authorizeSda($actor);
        $typeId = (int) $indicator->assessment_type_id;

        return $this->withUniqueConflictHandling(fn (): Indicator => DeadlockRetry::transaction(
            function () use ($indicator, $typeId, $data): Indicator {
                AssessmentType::query()->lockForUpdate()->findOrFail($typeId);
                $configurations = $this->lockConfigurationsForType($typeId);
                $lockedIndicator = $this->lockAndValidatePublishedConfigurations(
                    $typeId,
                    $indicator,
                    $configurations,
                    array_intersect_key($data, array_flip(['weight', 'scale_min', 'scale_max'])),
                );

                $lockedIndicator->fill($data)->save();

                return $lockedIndicator->load('assessmentType:id,code,name');
            },
        ));
    }

    public function deactivate(User $actor, Indicator $indicator): void
    {
        $this->authorizeSda($actor);
        $typeId = (int) $indicator->assessment_type_id;

        DeadlockRetry::transaction(function () use ($indicator, $typeId): void {
            AssessmentType::query()->lockForUpdate()->findOrFail($typeId);
            $configurations = $this->lockConfigurationsForType($typeId);
            $lockedIndicator = $this->lockAndValidatePublishedConfigurations(
                $typeId,
                $indicator,
                $configurations,
                ['is_active' => false],
            );

            $lockedIndicator->forceFill(['is_active' => false])->save();
        });
    }

    private function authorizeSda(User $actor): User
    {
        $currentActor = User::query()->with('role')->find($actor->getKey());

        if (! $currentActor?->is_active) {
            throw new AuthorizationException('Akun tidak aktif.');
        }

        if ($currentActor->role?->name !== 'sda') {
            throw new AuthorizationException('Akun tidak memiliki akses untuk tindakan ini.');
        }

        return $currentActor;
    }

    /**
     * @return Collection<int, QuestionBankConfiguration>
     */
    private function lockConfigurationsForType(int $assessmentTypeId): Collection
    {
        return QuestionBankConfiguration::query()
            ->where('assessment_type_id', $assessmentTypeId)
            ->orderBy('id')
            ->lockForUpdate()
            ->get();
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function lockAndValidatePublishedConfigurations(
        int $assessmentTypeId,
        Indicator $indicatorSnapshot,
        Collection $configurations,
        array $overrides,
    ): Indicator {
        $indicatorId = (int) $indicatorSnapshot->id;
        $publishedIds = $configurations
            ->filter(fn (QuestionBankConfiguration $configuration): bool => $configuration->status
                === QuestionBankConfiguration::STATUS_PUBLISHED)
            ->pluck('id')
            ->all();

        if ($publishedIds === []) {
            $lockedIndicator = Indicator::query()
                ->where('assessment_type_id', $assessmentTypeId)
                ->lockForUpdate()
                ->findOrFail($indicatorId);
            $this->assertValidScale(
                $overrides['scale_min'] ?? $lockedIndicator->scale_min,
                $overrides['scale_max'] ?? $lockedIndicator->scale_max,
            );

            return $lockedIndicator;
        }

        $publishedItemSnapshot = QuestionBankConfigurationItem::query()
            ->whereIn('configuration_id', $publishedIds)
            ->orderBy('id')
            ->get();
        $affectedConfigurationIds = $publishedItemSnapshot
            ->where('indicator_id', $indicatorId)
            ->pluck('configuration_id')
            ->unique()
            ->map(fn ($id): int => (int) $id)
            ->values()
            ->all();

        if ($affectedConfigurationIds === []) {
            $lockedIndicator = Indicator::query()
                ->where('assessment_type_id', $assessmentTypeId)
                ->lockForUpdate()
                ->findOrFail($indicatorId);
            $this->assertValidScale(
                $overrides['scale_min'] ?? $lockedIndicator->scale_min,
                $overrides['scale_max'] ?? $lockedIndicator->scale_max,
            );

            return $lockedIndicator;
        }

        $itemSnapshot = QuestionBankConfigurationItem::query()
            ->whereIn('configuration_id', $affectedConfigurationIds)
            ->orderBy('id')
            ->get();
        $activeIndicatorIds = Indicator::query()
            ->where('assessment_type_id', $assessmentTypeId)
            ->where('is_active', true)
            ->pluck('id')
            ->all();
        $indicators = $this->lockIndicators(array_merge(
            $activeIndicatorIds,
            $itemSnapshot->pluck('indicator_id')->all(),
            [$indicatorId],
        ));
        $lockedIndicator = $indicators->get($indicatorId);

        if (! $lockedIndicator instanceof Indicator) {
            throw new ConflictHttpException('Indikator berubah; muat ulang lalu coba lagi.');
        }

        $effectiveOverrides = array_replace([
            'weight' => $lockedIndicator->weight,
            'scale_min' => $lockedIndicator->scale_min,
            'scale_max' => $lockedIndicator->scale_max,
            'is_active' => (bool) $lockedIndicator->is_active,
        ], $overrides);
        $this->assertValidScale($effectiveOverrides['scale_min'], $effectiveOverrides['scale_max']);

        $questions = $this->lockQuestions($itemSnapshot->pluck('question_id')->all());
        $items = QuestionBankConfigurationItem::query()
            ->whereIn('id', $itemSnapshot->pluck('id')->all())
            ->orderBy('id')
            ->lockForUpdate()
            ->get();
        $versions = QuestionVersion::query()
            ->whereIn('id', $items->pluck('question_version_id')->all())
            ->orderBy('id')
            ->get()
            ->keyBy('id');

        try {
            foreach ($affectedConfigurationIds as $configurationId) {
                $this->publicationValidator->validate(
                    $assessmentTypeId,
                    $items->where('configuration_id', $configurationId)->values(),
                    $indicators,
                    $questions,
                    $versions,
                    [$indicatorId => $effectiveOverrides],
                    false,
                );
            }
        } catch (ValidationException $exception) {
            throw new ConflictHttpException(
                'Perubahan indikator akan membuat konfigurasi PUBLISHED tidak valid.',
                $exception,
            );
        }

        return $lockedIndicator;
    }

    /**
     * @param  array<int, int|string|null>  $ids
     * @return Collection<int, Indicator>
     */
    private function lockIndicators(array $ids): Collection
    {
        $ids = $this->sortedUniqueIds($ids);

        if ($ids === []) {
            return new Collection;
        }

        return Indicator::query()
            ->whereIn('id', $ids)
            ->orderBy('id')
            ->lockForUpdate()
            ->get()
            ->keyBy('id');
    }

    /**
     * @param  array<int, int|string>  $ids
     * @return Collection<int, Question>
     */
    private function lockQuestions(array $ids): Collection
    {
        $ids = $this->sortedUniqueIds($ids);

        if ($ids === []) {
            return new Collection;
        }

        return Question::query()
            ->whereIn('id', $ids)
            ->orderBy('id')
            ->lockForUpdate()
            ->get()
            ->keyBy('id');
    }

    /**
     * @param  array<int, int|string|null>  $ids
     * @return array<int, int>
     */
    private function sortedUniqueIds(array $ids): array
    {
        $ids = array_values(array_unique(array_filter(
            array_map('intval', $ids),
            fn (int $id): bool => $id > 0,
        )));
        sort($ids, SORT_NUMERIC);

        return $ids;
    }

    private function assertValidScale(string|int|float|null $minimum, string|int|float|null $maximum): void
    {
        $errors = [];

        if (! is_numeric($minimum) || (float) $minimum < 0) {
            $errors['scale_min'] = 'Batas minimum skala tidak boleh kurang dari nol.';
        }

        if (! is_numeric($maximum) || (float) $maximum <= 0) {
            $errors['scale_max'] = 'Batas maksimum skala harus lebih besar dari nol.';
        } elseif (is_numeric($minimum) && (float) $minimum >= (float) $maximum) {
            $errors['scale_max'] = 'Batas maksimum skala harus lebih besar dari batas minimum.';
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    /**
     * @param  callable(): mixed  $callback
     */
    private function withUniqueConflictHandling(callable $callback): mixed
    {
        try {
            return $callback();
        } catch (QueryException $exception) {
            if ((int) ($exception->errorInfo[1] ?? 0) === 1062) {
                throw new ConflictHttpException(
                    'Terjadi konflik data saat menyimpan indikator. Muat ulang lalu coba lagi.',
                    $exception,
                );
            }

            throw $exception;
        }
    }
}
