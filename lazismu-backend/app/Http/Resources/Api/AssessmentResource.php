<?php

namespace App\Http\Resources\Api;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AssessmentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $user?->loadMissing('role');
        $role = $user?->role?->name;
        $deleteBlockReason = $this->deleteBlockReason();

        return [
            'id' => $this->id,
            'assessment_code' => $this->assessment_code,
            'status' => $this->status,
            'employee' => $this->whenLoaded('employee', function () use ($role): ?array {
                if ($this->employee === null) {
                    return null;
                }

                $employee = [
                    'id' => $this->employee->id,
                    'employee_code' => $this->employee->employee_code,
                    'name' => $this->employee->name,
                    'position' => $this->employee->position,
                    'status' => $this->employee->status,
                    'division' => $this->employee->division === null ? null : [
                        'id' => $this->employee->division->id,
                        'code' => $this->employee->division->code,
                        'name' => $this->employee->division->name,
                    ],
                ];

                if ($role === 'sda') {
                    $employee['created_at'] = $this->employee->created_at?->toISOString();
                    $employee['updated_at'] = $this->employee->updated_at?->toISOString();
                }

                return $employee;
            }),
            'assessment_type' => $this->whenLoaded(
                'assessmentType',
                fn (): ?array => $this->assessmentType === null ? null : [
                    'id' => $this->assessmentType->id,
                    'code' => $this->assessmentType->code,
                    'name' => $this->assessmentType->name,
                ],
            ),
            'assessment_period' => $this->whenLoaded(
                'period',
                fn (): ?array => $this->period === null ? null : [
                    'id' => $this->period->id,
                    'name' => $this->period->name,
                    'start_date' => $this->period->start_date?->toDateString(),
                    'end_date' => $this->period->end_date?->toDateString(),
                ],
            ),
            'total_score' => $this->total_score,
            'average_score' => $this->average_score,
            'score_percentage' => $this->score_percentage,
            'sda_conclusion' => $this->sda_conclusion,
            'final_result' => $this->resolvedFinalResult(),
            'promotion_detail' => $this->whenLoaded('promotionDetail', fn (): ?array => $this->promotionDetail === null ? null : [
                'current_position' => $this->promotionDetail->current_position,
                'proposed_position' => $this->promotionDetail->proposed_position,
                'current_division' => $this->promotionDetail->currentDivision === null ? null : [
                    'id' => $this->promotionDetail->currentDivision->id,
                    'name' => $this->promotionDetail->currentDivision->name,
                ],
                'proposed_division' => $this->promotionDetail->proposedDivision === null ? null : [
                    'id' => $this->promotionDetail->proposedDivision->id,
                    'name' => $this->promotionDetail->proposedDivision->name,
                ],
                'recommendation' => $this->promotionDetail->recommendation,
            ]),
            'is_deletable' => $role === 'sda' && $deleteBlockReason === null,
            'delete_block_reason' => $deleteBlockReason,
            'division_review' => $this->whenLoaded('reviews', fn (): ?array => $this->latestReviewPayload('kadiv')),
            'manager_decision' => $this->whenLoaded('reviews', fn (): ?array => $this->latestReviewPayload('manager')),
            'created_at' => $this->created_at?->toISOString(),
            'submitted_at' => $this->submitted_at?->toISOString(),
            'completed_at' => $this->completed_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'scores' => $this->whenLoaded(
                'scores',
                function (): array {
                    $hasQuestionBankSnapshots = $this->relationLoaded('questionSnapshots')
                        && $this->questionSnapshots->isNotEmpty();
                    $indicatorSnapshots = $hasQuestionBankSnapshots
                        ? $this->questionSnapshots
                            ->where('response_type_snapshot', 'SCORE')
                            ->keyBy('indicator_id')
                        : collect();

                    return $this->scores->map(function ($score) use ($hasQuestionBankSnapshots, $indicatorSnapshots): array {
                        $snapshot = $indicatorSnapshots->get((int) $score->indicator_id);

                        return [
                            'id' => $score->id,
                            'indicator' => $snapshot !== null
                                ? [
                                    'id' => $snapshot->indicator_id,
                                    'code' => $snapshot->indicator_code_snapshot,
                                    'name' => $snapshot->indicator_name_snapshot,
                                ]
                                : ($hasQuestionBankSnapshots || $score->indicator === null ? null : [
                                    'id' => $score->indicator->id,
                                    'code' => $score->indicator->indicator_code,
                                    'name' => $score->indicator->name,
                                ]),
                            'score' => $score->score,
                            'weight_snapshot' => $score->weight_snapshot,
                            'scale_min_snapshot' => $score->scale_min_snapshot,
                            'scale_max_snapshot' => $score->scale_max_snapshot,
                            'weighted_score' => $score->weighted_score,
                            'notes' => $score->notes,
                            'scored_at' => $score->scored_at?->toISOString(),
                        ];
                    })->all();
                },
            ),
            'questionnaire' => $this->whenLoaded('questionSnapshots', function (): array {
                $snapshots = $this->questionSnapshots;
                $questions = $snapshots->map(fn ($snapshot): array => [
                    'snapshot_id' => $snapshot->id,
                    'prompt' => $snapshot->prompt_snapshot,
                    'response_type' => $snapshot->response_type_snapshot,
                    'required' => $snapshot->is_required_snapshot,
                    'order' => $snapshot->display_order_snapshot,
                    'scale' => [
                        'min' => $snapshot->question_scale_min_snapshot,
                        'max' => $snapshot->question_scale_max_snapshot,
                    ],
                    'indicator' => $snapshot->indicator_id === null ? null : [
                        'id' => $snapshot->indicator_id,
                        'code' => $snapshot->indicator_code_snapshot,
                        'name' => $snapshot->indicator_name_snapshot,
                        'scale_min' => $snapshot->indicator_scale_min_snapshot,
                        'scale_max' => $snapshot->indicator_scale_max_snapshot,
                        'weight' => $snapshot->indicator_weight_snapshot,
                    ],
                    'answer' => $snapshot->answer === null
                        ? null
                        : ($snapshot->response_type_snapshot === 'SCORE'
                            ? ['score' => $snapshot->answer->score_value]
                            : ['text' => $snapshot->answer->text_value]),
                ]);

                return [
                    'mode' => $snapshots->isEmpty() ? 'LEGACY' : 'QUESTION_BANK',
                    'assessment_id' => $this->id,
                    'configuration_id' => $snapshots->first()?->configuration_id,
                    'questions' => $questions->all(),
                    'items' => $snapshots->map(fn ($snapshot): array => [
                        'snapshot_id' => $snapshot->id,
                        'prompt' => $snapshot->prompt_snapshot,
                        'response_type' => $snapshot->response_type_snapshot,
                        'is_required' => $snapshot->is_required_snapshot,
                        'display_order' => $snapshot->display_order_snapshot,
                        'indicator' => $snapshot->indicator_id === null ? null : [
                            'id' => $snapshot->indicator_id,
                            'code' => $snapshot->indicator_code_snapshot,
                            'name' => $snapshot->indicator_name_snapshot,
                            'scale_min' => $snapshot->indicator_scale_min_snapshot,
                            'scale_max' => $snapshot->indicator_scale_max_snapshot,
                            'weight' => $snapshot->indicator_weight_snapshot,
                        ],
                        'question_scale_min' => $snapshot->question_scale_min_snapshot,
                        'question_scale_max' => $snapshot->question_scale_max_snapshot,
                        'answer' => $snapshot->answer === null
                            ? null
                            : ($snapshot->response_type_snapshot === 'SCORE'
                                ? ['score' => $snapshot->answer->score_value]
                                : ['text' => $snapshot->answer->text_value]),
                    ])->all(),
                ];
            }),
            'attendance' => $this->whenLoaded('attendance', fn (): ?array => $this->attendance === null ? null : [
                'period_name' => $this->attendance->period_name,
                'work_days' => $this->attendance->work_days,
                'present' => $this->attendance->present,
                'permit' => $this->attendance->permit,
                'sick' => $this->attendance->sick,
                'business_trip_days' => $this->attendance->business_trip_days,
                'leave_days' => $this->attendance->leave_days,
                'alpha' => $this->attendance->alpha,
                'late' => $this->attendance->late,
                'attendance_percentage' => $this->attendance->attendance_percentage,
                'notes' => $this->attendance->notes,
            ]),
            'interview' => $this->whenLoaded('interview', function () use ($role): ?array {
                if ($this->interview === null) {
                    return null;
                }

                $interview = [
                    'commitment' => $this->interview->commitment,
                    'self_description' => $this->interview->self_description,
                    'achievements' => $this->interview->achievements,
                    'problem_solving' => $this->interview->problem_solving,
                    'family_relations' => $this->interview->family_relations,
                    'teamwork' => $this->interview->teamwork,
                    'positive_traits' => $this->interview->positive_traits,
                    'negative_traits' => $this->interview->negative_traits,
                    'work_initiative' => $this->interview->work_initiative,
                    'aik_knowledge' => $this->interview->aik_knowledge,
                    'zakat_institutions' => $this->interview->zakat_institutions,
                    'philanthropy_knowledge' => $this->interview->philanthropy_knowledge,
                    'lazismu_knowledge' => $this->interview->lazismu_knowledge,
                ];

                if ($role === 'manager') {
                    unset($interview['family_relations']);
                }

                return $interview;
            }),
            'tests' => $this->whenLoaded('tests', fn (): ?array => $this->tests === null ? null : [
                'disc_result' => $this->tests->disc_result,
                'kreaplin_result' => $this->tests->kreaplin_result,
                'aik_result' => $this->tests->aik_result,
                'cognitive_result' => $this->tests->cognitive_result,
            ]),
            'histories' => $this->whenLoaded(
                'histories',
                fn (): array => $this->histories->map(fn ($history): array => [
                    'old_status' => $history->old_status,
                    'new_status' => $history->new_status,
                    'action' => $history->action,
                    'description' => $history->description,
                    'created_at' => $history->created_at?->toISOString(),
                    'performer' => $history->performer === null ? null : [
                        'id' => $history->performer->id,
                        'name' => $history->performer->name,
                    ],
                ])->all(),
            ),
        ];
    }

    /**
     * Review terakhir dari peran tertentu (null bila belum ada).
     *
     * @return array{decision: string, note: ?string, reviewer_name: ?string, reviewed_at: ?string}|null
     */
    private function latestReviewPayload(string $role): ?array
    {
        $review = $this->reviews->where('reviewer_role', $role)->last();

        if ($review === null) {
            return null;
        }

        return [
            'decision' => $review->action,
            'note' => $review->comments,
            'reviewer_name' => $review->reviewer?->name,
            'reviewed_at' => $review->reviewed_at?->toISOString(),
        ];
    }
}
