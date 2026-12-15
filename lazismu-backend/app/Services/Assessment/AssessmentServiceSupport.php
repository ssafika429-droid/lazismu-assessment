<?php

namespace App\Services\Assessment;

use App\Models\Assessment;
use App\Models\AssessmentAnswer;
use App\Models\AssessmentHistory;
use App\Models\AssessmentQuestionSnapshot;
use App\Models\AssessmentScore;
use App\Models\AssessmentType;
use App\Models\AuditLog;
use App\Models\Indicator;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

abstract class AssessmentServiceSupport
{
    protected function authorizeRole(User $actor, string ...$roles): void
    {
        $currentActor = $this->currentActor($actor);

        if (! in_array($currentActor->role?->name, $roles, true)) {
            throw new AuthorizationException('Akun tidak memiliki akses untuk tindakan ini.');
        }
    }

    public function assertCanAccessAssessment(User $actor, Assessment $assessment): void
    {
        $currentActor = $this->currentActor($actor);
        $role = $currentActor->role?->name;

        if (in_array($role, ['sda', 'manager'], true)) {
            return;
        }

        if ($role !== 'kadiv') {
            throw new AuthorizationException('Akun tidak memiliki akses ke asesmen ini.');
        }

        $assessment->loadMissing('employee:id,division_id');

        if (
            $currentActor->division_id === null
            || $assessment->employee === null
            || (int) $assessment->employee->division_id !== (int) $currentActor->division_id
        ) {
            throw new AuthorizationException('Asesmen berada di luar divisi Anda.');
        }
    }

    protected function currentActor(User $actor): User
    {
        $currentActor = User::query()
            ->with('role')
            ->find($actor->getKey());

        if (! $currentActor?->is_active) {
            throw new AuthorizationException('Akun tidak aktif.');
        }

        return $currentActor;
    }

    protected function withAssessmentCreationLock(int $assessmentTypeId, callable $callback): mixed
    {
        return DB::transaction(function () use ($assessmentTypeId, $callback): mixed {
            $sequenceLock = $this->lockAssessmentCodeSequence();

            if ((int) $sequenceLock->id !== $assessmentTypeId) {
                AssessmentType::query()
                    ->lockForUpdate()
                    ->findOrFail($assessmentTypeId);
            }

            return $callback();
        });
    }

    protected function lockAssessmentCodeSequence(): AssessmentType
    {
        return AssessmentType::query()
            ->orderBy('id')
            ->lockForUpdate()
            ->firstOrFail();
    }

    protected function lockAssessment(int $assessmentId): Assessment
    {
        return Assessment::query()
            ->lockForUpdate()
            ->findOrFail($assessmentId);
    }

