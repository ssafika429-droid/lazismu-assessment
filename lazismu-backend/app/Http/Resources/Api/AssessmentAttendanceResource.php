<?php

namespace App\Http\Resources\Api;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AssessmentAttendanceResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'work_days' => $this->work_days,
            'present_days' => $this->present,
            'permit_days' => $this->permit,
            'sick_days' => $this->sick,
            'business_trip_days' => $this->business_trip_days,
            'attendance_percentage' => $this->attendance_percentage,
            'period_name' => $this->period_name,
            'leave_days' => $this->leave_days,
            'alpha' => $this->alpha,
            'late' => $this->late,
            'notes' => $this->notes,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
