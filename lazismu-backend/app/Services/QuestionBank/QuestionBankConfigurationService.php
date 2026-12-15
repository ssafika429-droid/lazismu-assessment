<?php

namespace App\Services\QuestionBank;

use App\Models\AssessmentType;
use App\Models\AuditLog;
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
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class QuestionBankConfigurationService
{
    public function __construct(
        private readonly QuestionBankPublicationValidator $publicationValidator,
    ) {}

    public function list(User $actor, int $assessmentTypeId, int $perPage): LengthAwarePaginator
    {
        $this->authorizeSda($actor);
        AssessmentType::query()->findOrFail($assessmentTypeId);

        return QuestionBankConfiguration::query()
            ->with('assessmentType:id,code,name')
            // Ringkasan isi per versi untuk riwayat penerbitan (tanpa perubahan skema).
            ->withCount([
                'items',
                'items as score_items_count' => fn ($query) => $query->whereHas(
                    'questionVersion',
                    fn ($version) => $version->where('response_type', 'SCORE'),
                ),
                'items as text_items_count' => fn ($query) => $query->whereHas(
                    'questionVersion',
                    fn ($version) => $version->where('response_type', 'TEXT'),
                ),
            ])
            ->withCount(['items as indicators_count' => fn ($query) => $query->select(DB::raw('count(distinct indicator_id)'))])
            ->where('assessment_type_id', $assessmentTypeId)
            ->orderByDesc('version_number')
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();
    }

    public function published(User $actor, int $assessmentTypeId): QuestionBankConfiguration
    {
        $this->authorizeSda($actor);
        AssessmentType::query()->findOrFail($assessmentTypeId);

        $configuration = QuestionBankConfiguration::query()
            ->where('assessment_type_id', $assessmentTypeId)
            ->where('status', QuestionBankConfiguration::STATUS_PUBLISHED)
            ->firstOrFail();

        return $this->loadConfigurationItems($configuration);
    }

    public function show(User $actor, int $configurationId): QuestionBankConfiguration
    {
        $this->authorizeSda($actor);

        return $this->configurationWithItems($configurationId);
    }

    public function create(
        User $actor,
        int $assessmentTypeId,
        ?int $copyFromConfigurationId = null,
    ): QuestionBankConfiguration {
        $actor = $this->authorizeSda($actor);

        return $this->withUniqueConflictHandling(fn (): QuestionBankConfiguration => DeadlockRetry::transaction(
            function () use ($actor, $assessmentTypeId, $copyFromConfigurationId): QuestionBankConfiguration {
                AssessmentType::query()
                    ->lockForUpdate()
                    ->findOrFail($assessmentTypeId);

                $source = null;
                $sourceItems = new Collection;
                $questions = new Collection;
                $indicators = new Collection;
                $versions = new Collection;

                if ($copyFromConfigurationId !== null) {
                    $source = QuestionBankConfiguration::query()
                        ->lockForUpdate()
                        ->findOrFail($copyFromConfigurationId);

                    if ((int) $source->assessment_type_id !== $assessmentTypeId) {
                        throw ValidationException::withMessages([
                            'copy_from_configuration_id' => 'Konfigurasi sumber harus menggunakan jenis asesmen yang sama.',
                        ]);
                    }

                    if (! in_array($source->status, [
                        QuestionBankConfiguration::STATUS_DRAFT,
                        QuestionBankConfiguration::STATUS_PUBLISHED,
                        QuestionBankConfiguration::STATUS_SUPERSEDED,
                    ], true)) {
                        throw new ConflictHttpException('Status konfigurasi sumber tidak dapat disalin.');
                    }

                    $sourceItems = $source->items()->orderBy('id')->get();
                    $indicators = $this->lockIndicators(
                        $sourceItems->pluck('indicator_id')->all(),
                    );
                    $questions = $this->lockQuestions(
                        $sourceItems->pluck('question_id')->all(),
                    );
                    $versions = $this->loadVersions(
                        $sourceItems->pluck('question_version_id')->all(),
                    );

                    foreach ($sourceItems as $sourceItem) {
                        $question = $questions->get((int) $sourceItem->question_id);
                        $version = $versions->get((int) $sourceItem->question_version_id);
                        $indicator = $sourceItem->indicator_id === null
                            ? null
                            : $indicators->get((int) $sourceItem->indicator_id);

                        if ($question === null || $version === null) {
                            throw ValidationException::withMessages([
                                'copy_from_configuration_id' => 'Item konfigurasi sumber memiliki relasi yang tidak valid.',
                            ]);
                        }

                        if ($sourceItem->indicator_id !== null && $indicator === null) {
                            throw ValidationException::withMessages([
                                'copy_from_configuration_id' => 'Item konfigurasi sumber memiliki indikator yang tidak valid.',
                            ]);
                        }

                        $this->assertValidItemReferences(
                            $assessmentTypeId,
                            $question,
                            $version,
                            $indicator,
                        );
                    }
                }

                $versionNumber = (int) QuestionBankConfiguration::query()
                    ->where('assessment_type_id', $assessmentTypeId)
                    ->max('version_number') + 1;

                $configuration = QuestionBankConfiguration::query()->create([
                    'assessment_type_id' => $assessmentTypeId,
                    'version_number' => $versionNumber,
                    'status' => QuestionBankConfiguration::STATUS_DRAFT,
                    'published_at' => null,
                    'created_by' => $actor->id,
                ]);

                $this->writeAudit(
                    $actor,
                    $source === null ? 'CONFIGURATION_CREATE' : 'CONFIGURATION_COPY',
                    'question_bank_configurations',
                    (int) $configuration->id,
                    null,
                    [
                        'assessment_type_id' => $assessmentTypeId,
                        'version_number' => $versionNumber,
                        'status' => QuestionBankConfiguration::STATUS_DRAFT,
                        'copy_from_configuration_id' => $source === null ? null : (int) $source->id,
                    ],
                );

                foreach ($sourceItems as $sourceItem) {
                    $item = $configuration->items()->create([
                        'question_id' => (int) $sourceItem->question_id,
                        'question_version_id' => (int) $sourceItem->question_version_id,
                        'indicator_id' => $sourceItem->indicator_id === null
                            ? null
                            : (int) $sourceItem->indicator_id,
                        'is_required' => (bool) $sourceItem->is_required,
                        'display_order' => (int) $sourceItem->display_order,
                    ]);

                    $this->writeAudit(
                        $actor,
                        'CONFIGURATION_ITEM_COPY',
                        'question_bank_configuration_items',
                        (int) $item->id,
                        null,
                        $this->itemAuditData($item),
                    );
                }

                return $this->configurationWithItems((int) $configuration->id);
            },
        ));
    }

    public function publish(User $actor, int $configurationId): QuestionBankConfiguration
    {
        $actor = $this->authorizeSda($actor);
        $assessmentTypeId = $this->configurationTypeId($configurationId);

        return $this->withUniqueConflictHandling(fn (): QuestionBankConfiguration => DeadlockRetry::transaction(
            function () use ($actor, $configurationId, $assessmentTypeId): QuestionBankConfiguration {
                AssessmentType::query()
                    ->lockForUpdate()
                    ->findOrFail($assessmentTypeId);

                $configurations = QuestionBankConfiguration::query()
                    ->where('assessment_type_id', $assessmentTypeId)
                    ->where(function ($query) use ($configurationId): void {
                        $query->where('id', $configurationId)
                            ->orWhere('status', QuestionBankConfiguration::STATUS_PUBLISHED);
                    })
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();
                $configuration = $configurations->first(
                    fn (QuestionBankConfiguration $item): bool => (int) $item->id === $configurationId,
                );

                if (
                    $configuration === null
                    || (int) $configuration->assessment_type_id !== $assessmentTypeId
                ) {
                    throw new ConflictHttpException('Konfigurasi berubah; muat ulang lalu coba lagi.');
                }

                if ($configuration->status !== QuestionBankConfiguration::STATUS_DRAFT) {
                    throw new ConflictHttpException('Hanya konfigurasi DRAFT yang dapat dipublikasikan.');
                }

                if ($configuration->published_at !== null) {
                    throw new ConflictHttpException('Konfigurasi DRAFT memiliki waktu publikasi yang tidak valid.');
                }

                $latestVersion = (int) QuestionBankConfiguration::query()
                    ->where('assessment_type_id', $assessmentTypeId)
                    ->max('version_number');

                if ((int) $configuration->version_number !== $latestVersion) {
                    throw new ConflictHttpException('Hanya konfigurasi versi terbaru yang dapat dipublikasikan.');
                }

                $publishedConfigurations = $configurations->filter(
                    fn (QuestionBankConfiguration $item): bool => $item->status
                        === QuestionBankConfiguration::STATUS_PUBLISHED,
                );

                if ($publishedConfigurations->count() > 1) {
                    throw new ConflictHttpException('Terdapat lebih dari satu konfigurasi PUBLISHED untuk jenis asesmen ini.');
                }

                $itemSnapshot = $configuration->items()->orderBy('id')->get();
                $activeIndicatorIds = Indicator::query()
                    ->where('assessment_type_id', $assessmentTypeId)
                    ->where('is_active', true)
                    ->pluck('id')
                    ->all();
                $indicators = $this->lockIndicators(array_merge(
                    $activeIndicatorIds,
                    $itemSnapshot->pluck('indicator_id')->all(),
                ));
                $questions = $this->lockQuestions($itemSnapshot->pluck('question_id')->all());
                $items = $configuration->items()
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();
                $versions = $this->loadVersions($items->pluck('question_version_id')->all());

                $this->publicationValidator->validate(
                    $assessmentTypeId,
                    $items,
                    $indicators,
                    $questions,
                    $versions,
                );

                $publishedAt = now();

                foreach ($publishedConfigurations as $publishedConfiguration) {
                    $oldData = $this->configurationAuditData($publishedConfiguration);
                    $publishedConfiguration->status = QuestionBankConfiguration::STATUS_SUPERSEDED;
                    $publishedConfiguration->save();
                    $this->writeAudit(
                        $actor,
                        'CONFIGURATION_SUPERSEDE',
                        'question_bank_configurations',
                        (int) $publishedConfiguration->id,
                        $oldData,
                        $this->configurationAuditData($publishedConfiguration),
                    );
                }

                $oldData = $this->configurationAuditData($configuration);
                $configuration->status = QuestionBankConfiguration::STATUS_PUBLISHED;
                $configuration->published_at = $publishedAt;
                $configuration->save();
                $this->writeAudit(
                    $actor,
                    'CONFIGURATION_PUBLISH',
                    'question_bank_configurations',
                    (int) $configuration->id,
                    $oldData,
                    $this->configurationAuditData($configuration),
                );

                return $this->configurationWithItems($configurationId);
            },
        ));
    }

    /**
     * Mengaktifkan kembali versi formulir lama (SUPERSEDED) sebagai formulir yang digunakan untuk asesmen
     * BARU. Versi yang sedang aktif menjadi SUPERSEDED. Asesmen yang sudah dibuat tidak berubah karena
     * memakai snapshot pertanyaannya sendiri. Tanpa perubahan skema: indeks unik status PUBLISHED per
     * jenis asesmen tetap menjamin hanya ada satu formulir aktif.
     */
    public function activate(User $actor, int $configurationId): QuestionBankConfiguration
    {
        $actor = $this->authorizeSda($actor);
        $assessmentTypeId = $this->configurationTypeId($configurationId);

        return $this->withUniqueConflictHandling(fn (): QuestionBankConfiguration => DeadlockRetry::transaction(
            function () use ($actor, $configurationId, $assessmentTypeId): QuestionBankConfiguration {
                AssessmentType::query()->lockForUpdate()->findOrFail($assessmentTypeId);

                $configurations = QuestionBankConfiguration::query()
                    ->where('assessment_type_id', $assessmentTypeId)
                    ->where(function ($query) use ($configurationId): void {
                        $query->where('id', $configurationId)
                            ->orWhere('status', QuestionBankConfiguration::STATUS_PUBLISHED);
                    })
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();
                $configuration = $configurations->first(
                    fn (QuestionBankConfiguration $item): bool => (int) $item->id === $configurationId,
                );

                if ($configuration === null) {
                    throw new ConflictHttpException('Konfigurasi berubah; muat ulang lalu coba lagi.');
                }

                if ($configuration->status === QuestionBankConfiguration::STATUS_PUBLISHED) {
                    throw new ConflictHttpException('Formulir ini sudah menjadi formulir yang digunakan.');
                }

                if ($configuration->status !== QuestionBankConfiguration::STATUS_SUPERSEDED) {
                    throw new ConflictHttpException('Hanya versi formulir lama yang pernah diterbitkan yang dapat diaktifkan kembali. Draf harus diterbitkan.');
                }

                $itemSnapshot = $configuration->items()->orderBy('id')->get();
                $activeIndicatorIds = Indicator::query()
                    ->where('assessment_type_id', $assessmentTypeId)
                    ->where('is_active', true)
                    ->pluck('id')
                    ->all();
                $indicators = $this->lockIndicators(array_merge(
                    $activeIndicatorIds,
                    $itemSnapshot->pluck('indicator_id')->all(),
                ));
                $questions = $this->lockQuestions($itemSnapshot->pluck('question_id')->all());
                $items = $configuration->items()->orderBy('id')->lockForUpdate()->get();
                $versions = $this->loadVersions($items->pluck('question_version_id')->all());

                // Validasi ulang seperti saat menerbitkan (mis. pertanyaan yang kini diarsipkan menolak aktivasi).
                $this->publicationValidator->validate($assessmentTypeId, $items, $indicators, $questions, $versions);

                foreach ($configurations->where('status', QuestionBankConfiguration::STATUS_PUBLISHED) as $current) {
                    $oldData = $this->configurationAuditData($current);
                    $current->status = QuestionBankConfiguration::STATUS_SUPERSEDED;
                    $current->save();
                    $this->writeAudit($actor, 'CONFIGURATION_SUPERSEDE', 'question_bank_configurations', (int) $current->id, $oldData, $this->configurationAuditData($current));
                }

                $oldData = $this->configurationAuditData($configuration);
                $configuration->status = QuestionBankConfiguration::STATUS_PUBLISHED;
                $configuration->published_at = now();
                $configuration->save();
                $this->writeAudit($actor, 'CONFIGURATION_ACTIVATE', 'question_bank_configurations', (int) $configuration->id, $oldData, $this->configurationAuditData($configuration));

                return $this->configurationWithItems($configurationId);
            },
        ));
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function addItem(
        User $actor,
        int $configurationId,
        array $data,
    ): QuestionBankConfigurationItem {
        $actor = $this->authorizeSda($actor);
        $assessmentTypeId = $this->configurationTypeId($configurationId);

        return $this->withUniqueConflictHandling(fn (): QuestionBankConfigurationItem => DeadlockRetry::transaction(
            function () use ($actor, $configurationId, $assessmentTypeId, $data): QuestionBankConfigurationItem {
                $configuration = $this->lockDraftConfiguration($configurationId, $assessmentTypeId);
                $versionSnapshot = QuestionVersion::query()->findOrFail((int) $data['question_version_id']);
                $indicatorId = $data['indicator_id'] ?? null;
                $indicators = $this->lockIndicators([$indicatorId]);
                $questions = $this->lockQuestions([(int) $versionSnapshot->question_id]);
                $question = $questions->get((int) $versionSnapshot->question_id);
                $version = QuestionVersion::query()->findOrFail((int) $data['question_version_id']);
                $indicator = $indicatorId === null ? null : $indicators->get((int) $indicatorId);

                if ($question === null || ($indicatorId !== null && $indicator === null)) {
                    throw ValidationException::withMessages([
                        'question_version_id' => 'Pertanyaan, versi, atau indikator tidak lagi tersedia.',
                    ]);
                }

                $this->assertValidItemReferences($assessmentTypeId, $question, $version, $indicator);

                if ($configuration->items()->where('question_id', $question->id)->exists()) {
                    throw ValidationException::withMessages([
                        'question_version_id' => 'Pertanyaan yang sama sudah ada dalam konfigurasi ini.',
                    ]);
                }

                $item = $configuration->items()->create([
                    'question_id' => (int) $question->id,
                    'question_version_id' => (int) $version->id,
                    'indicator_id' => $indicatorId === null ? null : (int) $indicatorId,
                    'is_required' => (bool) $data['is_required'],
                    'display_order' => (int) $data['display_order'],
                ]);

                $this->writeAudit(
                    $actor,
                    'CONFIGURATION_ITEM_CREATE',
                    'question_bank_configuration_items',
                    (int) $item->id,
                    null,
                    $this->itemAuditData($item),
                );

                return $this->loadItemRelations($item);
            },
        ));
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function updateItem(
        User $actor,
        int $configurationId,
        int $itemId,
        array $data,
    ): QuestionBankConfigurationItem {
        $actor = $this->authorizeSda($actor);
        $assessmentTypeId = $this->configurationTypeId($configurationId);

        return $this->withUniqueConflictHandling(fn (): QuestionBankConfigurationItem => DeadlockRetry::transaction(
            function () use ($actor, $configurationId, $itemId, $assessmentTypeId, $data): QuestionBankConfigurationItem {
                $configuration = $this->lockDraftConfiguration($configurationId, $assessmentTypeId);
                $itemSnapshot = $configuration->items()->findOrFail($itemId);
                $versionId = (int) ($data['question_version_id'] ?? $itemSnapshot->question_version_id);
                $versionSnapshot = QuestionVersion::query()->findOrFail($versionId);
                $versionChanged = $versionId !== (int) $itemSnapshot->question_version_id;

                if ($versionChanged && ! array_key_exists('indicator_id', $data)) {
                    throw ValidationException::withMessages([
                        'indicator_id' => 'Indikator harus dikirim eksplisit saat versi pertanyaan berubah.',
                    ]);
                }

                $indicatorId = array_key_exists('indicator_id', $data)
                    ? $data['indicator_id']
                    : $itemSnapshot->indicator_id;
                $indicators = $this->lockIndicators([
                    $itemSnapshot->indicator_id,
                    $indicatorId,
                ]);
                $questions = $this->lockQuestions([
                    $itemSnapshot->question_id,
                    $versionSnapshot->question_id,
                ]);

                $item = $configuration->items()
                    ->lockForUpdate()
                    ->findOrFail($itemId);
                $question = $questions->get((int) $versionSnapshot->question_id);
                $version = QuestionVersion::query()->findOrFail($versionId);
                $indicator = $indicatorId === null
                    ? null
                    : $indicators->get((int) $indicatorId);

                if ($question === null || ($indicatorId !== null && $indicator === null)) {
                    throw ValidationException::withMessages([
                        'question_version_id' => 'Pertanyaan, versi, atau indikator tidak lagi tersedia.',
                    ]);
                }

                $this->assertValidItemReferences($assessmentTypeId, $question, $version, $indicator);

                if (
                    $configuration->items()
                        ->where('question_id', $question->id)
                        ->where('id', '<>', $item->id)
                        ->exists()
                ) {
                    throw ValidationException::withMessages([
                        'question_version_id' => 'Pertanyaan yang sama sudah ada dalam konfigurasi ini.',
                    ]);
                }

                $oldData = $this->itemAuditData($item);
                $item->question_id = (int) $question->id;
                $item->question_version_id = (int) $version->id;
                $item->indicator_id = $indicatorId === null ? null : (int) $indicatorId;

                if (array_key_exists('is_required', $data)) {
                    $item->is_required = (bool) $data['is_required'];
                }

                $item->save();
                $newData = $this->itemAuditData($item);

                if ($oldData !== $newData) {
                    $this->writeAudit(
                        $actor,
                        'CONFIGURATION_ITEM_UPDATE',
                        'question_bank_configuration_items',
                        (int) $item->id,
                        $oldData,
                        $newData,
                    );
                }

                return $this->loadItemRelations($item);
            },
        ));
    }

    public function removeItem(User $actor, int $configurationId, int $itemId): void
    {
        $actor = $this->authorizeSda($actor);
        $assessmentTypeId = $this->configurationTypeId($configurationId);

        $this->withUniqueConflictHandling(fn (): mixed => DeadlockRetry::transaction(
            function () use ($actor, $configurationId, $itemId, $assessmentTypeId): void {
                $configuration = $this->lockDraftConfiguration($configurationId, $assessmentTypeId);
                $itemSnapshot = $configuration->items()->findOrFail($itemId);
                $this->lockIndicators([$itemSnapshot->indicator_id]);
                $this->lockQuestions([(int) $itemSnapshot->question_id]);
                $item = $configuration->items()
                    ->lockForUpdate()
                    ->findOrFail($itemId);

                $this->writeAudit(
                    $actor,
                    'CONFIGURATION_ITEM_DELETE',
                    'question_bank_configuration_items',
                    (int) $item->id,
                    $this->itemAuditData($item),
                    ['deleted' => true],
                );

                $item->delete();
            },
        ));
    }

    /**
     * @param  array<int, int|string>  $itemIds
     */
    public function reorderItems(User $actor, int $configurationId, array $itemIds): QuestionBankConfiguration
    {
        $actor = $this->authorizeSda($actor);
        $assessmentTypeId = $this->configurationTypeId($configurationId);
        $orderedIds = array_values(array_map('intval', $itemIds));

        return $this->withUniqueConflictHandling(fn (): QuestionBankConfiguration => DeadlockRetry::transaction(
            function () use ($actor, $configurationId, $assessmentTypeId, $orderedIds): QuestionBankConfiguration {
                $configuration = $this->lockDraftConfiguration($configurationId, $assessmentTypeId);
                $items = $configuration->items()
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();
                $currentIds = $items->pluck('id')->map(fn ($id): int => (int) $id)->all();
                $sortedCurrentIds = $currentIds;
                $sortedOrderedIds = $orderedIds;
                sort($sortedCurrentIds, SORT_NUMERIC);
                sort($sortedOrderedIds, SORT_NUMERIC);

                if (
                    count($orderedIds) !== count(array_unique($orderedIds))
                    || $sortedCurrentIds !== $sortedOrderedIds
                ) {
                    throw ValidationException::withMessages([
                        'item_ids' => 'Urutan harus memuat setiap ID item konfigurasi ini tepat satu kali.',
                    ]);
                }

                $itemsById = $items->keyBy('id');

                foreach ($orderedIds as $index => $orderedId) {
                    $item = $itemsById->get($orderedId);
                    $oldDisplayOrder = (int) $item->display_order;
                    $newDisplayOrder = $index + 1;

                    if ($oldDisplayOrder === $newDisplayOrder) {
                        continue;
                    }

                    $item->display_order = $newDisplayOrder;
                    $item->save();

                    $this->writeAudit(
                        $actor,
                        'CONFIGURATION_ITEM_REORDER',
                        'question_bank_configuration_items',
                        (int) $item->id,
                        ['display_order' => $oldDisplayOrder],
                        ['display_order' => $newDisplayOrder],
                    );
                }

                return $this->configurationWithItems($configurationId);
            },
        ));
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

    private function configurationTypeId(int $configurationId): int
    {
        $configuration = QuestionBankConfiguration::query()
            ->select(['id', 'assessment_type_id'])
            ->findOrFail($configurationId);

        return (int) $configuration->assessment_type_id;
    }

    private function lockDraftConfiguration(int $configurationId, int $assessmentTypeId): QuestionBankConfiguration
    {
        AssessmentType::query()
            ->lockForUpdate()
            ->findOrFail($assessmentTypeId);

        $configuration = QuestionBankConfiguration::query()
            ->lockForUpdate()
            ->findOrFail($configurationId);

        if ((int) $configuration->assessment_type_id !== $assessmentTypeId) {
            throw new ConflictHttpException('Jenis asesmen konfigurasi berubah; muat ulang lalu coba lagi.');
        }

        if ($configuration->status !== QuestionBankConfiguration::STATUS_DRAFT) {
            throw new ConflictHttpException('Item hanya dapat diubah pada konfigurasi berstatus DRAFT.');
        }

        return $configuration;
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
     * @param  array<int, int|string>  $ids
     * @return Collection<int, QuestionVersion>
     */
    private function loadVersions(array $ids): Collection
    {
        $ids = $this->sortedUniqueIds($ids);

        if ($ids === []) {
            return new Collection;
        }

        return QuestionVersion::query()
            ->whereIn('id', $ids)
            ->orderBy('id')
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

    private function assertValidItemReferences(
        int $assessmentTypeId,
        Question $question,
        QuestionVersion $version,
        ?Indicator $indicator,
    ): void {
        if ((int) $version->question_id !== (int) $question->id) {
            throw ValidationException::withMessages([
                'question_version_id' => 'Versi tidak dimiliki oleh pertanyaan yang dirujuk.',
            ]);
        }

        if ($question->archived_at !== null) {
            throw ValidationException::withMessages([
                'question_version_id' => 'Pertanyaan arsip tidak dapat digunakan dalam konfigurasi DRAFT.',
            ]);
        }

        if (! in_array($version->response_type, [
            QuestionVersion::RESPONSE_TYPE_SCORE,
            QuestionVersion::RESPONSE_TYPE_TEXT,
        ], true)) {
            throw ValidationException::withMessages([
                'question_version_id' => 'Tipe respons versi pertanyaan tidak valid.',
            ]);
        }

        if ($version->response_type === QuestionVersion::RESPONSE_TYPE_SCORE) {
            if ($indicator === null) {
                throw ValidationException::withMessages([
                    'indicator_id' => 'Pertanyaan SCORE wajib memiliki indikator.',
                ]);
            }

            if (
                $version->scale_min === null
                || $version->scale_max === null
                || (float) $version->scale_min < 0
                || (float) $version->scale_max <= 0
                || (float) $version->scale_min >= (float) $version->scale_max
            ) {
                throw ValidationException::withMessages([
                    'question_version_id' => 'Rentang skala pertanyaan SCORE tidak valid.',
                ]);
            }
        } elseif ($version->scale_min !== null || $version->scale_max !== null) {
            throw ValidationException::withMessages([
                'question_version_id' => 'Pertanyaan TEXT tidak boleh memiliki rentang skor.',
            ]);
        }

        if ($indicator === null) {
            return;
        }

        if ((int) $indicator->assessment_type_id !== $assessmentTypeId) {
            throw ValidationException::withMessages([
                'indicator_id' => 'Indikator harus berasal dari jenis asesmen konfigurasi.',
            ]);
        }

        if (! $indicator->is_active) {
            throw ValidationException::withMessages([
                'indicator_id' => 'Indikator tidak aktif tidak dapat digunakan pada item DRAFT.',
            ]);
        }

        if (
            ! is_numeric($indicator->scale_min)
            || ! is_numeric($indicator->scale_max)
            || (float) $indicator->scale_min < 0
            || (float) $indicator->scale_max <= 0
            || (float) $indicator->scale_min >= (float) $indicator->scale_max
        ) {
            throw ValidationException::withMessages([
                'indicator_id' => 'Rentang skala indikator tidak valid.',
            ]);
        }

        if (
            $version->response_type === QuestionVersion::RESPONSE_TYPE_SCORE
            && (
                ! $this->sameDecimal($version->scale_min, $indicator->scale_min)
                || ! $this->sameDecimal($version->scale_max, $indicator->scale_max)
            )
        ) {
            throw ValidationException::withMessages([
                'indicator_id' => 'Rentang skala pertanyaan SCORE harus sama dengan rentang indikator.',
            ]);
        }
    }

    private function sameDecimal(string|int|float|null $left, string|int|float|null $right): bool
    {
        return $left !== null
            && $right !== null
            && number_format((float) $left, 2, '.', '') === number_format((float) $right, 2, '.', '');
    }

    private function configurationWithItems(int $configurationId): QuestionBankConfiguration
    {
        $configuration = QuestionBankConfiguration::query()->findOrFail($configurationId);

        return $this->loadConfigurationItems($configuration);
    }

    private function loadConfigurationItems(
        QuestionBankConfiguration $configuration,
    ): QuestionBankConfiguration {
        return $configuration->load([
            'assessmentType:id,code,name',
            'items' => fn ($query) => $query->orderBy('display_order')->orderBy('id'),
            'items.question',
            'items.questionVersion',
            'items.indicator',
        ]);
    }

    private function loadItemRelations(QuestionBankConfigurationItem $item): QuestionBankConfigurationItem
    {
        return $item->load(['question', 'questionVersion', 'indicator']);
    }

    /**
     * @return array<string, int|bool|null>
     */
    private function itemAuditData(QuestionBankConfigurationItem $item): array
    {
        return [
            'configuration_id' => (int) $item->configuration_id,
            'question_id' => (int) $item->question_id,
            'question_version_id' => (int) $item->question_version_id,
            'indicator_id' => $item->indicator_id === null ? null : (int) $item->indicator_id,
            'is_required' => (bool) $item->is_required,
            'display_order' => (int) $item->display_order,
        ];
    }

    /**
     * @return array<string, int|string|null>
     */
    private function configurationAuditData(QuestionBankConfiguration $configuration): array
    {
        return [
            'assessment_type_id' => (int) $configuration->assessment_type_id,
            'version_number' => (int) $configuration->version_number,
            'status' => $configuration->status,
            'published_at' => $configuration->published_at?->toISOString(),
        ];
    }

    /**
     * @param  array<string, mixed>|null  $oldData
     * @param  array<string, mixed>|null  $newData
     */
    private function writeAudit(
        User $actor,
        string $action,
        string $tableName,
        int $recordId,
        ?array $oldData,
        ?array $newData,
    ): void {
        (new AuditLog)->forceFill([
            'user_id' => $actor->id,
            'action' => $action,
            'table_name' => $tableName,
            'record_id' => $recordId,
            'old_data' => $oldData,
            'new_data' => $newData,
        ])->save();
    }

    private function withUniqueConflictHandling(callable $callback): mixed
    {
        try {
            return $callback();
        } catch (QueryException $exception) {
            if ((int) ($exception->errorInfo[1] ?? 0) === 1062) {
                throw new ConflictHttpException(
                    'Terjadi konflik data saat menyimpan konfigurasi Bank Soal. Muat ulang lalu coba lagi.',
                    $exception,
                );
            }

            throw $exception;
        }
    }
}