    protected function authorizeSdaEdit(User $actor, Assessment $assessment): void
    {
        $this->authorizeRole($actor, 'sda');

        if (! in_array($assessment->status, ['DRAFT', 'PERLU_REVISI'], true)) {
            throw ValidationException::withMessages([
                'assessment' => 'Asesmen hanya dapat diubah saat berstatus DRAFT atau PERLU_REVISI.',
            ]);
        }
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @param  array<string, array<int, mixed>|string>  $rules
     * @return array<string, mixed>
     */
    protected function validateInput(array $attributes, array $rules): array
    {
        return Validator::make($attributes, $rules)->validate();
    }

    /**
     * @param  array<string, mixed>  $changes
     */
    protected function transition(
        Assessment $assessment,
        User $actor,
        string $newStatus,
        string $historyAction,
        string $description,
        string $auditAction,
        array $changes = [],
    ): void {
        $oldStatus = $assessment->status;

        $assessment->forceFill([
            ...$changes,
            'status' => $newStatus,
        ])->save();

        $history = new AssessmentHistory;
        $history->forceFill([
            'assessment_id' => $assessment->id,
            'old_status' => $oldStatus,
            'new_status' => $newStatus,
            'action' => $historyAction,
            'description' => $description,
            'performed_by' => $actor->id,
        ])->save();

        $this->writeAudit(
            $actor,
            $auditAction,
            'assessments',
            (int) $assessment->id,
            ['status' => $oldStatus],
            ['status' => $newStatus],
        );
    }

    protected function refreshSummary(Assessment $assessment): void
    {
        $scores = $assessment->scores()
            ->lockForUpdate()
            ->get(['score', 'weighted_score', 'scale_min_snapshot', 'scale_max_snapshot']);

        $rawScoreUnits = 0;
        $weightedUnits = 0;

        foreach ($scores as $score) {
            $scoreUnits = $this->decimalToUnits($score->score, 2);
            $weightedScoreUnits = $this->decimalToUnits($score->weighted_score, 4);
            $minimumUnits = $this->decimalToUnits($score->scale_min_snapshot, 2);
            $maximumUnits = $this->decimalToUnits($score->scale_max_snapshot, 2);

            if (
                $minimumUnits < 0
                || $maximumUnits <= 0
                || $maximumUnits <= $minimumUnits
                || $scoreUnits < $minimumUnits
                || $scoreUnits > $maximumUnits
                || $weightedScoreUnits < 0
            ) {
                throw ValidationException::withMessages([
                    'score' => 'Skor dan skala harus nonnegatif serta berada dalam rentang yang valid.',
                ]);
            }

            $rawScoreUnits += $scoreUnits;
            $weightedUnits += $weightedScoreUnits;
        }

        $averageUnits = $scores->isEmpty()
            ? 0
            : (int) round($rawScoreUnits / $scores->count());
        $percentageUnits = (int) round($weightedUnits / 100);

        if ($percentageUnits < 0 || $percentageUnits > 10000) {
            throw ValidationException::withMessages([
                'score' => 'Total skor berbobot harus berada di antara 0 dan 100.',
            ]);
        }

        $assessment->forceFill([
            'total_score' => number_format($rawScoreUnits / 100, 2, '.', ''),
            'average_score' => number_format($averageUnits / 100, 2, '.', ''),
            'score_percentage' => number_format($percentageUnits / 100, 2, '.', ''),
        ])->save();
    }

    protected function questionBankScoreUnits(AssessmentAnswer $answer, string $attribute): int
    {
        $score = $answer->getRawOriginal('score_value');

        if (
            (! is_string($score) && ! is_int($score) && ! is_float($score))
            || $answer->getRawOriginal('text_value') !== null
            || $answer->response_type !== 'SCORE'
            || preg_match('/\A\d{1,3}(?:\.\d{1,2})?\z/', (string) $score) !== 1
        ) {
            throw ValidationException::withMessages([
                $attribute => 'Jawaban SCORE atau skala snapshot tidak valid.',
            ]);
        }

        return $this->decimalToUnits((string) $score, 2);
    }

    /**
     * @param  EloquentCollection<int, AssessmentQuestionSnapshot>  $snapshots
     * @param  EloquentCollection<int, AssessmentAnswer>  $answers
     * @param  array<int, true>  $changedIndicatorIds
     */
    protected function aggregateQuestionBankScores(
        User $actor,
        Assessment $assessment,
        EloquentCollection $snapshots,
        EloquentCollection $answers,
        array $changedIndicatorIds = [],
    ): void {
        $answersBySnapshot = $answers->keyBy('snapshot_id');
        $groups = [];

        foreach ($snapshots as $snapshot) {
            if ($snapshot->response_type_snapshot !== 'SCORE') {
                continue;
            }

            $answer = $answersBySnapshot->get($snapshot->id);

            if ($answer === null) {
                continue;
            }

            if (
                $snapshot->indicator_id === null
                || $snapshot->indicator_weight_snapshot === null
                || $snapshot->indicator_scale_min_snapshot === null
                || $snapshot->indicator_scale_max_snapshot === null
            ) {
                throw ValidationException::withMessages([
                    'scores' => 'Snapshot indikator untuk jawaban SCORE tidak lengkap.',
                ]);
            }

            $indicatorId = (int) $snapshot->indicator_id;
            $metadata = [
                'weight' => (string) $snapshot->indicator_weight_snapshot,
                'scale_min' => (string) $snapshot->indicator_scale_min_snapshot,
                'scale_max' => (string) $snapshot->indicator_scale_max_snapshot,
            ];

            if (isset($groups[$indicatorId]) && $groups[$indicatorId]['metadata'] !== $metadata) {
                throw ValidationException::withMessages([
                    'scores' => 'Snapshot indikator untuk pertanyaan SCORE tidak konsisten.',
                ]);
            }

            $groups[$indicatorId] ??= [
                'metadata' => $metadata,
                'score_units' => 0,
                'answer_count' => 0,
            ];
            $questionMinimum = $snapshot->question_scale_min_snapshot;
            $questionMaximum = $snapshot->question_scale_max_snapshot;

            if ($questionMinimum === null || $questionMaximum === null) {
                throw ValidationException::withMessages([
                    'scores' => 'Skala snapshot pertanyaan SCORE tidak lengkap.',
                ]);
            }

            $questionMinimumUnits = $this->decimalToUnits($questionMinimum, 2);
            $questionMaximumUnits = $this->decimalToUnits($questionMaximum, 2);
            $answerUnits = $this->questionBankScoreUnits($answer, 'answers.'.$snapshot->id);

            if (
                $questionMinimumUnits < 0
                || $questionMaximumUnits <= 0
                || $questionMaximumUnits <= $questionMinimumUnits
                || $answerUnits < $questionMinimumUnits
                || $answerUnits > $questionMaximumUnits
            ) {
                throw ValidationException::withMessages([
                    'answers.'.$snapshot->id => 'Nilai jawaban harus berada dalam rentang skala snapshot.',
                ]);
            }

            // Normalisasi ke skala indikator: jawaban pada skala soal berbeda (mis. 1–5 dan 1–10) tidak boleh
            // dirata-rata mentah. Bila skala soal sama dengan skala indikator, nilainya tidak berubah.
            $indicatorMaximumUnits = $this->decimalToUnits($metadata['scale_max'], 2);
            $groups[$indicatorId]['score_units'] += $questionMaximumUnits === $indicatorMaximumUnits
                ? $answerUnits
                : (int) round($answerUnits * $indicatorMaximumUnits / $questionMaximumUnits);
            $groups[$indicatorId]['answer_count']++;
        }

        ksort($groups);
        $aggregates = [];

        foreach ($groups as $indicatorId => $group) {
            $scoreUnits = (int) round($group['score_units'] / $group['answer_count']);
            $minimumUnits = $this->decimalToUnits($group['metadata']['scale_min'], 2);
            $maximumUnits = $this->decimalToUnits($group['metadata']['scale_max'], 2);

            if ($minimumUnits < 0 || $maximumUnits <= 0 || $maximumUnits <= $minimumUnits) {
                throw ValidationException::withMessages([
                    'scores' => 'Rentang skala snapshot indikator tidak valid.',
                ]);
            }

            $weightUnits = $this->decimalToUnits($group['metadata']['weight'], 2);
            $aggregates[$indicatorId] = [
                ...$group['metadata'],
                'score_units' => $scoreUnits,
                'weighted_score' => round(
                    (($scoreUnits / 100) / ($maximumUnits / 100)) * ($weightUnits / 100),
                    4,
                ),
            ];
        }

        $existingScores = $assessment->scores()
            ->orderBy('id')
            ->lockForUpdate()
            ->get()
            ->keyBy('indicator_id');

        foreach ($existingScores as $indicatorId => $score) {
            if (isset($aggregates[(int) $indicatorId])) {
                continue;
            }

            $oldData = $this->questionBankScoreAuditData($score);
            $score->delete();
            $this->writeAudit(
                $actor,
                'SCORE_DELETE',
                'assessment_scores',
                (int) $score->id,
                $oldData,
                null,
            );
        }

        foreach ($aggregates as $indicatorId => $aggregate) {
            $scoreValue = number_format($aggregate['score_units'] / 100, 2, '.', '');
            $weightedScore = number_format($aggregate['weighted_score'], 4, '.', '');
            $score = $existingScores->get($indicatorId) ?? new AssessmentScore;
            $oldData = $score->exists ? $this->questionBankScoreAuditData($score) : null;
            $aggregateChanged = ! $score->exists
                || (string) $score->score !== $scoreValue
                || (string) $score->weight_snapshot !== $aggregate['weight']
                || (string) $score->scale_min_snapshot !== $aggregate['scale_min']
                || (string) $score->scale_max_snapshot !== $aggregate['scale_max']
                || (string) $score->weighted_score !== $weightedScore
                || $score->notes !== null;
            $scorerChanged = $score->exists
                && isset($changedIndicatorIds[(int) $indicatorId])
                && (int) $score->scored_by !== (int) $actor->id;

            if ($score->exists && ! $aggregateChanged && ! $scorerChanged) {
                continue;
            }

            $score->forceFill([
                'assessment_id' => $assessment->id,
                'indicator_id' => $indicatorId,
                'score' => $scoreValue,
                'weight_snapshot' => $aggregate['weight'],
                'scale_min_snapshot' => $aggregate['scale_min'],
                'scale_max_snapshot' => $aggregate['scale_max'],
                'weighted_score' => $weightedScore,
                'notes' => null,
                'scored_by' => $actor->id,
            ])->save();

            $this->writeAudit(
                $actor,
                $oldData === null ? 'SCORE' : 'SCORE_CORRECTION',
                'assessment_scores',
                (int) $score->id,
                $oldData,
                [
                    'assessment_id' => $assessment->id,
                    'indicator_id' => $indicatorId,
                    'score' => $score->score,
                    'weight_snapshot' => $score->weight_snapshot,
                    'scale_min_snapshot' => $score->scale_min_snapshot,
                    'scale_max_snapshot' => $score->scale_max_snapshot,
                    'weighted_score' => $score->weighted_score,
                    'scored_by' => $score->scored_by,
                ],
            );
        }

        $this->refreshSummary($assessment);
    }

    /**
     * @return array<string, mixed>
     */
    private function questionBankScoreAuditData(AssessmentScore $score): array
    {
        return [
            'assessment_id' => $score->assessment_id,
            'indicator_id' => $score->indicator_id,
            'score' => $score->score,
            'weight_snapshot' => $score->weight_snapshot,
            'scale_min_snapshot' => $score->scale_min_snapshot,
            'scale_max_snapshot' => $score->scale_max_snapshot,
            'weighted_score' => $score->weighted_score,
            'notes' => $score->notes,
            'scored_by' => $score->scored_by,
        ];
    }

    /**
     * @return array<int, array{id: int, weight: string, scale_min: string, scale_max: string}>
     */
    protected function activeIndicatorDefinitions(int $assessmentTypeId): array
    {
        return Indicator::query()
            ->where('assessment_type_id', $assessmentTypeId)
            ->where('is_active', true)
            ->orderBy('id')
            ->lockForUpdate()
            ->get(['id', 'weight', 'scale_min', 'scale_max'])
            ->map(fn (Indicator $indicator): array => [
                'id' => (int) $indicator->id,
                'weight' => (string) $indicator->weight,
                'scale_min' => (string) $indicator->scale_min,
                'scale_max' => (string) $indicator->scale_max,
            ])
            ->all();
    }

    /**
     * @param  array<int, array{id: int, weight: string, scale_min: string, scale_max: string}>  $definitions
     */
    protected function storeIndicatorSnapshot(User $actor, Assessment $assessment, array $definitions): void
    {
        $this->writeAudit(
            $actor,
            'INDICATOR_SNAPSHOT',
            'assessments',
            (int) $assessment->id,
            null,
            ['indicators' => $definitions],
        );
    }

    /**
     * @return array<int, array{id: int, weight: string, scale_min: string, scale_max: string}>
     */
    protected function indicatorDefinitionsFor(Assessment $assessment, User $actor): array
    {
        $snapshot = AuditLog::query()
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->where('action', 'INDICATOR_SNAPSHOT')
            ->latest('id')
            ->first();

        if ($snapshot !== null) {
            return $snapshot->new_data['indicators'] ?? [];
        }

        $definitions = $this->activeIndicatorDefinitions((int) $assessment->assessment_type_id);
        $byId = collect($definitions)->keyBy('id');

        foreach ($assessment->scores()->lockForUpdate()->get() as $score) {
            $byId->put((int) $score->indicator_id, [
                'id' => (int) $score->indicator_id,
                'weight' => (string) $score->weight_snapshot,
                'scale_min' => (string) $score->scale_min_snapshot,
                'scale_max' => (string) $score->scale_max_snapshot,
            ]);
        }

        $definitions = $byId->sortKeys()->values()->all();
        $this->storeIndicatorSnapshot($actor, $assessment, $definitions);

        return $definitions;
    }

    /**
     * @param  array<string, mixed>|null  $oldData
     * @param  array<string, mixed>|null  $newData
     */
    protected function writeAudit(
        User $actor,
        string $action,
        ?string $tableName,
        ?int $recordId,
        ?array $oldData,
        ?array $newData,
    ): void {
        $audit = new AuditLog;
        $audit->forceFill([
            'user_id' => $actor->id,
            'action' => $action,
            'table_name' => $tableName,
            'record_id' => $recordId,
            'old_data' => $oldData,
            'new_data' => $newData,
        ])->save();
    }

    /**
     * @param  array<string, mixed>|null  $oldData
     * @param  array<string, mixed>  $newData
     */
    protected function writeFieldAudit(
        User $actor,
        string $action,
        string $tableName,
        int $recordId,
        ?array $oldData,
        array $newData,
    ): void {
        $changedValues = [];

        foreach ($newData as $field => $newValue) {
            if ($oldData === null || ! array_key_exists($field, $oldData) || $oldData[$field] !== $newValue) {
                $changedValues[$field] = $newValue;
            }
        }

        if ($oldData !== null && $changedValues === []) {
            return;
        }

        $changedFields = array_keys($changedValues);
        $changedOldValues = $oldData === null
            ? null
            : array_intersect_key($oldData, $changedValues);

        $this->writeAudit(
            $actor,
            $action,
            $tableName,
            $recordId,
            $changedOldValues === null ? null : [
                'fields' => $changedFields,
                'values' => $changedOldValues,
            ],
            [
                'fields' => $changedFields,
                'values' => $changedValues,
            ],
        );
    }

    protected function decimalToUnits(string|int|float $value, int $scale): int
    {
        $value = (string) $value;

        if (! preg_match('/^(-?)(\d+)(?:\.(\d+))?$/', $value, $parts)) {
            throw new \InvalidArgumentException('Nilai desimal tersimpan tidak valid.');
        }

        $fraction = $parts[3] ?? '';

        if (strlen($fraction) > $scale) {
            throw new \InvalidArgumentException('Skala nilai desimal tersimpan tidak valid.');
        }

        $factor = 10 ** $scale;
        $units = ((int) $parts[2] * $factor)
            + (int) str_pad($fraction, $scale, '0');

        return ($parts[1] ?? '') === '-' ? -$units : $units;
    }
}
