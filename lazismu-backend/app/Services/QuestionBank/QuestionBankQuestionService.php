<?php

namespace App\Services\QuestionBank;

use App\Models\AuditLog;
use App\Models\Question;
use App\Models\QuestionVersion;
use App\Models\User;
use App\Support\DeadlockRetry;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\QueryException;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class QuestionBankQuestionService
{
    /**
     * @param  array{search?: string, response_type?: string, archived?: string, per_page?: int}  $filters
     */
    public function listQuestions(User $actor, array $filters): LengthAwarePaginator
    {
        $this->authorizeSda($actor);

        return Question::query()
            ->with([
                'latestVersion',
                // Informasi pemakaian (hanya baca): formulir mana saja yang memuat pertanyaan ini.
                'configurationItems:id,configuration_id,question_id',
                'configurationItems.configuration:id,assessment_type_id,status,version_number',
                'configurationItems.configuration.assessmentType:id,code,name',
            ])
            ->withExists(['versions as used_in_assessments' => fn (Builder $versionQuery) => $versionQuery->whereExists(
                fn ($snapshot) => $snapshot->select(DB::raw(1))
                    ->from('assessment_question_snapshots')
                    ->whereColumn('assessment_question_snapshots.question_version_id', 'question_versions.id'),
            )])
            ->when(
                ($filters['archived'] ?? 'exclude') === 'exclude',
                fn (Builder $query) => $query->whereNull('archived_at'),
            )
            ->when(
                isset($filters['response_type']),
                fn (Builder $query) => $query->whereHas(
                    'latestVersion',
                    fn (Builder $versionQuery) => $versionQuery->where(
                        'response_type',
                        $filters['response_type'],
                    ),
                ),
            )
            ->when(
                isset($filters['search']),
                fn (Builder $query) => $query->whereHas(
                    'latestVersion',
                    fn (Builder $versionQuery) => $versionQuery->where(
                        'prompt',
                        'like',
                        '%'.$filters['search'].'%',
                    ),
                ),
            )
            ->orderBy('id')
            ->paginate($filters['per_page'] ?? 15)
            ->withQueryString();
    }

    public function showQuestion(User $actor, int $questionId): Question
    {
        $this->authorizeSda($actor);

        return Question::query()
            ->with('latestVersion')
            ->findOrFail($questionId);
    }

    public function listVersions(User $actor, int $questionId, int $perPage): LengthAwarePaginator
    {
        $this->authorizeSda($actor);
        $question = Question::query()->findOrFail($questionId);

        return $question->versions()
            ->orderBy('version_number')
            ->paginate($perPage)
            ->withQueryString();
    }

    /**
     * Create the question identity and its first immutable version atomically.
     */
    public function createQuestion(
        User $actor,
        string $prompt,
        string $responseType,
        string|int|float|null $scaleMin,
        string|int|float|null $scaleMax,
    ): Question {
        $actor = $this->authorizeSda($actor);
        $attributes = $this->validateVersion($prompt, $responseType, $scaleMin, $scaleMax);

        return DeadlockRetry::transaction(function () use ($actor, $attributes): Question {
            $question = Question::query()->create(['created_by' => $actor->id]);
            $version = $question->versions()->create([
                ...$attributes,
                'version_number' => 1,
                'created_by' => $actor->id,
            ]);

            $this->writeAudit(
                $actor,
                'QUESTION_CREATE',
                'questions',
                (int) $question->id,
                null,
                ['created_by' => (int) $actor->id, 'initial_version_id' => (int) $version->id],
            );
            $this->writeVersionAudit($actor, $version);

            return $question->load('latestVersion');
        });
    }

    /**
     * Add the next immutable version while serializing updates to the question.
     */
    public function createVersion(
        User $actor,
        int $questionId,
        string $prompt,
        string $responseType,
        string|int|float|null $scaleMin,
        string|int|float|null $scaleMax,
    ): QuestionVersion {
        $actor = $this->authorizeSda($actor);
        $attributes = $this->validateVersion($prompt, $responseType, $scaleMin, $scaleMax);

        return $this->withVersionConflictHandling(fn (): QuestionVersion => DeadlockRetry::transaction(
            function () use ($actor, $questionId, $attributes): QuestionVersion {
                $question = Question::query()->lockForUpdate()->findOrFail($questionId);

                if ($question->archived_at !== null) {
                    throw new ConflictHttpException('Pertanyaan arsip tidak dapat diberi versi baru.');
                }

                $version = $question->versions()->create([
                    ...$attributes,
                    'version_number' => (int) $question->versions()->max('version_number') + 1,
                    'created_by' => $actor->id,
                ]);

                $this->writeVersionAudit($actor, $version);

                return $version;
            },
        ));
    }

    public function archiveQuestion(User $actor, int $questionId): Question
    {
        $actor = $this->authorizeSda($actor);

        return DeadlockRetry::transaction(function () use ($actor, $questionId): Question {
            $question = Question::query()->lockForUpdate()->findOrFail($questionId);

            if ($question->archived_at !== null) {
                return $question;
            }

            $question->archived_at = now();
            $question->save();

            $this->writeAudit(
                $actor,
                'QUESTION_ARCHIVE',
                'questions',
                (int) $question->id,
                ['archived_at' => null],
                ['archived_at' => $question->archived_at?->toISOString()],
            );

            return $question;
        });
    }

    /**
     * Menghapus permanen pertanyaan yang belum pernah dipakai (tidak ada di formulir mana pun dan
     * tidak ada di snapshot asesmen). Selain itu ditolak dengan alasan yang jelas.
     */
    public function deleteQuestion(User $actor, int $questionId): void
    {
        $actor = $this->authorizeSda($actor);

        DeadlockRetry::transaction(function () use ($actor, $questionId): void {
            $question = Question::query()->lockForUpdate()->findOrFail($questionId);

            if ($reason = $question->deleteBlockReason()) {
                throw new ConflictHttpException($reason);
            }

            $latest = $question->versions()->orderByDesc('version_number')->first();
            $old = ['question_id' => $question->id, 'prompt' => $latest?->prompt, 'versions' => $question->versions()->count()];

            $question->versions()->delete();
            $question->delete();

            $this->writeAudit($actor, 'QUESTION_DELETE', 'questions', $questionId, $old, null);
        });
    }

    public function restoreQuestion(User $actor, int $questionId): Question
    {
        $actor = $this->authorizeSda($actor);

        return DeadlockRetry::transaction(function () use ($actor, $questionId): Question {
            $question = Question::query()->lockForUpdate()->findOrFail($questionId);

            if ($question->archived_at === null) {
                return $question;
            }

            $oldArchivedAt = $question->archived_at->toISOString();
            $question->archived_at = null;
            $question->save();

            $this->writeAudit(
                $actor,
                'QUESTION_RESTORE',
                'questions',
                (int) $question->id,
                ['archived_at' => $oldArchivedAt],
                ['archived_at' => null],
            );

            return $question;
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
     * @return array{prompt: string, response_type: string, scale_min: string|null, scale_max: string|null}
     */
    private function validateVersion(
        string $prompt,
        string $responseType,
        string|int|float|null $scaleMin,
        string|int|float|null $scaleMax,
    ): array {
        $minimumRules = ['required', 'numeric', 'decimal:0,2', 'between:0,999.99'];
        $maximumRules = ['required', 'numeric', 'decimal:0,2', 'between:-999.99,999.99', 'gt:0'];
        $validated = Validator::make([
            'prompt' => $prompt,
            'response_type' => $responseType,
            'scale_min' => $scaleMin,
            'scale_max' => $scaleMax,
        ], [
            'prompt' => ['required', 'string'],
            'response_type' => [
                'required',
                'string',
                Rule::in([QuestionVersion::RESPONSE_TYPE_SCORE, QuestionVersion::RESPONSE_TYPE_TEXT]),
            ],
            'scale_min' => $responseType === QuestionVersion::RESPONSE_TYPE_SCORE
                ? $minimumRules
                : ['nullable'],
            'scale_max' => $responseType === QuestionVersion::RESPONSE_TYPE_SCORE
                ? $maximumRules
                : ['nullable'],
        ])->validate();

        if (
            $responseType === QuestionVersion::RESPONSE_TYPE_TEXT
            && ($scaleMin !== null || $scaleMax !== null)
        ) {
            throw ValidationException::withMessages([
                'scale_min' => 'Pertanyaan TEXT tidak boleh memiliki rentang skor.',
                'scale_max' => 'Pertanyaan TEXT tidak boleh memiliki rentang skor.',
            ]);
        }

        if (
            $responseType === QuestionVersion::RESPONSE_TYPE_SCORE
            && (float) $validated['scale_min'] >= (float) $validated['scale_max']
        ) {
            throw ValidationException::withMessages([
                'scale_max' => 'Batas maksimum skala harus lebih besar dari batas minimum.',
            ]);
        }

        return [
            'prompt' => $validated['prompt'],
            'response_type' => $validated['response_type'],
            'scale_min' => $validated['scale_min'] === null ? null : (string) $validated['scale_min'],
            'scale_max' => $validated['scale_max'] === null ? null : (string) $validated['scale_max'],
        ];
    }

    private function writeVersionAudit(User $actor, QuestionVersion $version): void
    {
        $this->writeAudit(
            $actor,
            'QUESTION_VERSION_CREATE',
            'question_versions',
            (int) $version->id,
            null,
            [
                'question_id' => (int) $version->question_id,
                'version_number' => (int) $version->version_number,
                'prompt' => $version->prompt,
                'response_type' => $version->response_type,
                'scale_min' => $version->scale_min,
                'scale_max' => $version->scale_max,
                'created_by' => (int) $version->created_by,
            ],
        );
    }

    private function withVersionConflictHandling(callable $callback): mixed
    {
        try {
            return $callback();
        } catch (QueryException $exception) {
            $errorInfo = $exception->errorInfo;
            $driverCode = (int) ($errorInfo[1] ?? 0);
            $message = strtolower($exception->getMessage());
            $isMySqlVersionConflict = $driverCode === 1062
                && str_contains($message, 'uq_qv_question_ver');
            $isSqliteVersionConflict = $driverCode === 19
                && str_contains(
                    $message,
                    'unique constraint failed: question_versions.question_id, question_versions.version_number',
                );

            if ($isMySqlVersionConflict || $isSqliteVersionConflict) {
                throw new ConflictHttpException(
                    'Konflik nomor versi pertanyaan. Muat ulang lalu coba lagi.',
                    $exception,
                );
            }

            throw $exception;
        }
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
}
