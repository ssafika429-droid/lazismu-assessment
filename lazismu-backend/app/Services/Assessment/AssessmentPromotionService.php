<?php

namespace App\Services\Assessment;

use App\Models\PromotionDetail;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Jabatan tujuan pengajuan Promosi Kadiv / Promosi Manager.
 * Jabatan dan divisi saat ini diambil dari data karyawan; jabatan tujuan hanya dari input SDA.
 */
class AssessmentPromotionService extends AssessmentServiceSupport
{
    public const PROMOTION_TYPES = ['PROMOSI_KADIV', 'PROMOSI_MANAGER'];

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function save(User $actor, int $assessmentId, array $attributes): PromotionDetail
    {
        return DB::transaction(function () use ($actor, $assessmentId, $attributes): PromotionDetail {
            $assessment = $this->lockAssessment($assessmentId);
            $this->authorizeSdaEdit($actor, $assessment);
            $assessment->loadMissing('assessmentType:id,code', 'employee:id,position,division_id');

            if (! in_array($assessment->assessmentType?->code, self::PROMOTION_TYPES, true)) {
                throw ValidationException::withMessages([
                    'assessment' => 'Jabatan tujuan hanya untuk asesmen Promosi Kadiv atau Promosi Manager.',
                ]);
            }

            $detail = $assessment->promotionDetail()->lockForUpdate()->first() ?? new PromotionDetail;
            $employeePosition = trim((string) $assessment->employee?->position);
            $currentPosition = $employeePosition !== ''
                ? $employeePosition
                : trim((string) ($attributes['current_position'] ?? $detail->current_position ?? ''));

            if ($currentPosition === '') {
                throw ValidationException::withMessages([
                    'current_position' => 'Jabatan saat ini belum ada di data karyawan. Isi jabatan saat ini.',
                ]);
            }

            $old = $detail->exists ? $detail->only(['current_position', 'proposed_position', 'proposed_division_id']) : null;
            $detail->forceFill([
                'assessment_id' => $assessment->id,
                'current_position' => $currentPosition,
                'current_division_id' => $assessment->employee?->division_id,
                'proposed_position' => trim($attributes['proposed_position']),
                'proposed_division_id' => array_key_exists('proposed_division_id', $attributes)
                    ? $attributes['proposed_division_id']
                    : $detail->proposed_division_id,
                'recommendation' => array_key_exists('recommendation', $attributes)
                    ? $attributes['recommendation']
                    : $detail->recommendation,
            ])->save();

            $this->writeAudit(
                $actor,
                'PROMOTION_DETAIL_SAVE',
                'promotion_details',
                (int) $detail->id,
                $old,
                $detail->only(['current_position', 'proposed_position', 'proposed_division_id']),
            );

            return $detail;
        });
    }
}
