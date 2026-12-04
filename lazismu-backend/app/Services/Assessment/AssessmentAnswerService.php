<?php

namespace App\Services\Assessment;

use App\Models\Assessment;
use App\Models\AssessmentAnswer;
use App\Models\AssessmentQuestionSnapshot;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AssessmentAnswerService extends AssessmentServiceSupport
{
    /**
     * @param  array<int, array{snapshot_id: int|string, score?: int|float|string|null, text?: string|null}>  $items
     * @param  string|null  $revisionReason
     */
    public function save(
        User $actor,
        int $assessmentId,
        array $items,
        ?string $revisionReason = null,
    ): Assessment {
        return DB::transaction(function () use ($actor, $assessmentId, $items, $revisionReason): Assessment {
            $assessment = $this->lockAssessment($assessmentId);
            $this->authorizeSdaEdit($actor, $assessment);
            $revisionData = $this->validateInput(
                ['revision_reason' => $revisionReason],
                [
                    'revision_reason' => $assessment->status === 'PERLU_REVISI'
                        ? ['required', 'string', 'not_regex:/(*UCP)\A[\p{Z}\s\x00]*\z/u']
                        : ['sometimes', 'nullable', 'string'],
                ],
            );
            $revisionReason = $revisionData['revision_reason'] ?? null;

            $snapshots = AssessmentQuestionSnapshot::query()
                ->where('assessment_id', $assessment->id)
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            if ($snapshots->isEmpty()) {
                $this->invalid('answers', 'Jawaban hanya dapat disimpan untuk asesmen Question Bank.');
            }

            $existingAnswers = AssessmentAnswer::query()
                ->whereIn('snapshot_id', $snapshots->modelKeys())
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('snapshot_id');

            $operations = [];
            $seenSnapshotIds = [];
            $changedScoreIndicatorIds = [];

            foreach ($items as $index => $item) {
                $attribute = "answers.{$index}";
                $snapshotId = (int) $item['snapshot_id'];

                if (array_key_exists($snapshotId, $seenSnapshotIds)) {
                    $this->invalid("{$attribute}.snapshot_id", 'Snapshot ID tidak boleh duplikat.');
                }
                $seenSnapshotIds[$snapshotId] = true;

                /** @var AssessmentQuestionSnapshot|null $snapshot */
                $snapshot = $snapshots->get($snapshotId);

                if ($snapshot === null) {
                    $this->invalid(
                        "{$attribute}.snapshot_id",
                        'Snapshot tidak termasuk dalam asesmen ini.',
                    );
                }

                $hasScore = array_key_exists('score', $item);
                $hasText = array_key_exists('text', $item);

                if ($hasScore === $hasText) {
                    $this->invalid($attribute, 'Berikan tepat satu field score atau text.');
                }

                $responseType = $snapshot->response_type_snapshot;

                if (! in_array($responseType, ['SCORE', 'TEXT'], true)) {
                    $this->invalid("{$attribute}.snapshot_id", 'Tipe respons snapshot tidak valid.');
                }

                if (($responseType === 'SCORE') !== $hasScore) {
                    $this->invalid(
                        $hasScore ? "{$attribute}.score" : "{$attribute}.text",
                        'Field jawaban tidak sesuai dengan tipe respons snapshot.',
                    );
                }

                $scoreValue = null;
                $textValue = null;

                if ($hasScore && $item['score'] !== null) {
                    $score = (string) $item['score'];

                    if (preg_match('/\A\d{1,3}(?:\.\d{1,2})?\z/', $score) !== 1) {
                        $this->invalid(
                            "{$attribute}.score",
                            'Nilai skor harus nonnegatif dan memiliki maksimal dua angka desimal.',
                        );
                    }

                    $scoreUnits = $this->decimalToUnits($score, 2);
                    $min = $snapshot->question_scale_min_snapshot;
                    $max = $snapshot->question_scale_max_snapshot;

                    if ($min === null || $max === null) {
                        $this->invalid("{$attribute}.snapshot_id", 'Skala snapshot SCORE tidak valid.');
                    }

                    $minUnits = $this->decimalToUnits($min, 2);
                    $maxUnits = $this->decimalToUnits($max, 2);

                    if ($minUnits < 0 || $maxUnits <= 0 || $maxUnits <= $minUnits) {
                        $this->invalid("{$attribute}.snapshot_id", 'Skala snapshot SCORE tidak valid.');
                    }

                    if ($scoreUnits < $minUnits || $scoreUnits > $maxUnits) {
                        $this->invalid(
                            "{$attribute}.score",
                            'Nilai harus berada dalam rentang skala snapshot.',
                        );
                    }

                    $scoreValue = number_format($scoreUnits / 100, 2, '.', '');
                }

                if ($hasText && $item['text'] !== null) {
                    if (! is_string($item['text']) || strlen($item['text']) > 65535) {
                        $this->invalid(
                            "{$attribute}.text",
                            'Teks jawaban melebihi kapasitas penyimpanan.',
                        );
                    }

                    $textValue = $item['text'];
                }

                /** @var AssessmentAnswer|null $existing */
                $existing = $existingAnswers->get($snapshotId);

                if ($existing !== null && $existing->response_type !== $responseType) {
                    $this->invalid(
                        "{$attribute}.snapshot_id",
                        'Tipe jawaban tersimpan tidak sesuai dengan snapshot.',
                    );
                }

                if ($scoreValue === null && $textValue === null) {
                    if ($snapshot->is_required_snapshot) {
                        $this->invalid(
                            $hasScore ? "{$attribute}.score" : "{$attribute}.text",
                            'Jawaban wajib tidak dapat dihapus.',
                        );
                    }

                    if ($existing !== null) {
                        $operations[] = [
                            'action' => 'DELETE',
                            'snapshot' => $snapshot,
                            'existing' => $existing,
                        ];
                    }

                    continue;
                }

                if (
                    $existing !== null
                    && $this->scoreValueMatches($existing, $scoreValue)
                    && $existing->text_value === $textValue
                ) {
                    continue;
                }

                $operations[] = [
                    'action' => $existing === null ? 'CREATE' : 'UPDATE',
                    'snapshot' => $snapshot,
                    'existing' => $existing,
                    'response_type' => $responseType,
                    'score_value' => $scoreValue,
                    'text_value' => $textValue,
                ];
            }

            foreach ($operations as $operation) {
                /** @var AssessmentQuestionSnapshot $snapshot */
                $snapshot = $operation['snapshot'];
                /** @var AssessmentAnswer|null $existing */
                $existing = $operation['existing'];

                if ($snapshot->response_type_snapshot === 'SCORE' && $snapshot->indicator_id !== null) {
                    $changedScoreIndicatorIds[(int) $snapshot->indicator_id] = true;
                }

                if ($operation['action'] === 'DELETE') {
                    $oldData = $this->auditData($assessment, $existing, $revisionReason);
                    $existing->delete();

                    $this->writeAudit(
                        $actor,
                        'ANSWER_DELETE',
                        'assessment_answers',
                        (int) $existing->id,
                        $oldData,
                        $this->clearedAuditData($assessment, $existing, $revisionReason),
                    );

                    continue;
                }

                $answer = $existing ?? new AssessmentAnswer;
                $oldData = $existing === null
                    ? null
                    : $this->auditData($assessment, $existing, $revisionReason);
                $answer->forceFill([
                    'snapshot_id' => $snapshot->id,
                    'response_type' => $operation['response_type'],
                    'score_value' => $operation['score_value'],
                    'text_value' => $operation['text_value'],
                ])->save();

                $this->writeAudit(
                    $actor,
                    $operation['action'] === 'CREATE' ? 'ANSWER_CREATE' : 'ANSWER_UPDATE',
                    'assessment_answers',
                    (int) $answer->id,
                    $oldData,
                    $this->auditData($assessment, $answer, $revisionReason),
                );
            }

            if ($operations !== []) {
                $answers = AssessmentAnswer::query()
                    ->whereIn('snapshot_id', $snapshots->modelKeys())
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();

                $this->aggregateQuestionBankScores(
                    $actor,
                    $assessment,
                    $snapshots->values(),
                    $answers,
                    $changedScoreIndicatorIds,
                );
            }

            return $assessment;
        });
    }

    private function scoreValueMatches(AssessmentAnswer $answer, ?string $scoreValue): bool
    {
        $rawScore = $answer->getRawOriginal('score_value');

        if ($scoreValue === null) {
            return $rawScore === null;
        }

        if (
            (! is_string($rawScore) && ! is_int($rawScore) && ! is_float($rawScore))
            || preg_match('/\A\d{1,3}(?:\.\d{1,2})?\z/', (string) $rawScore) !== 1
        ) {
            return false;
        }

        return $this->decimalToUnits((string) $rawScore, 2)
            === $this->decimalToUnits($scoreValue, 2);
    }

    private function auditData(
        Assessment $assessment,
        AssessmentAnswer $answer,
        ?string $revisionReason,
    ): array {
        $scoreValue = $answer->getRawOriginal('score_value');

        if (
            (is_string($scoreValue) || is_int($scoreValue) || is_float($scoreValue))
            && preg_match('/\A\d{1,3}(?:\.\d{1,2})?\z/', (string) $scoreValue) === 1
        ) {
            $scoreValue = number_format(
                $this->decimalToUnits((string) $scoreValue, 2) / 100,
                2,
                '.',
                '',
            );
        }

        $data = [
            'assessment_id' => (int) $assessment->id,
            'snapshot_id' => (int) $answer->snapshot_id,
            'response_type' => $answer->response_type,
            'score_value' => $scoreValue,
            'text_value' => $answer->getRawOriginal('text_value'),
        ];

        if ($revisionReason !== null) {
            $data['revision_reason'] = $revisionReason;
        }

        return $data;
    }

    private function clearedAuditData(
        Assessment $assessment,
        AssessmentAnswer $answer,
        ?string $revisionReason,
    ): array {
        $data = [
            'assessment_id' => (int) $assessment->id,
            'snapshot_id' => (int) $answer->snapshot_id,
            'response_type' => $answer->response_type,
            'score_value' => null,
            'text_value' => null,
        ];

        if ($revisionReason !== null) {
            $data['revision_reason'] = $revisionReason;
        }

        return $data;
    }

    private function invalid(string $attribute, string $message): never
    {
        throw ValidationException::withMessages([$attribute => $message]);
    }
}
