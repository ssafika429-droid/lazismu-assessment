<?php

namespace App\Services\Assessment;

use App\Models\AssessmentQuestionSnapshot;
use App\Models\AssessmentScore;
use App\Models\Indicator;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AssessmentScoringService extends AssessmentServiceSupport
{
    public function recordScore(
        User $actor,
        int $assessmentId,
        int $indicatorId,
        string|int|float $score,
        ?string $notes = null,
    ): AssessmentScore {
        $data = $this->validateInput([
            'score' => (string) $score,
            'notes' => $notes,
        ], [
            'score' => ['required', 'string', 'regex:/^\d{1,3}(?:\.\d{1,2})?$/'],
            'notes' => ['nullable', 'string'],
        ]);
        $scoreUnits = $this->decimalToUnits($data['score'], 2);

        return DB::transaction(function () use ($actor, $assessmentId, $indicatorId, $scoreUnits, $data): AssessmentScore {
            $assessment = $this->lockAssessment($assessmentId);
            $this->authorizeSdaEdit($actor, $assessment);

            if (AssessmentQuestionSnapshot::query()->where('assessment_id', $assessment->id)->exists()) {
                throw ValidationException::withMessages([
                    'assessment' => 'Asesmen Question Bank harus menggunakan jawaban snapshot, bukan skor indikator lama.',
                ]);
            }

            $indicator = Indicator::query()
                ->whereKey($indicatorId)
                ->firstOrFail();

            if ((int) $indicator->assessment_type_id !== (int) $assessment->assessment_type_id) {
                throw ValidationException::withMessages([
                    'indicator_id' => 'Indikator tidak termasuk dalam jenis asesmen ini.',
                ]);
            }

            $definitions = collect($this->indicatorDefinitionsFor($assessment, $actor))
                ->keyBy('id');
            $definition = $definitions->get($indicatorId);

            if ($definition === null) {
                throw ValidationException::withMessages([
                    'indicator_id' => 'Indikator tidak termasuk dalam snapshot asesmen ini.',
                ]);
            }

            $minUnits = $this->decimalToUnits($definition['scale_min'], 2);
            $maxUnits = $this->decimalToUnits($definition['scale_max'], 2);

            if (
                $minUnits < 0
                || $maxUnits <= 0
                || $maxUnits <= $minUnits
                || $scoreUnits < $minUnits
                || $scoreUnits > $maxUnits
            ) {
                throw ValidationException::withMessages([
                    'score' => 'Nilai harus berada dalam rentang skala indikator.',
                ]);
            }

            $existingScore = $assessment->scores()
                ->where('indicator_id', $indicator->id)
                ->lockForUpdate()
                ->first();

            if ($existingScore !== null && $assessment->status !== 'PERLU_REVISI') {
                throw ValidationException::withMessages([
                    'indicator_id' => 'Indikator ini sudah memiliki skor pada asesmen tersebut.',
                ]);
            }

            $weightUnits = $this->decimalToUnits($definition['weight'], 2);
            $weightedScore = round(
                (($scoreUnits / 100) / ($maxUnits / 100)) * ($weightUnits / 100),
                4,
            );

            $assessmentScore = $existingScore ?? new AssessmentScore;
            $oldData = $existingScore === null ? null : [
                'score' => $existingScore->score,
                'weight_snapshot' => $existingScore->weight_snapshot,
                'scale_min_snapshot' => $existingScore->scale_min_snapshot,
                'scale_max_snapshot' => $existingScore->scale_max_snapshot,
                'weighted_score' => $existingScore->weighted_score,
                'notes' => $existingScore->notes,
                'scored_by' => $existingScore->scored_by,
            ];
            $assessmentScore->forceFill([
                'assessment_id' => $assessment->id,
                'indicator_id' => $indicator->id,
                'score' => number_format($scoreUnits / 100, 2, '.', ''),
                'weight_snapshot' => $definition['weight'],
                'scale_min_snapshot' => $definition['scale_min'],
                'scale_max_snapshot' => $definition['scale_max'],
                'weighted_score' => number_format($weightedScore, 4, '.', ''),
                'notes' => $data['notes'],
                'scored_by' => $actor->id,
            ])->save();

            $this->writeAudit(
                $actor,
                $existingScore === null ? 'SCORE' : 'SCORE_CORRECTION',
                'assessment_scores',
                (int) $assessmentScore->id,
                $oldData,
                [
                    'assessment_id' => $assessment->id,
                    'indicator_id' => $indicator->id,
                    'score' => $assessmentScore->score,
                    'weight_snapshot' => $assessmentScore->weight_snapshot,
                    'scale_min_snapshot' => $assessmentScore->scale_min_snapshot,
                    'scale_max_snapshot' => $assessmentScore->scale_max_snapshot,
                    'weighted_score' => $assessmentScore->weighted_score,
                ],
            );

            $this->refreshSummary($assessment);

            return $assessmentScore;
        });
    }
}
