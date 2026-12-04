<?php

namespace App\Services\Assessment;

use App\Models\Assessment;
use App\Models\AssessmentAttendance;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class AssessmentAttendanceService
{
    public function __construct(private AssessmentService $assessmentService) {}

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function save(User $actor, int $assessmentId, array $attributes): AssessmentAttendance
    {
        return DB::transaction(function () use ($actor, $assessmentId, $attributes): AssessmentAttendance {
            $assessment = Assessment::query()
                ->lockForUpdate()
                ->findOrFail($assessmentId);
            $existing = $assessment->attendance()->first();

            return $this->assessmentService->recordAttendance($actor, $assessment->id, [
                'work_days' => $this->value($attributes, 'work_days', $existing?->work_days),
                'present' => $this->value($attributes, 'present_days', $existing?->present, 0),
                'permit' => $this->value($attributes, 'permit_days', $existing?->permit, 0),
                'sick' => $this->value($attributes, 'sick_days', $existing?->sick, 0),
                'business_trip_days' => $this->value(
                    $attributes,
                    'business_trip_days',
                    $existing?->business_trip_days,
                    0,
                ),
                'period_name' => $this->value($attributes, 'period_name', $existing?->period_name),
                'leave_days' => $this->value($attributes, 'leave_days', $existing?->leave_days, 0),
                'alpha' => $this->value($attributes, 'alpha', $existing?->alpha, 0),
                'late' => $this->value($attributes, 'late', $existing?->late, 0),
                'notes' => $this->value($attributes, 'notes', $existing?->notes),
            ]);
        });
    }

    private function value(array $attributes, string $key, mixed $existing, mixed $default = null): mixed
    {
        if (array_key_exists($key, $attributes)) {
            return $attributes[$key];
        }

        return $existing ?? $default;
    }
}
