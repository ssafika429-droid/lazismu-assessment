<?php

namespace App\Http\Resources\Api;

use App\Models\AssessmentReview;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DivisionReportResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $user?->loadMissing('role');
        $isSda = $user?->role?->name === 'sda';

        $employee = $this->employee === null ? null : [
            'id' => $this->employee->id,
            'employee_code' => $this->employee->employee_code,
            'name' => $this->employee->name,
            'position' => $this->employee->position,
            'division' => $this->employee->division === null ? null : [
                'id' => $this->employee->division->id,
                'code' => $this->employee->division->code,
                'name' => $this->employee->division->name,
            ],
        ];

        if ($employee !== null && $isSda) {
            $employee['created_at'] = $this->employee->created_at?->toISOString();
            $employee['updated_at'] = $this->employee->updated_at?->toISOString();
        }

        return [
            'id' => $this->id,
            'assessment_code' => $this->assessment_code,
            'status' => $this->status,
            'is_deletable' => $isSda && $this->deleteBlockReason() === null,
            'delete_block_reason' => $isSda ? $this->deleteBlockReason() : null,
            'employee' => $employee,
            'assessment_type' => $this->assessmentType === null ? null : [
                'code' => $this->assessmentType->code,
                'name' => $this->assessmentType->name,
            ],
            'total_score' => $this->total_score,
            'average_score' => $this->average_score,
            'score_percentage' => $this->score_percentage,
            'attendance_percentage' => $this->attendance?->attendance_percentage,
            'final_result' => $this->resolvedFinalResult(),
            'kadiv_review' => $this->latestReviewFor('kadiv'),
            'manager_review' => $this->latestReviewFor('manager'),
            'promotion_detail' => $this->promotionDetail === null ? null : [
                'current_position' => $this->promotionDetail->current_position,
                'proposed_position' => $this->promotionDetail->proposed_position,
                'current_division' => $this->promotionDetail->currentDivision === null ? null : [
                    'id' => $this->promotionDetail->currentDivision->id,
                    'code' => $this->promotionDetail->currentDivision->code,
                    'name' => $this->promotionDetail->currentDivision->name,
                ],
                'proposed_division' => $this->promotionDetail->proposedDivision === null ? null : [
                    'id' => $this->promotionDetail->proposedDivision->id,
                    'code' => $this->promotionDetail->proposedDivision->code,
                    'name' => $this->promotionDetail->proposedDivision->name,
                ],
                'recommendation' => $this->promotionDetail->recommendation,
            ],
            'created_at' => $this->created_at?->toISOString(),
            'submitted_at' => $this->submitted_at?->toISOString(),
            'completed_at' => $this->completed_at?->toISOString(),
        ];
    }

    /**
     * @return array{action: string, comments: ?string, notes: ?string, reviewed_at: ?string}|null
     */
    private function latestReviewFor(string $role): ?array
    {
        /** @var AssessmentReview|null $review */
        $review = $this->reviews->firstWhere('reviewer_role', $role);

        if ($review === null) {
            return null;
        }

        return [
            'action' => $review->action,
            'comments' => $review->comments,
            'notes' => $review->notes,
            'reviewed_at' => $review->reviewed_at?->toISOString(),
        ];
    }
}
