<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['assessment_id', 'period_name', 'work_days', 'present', 'permit', 'sick', 'business_trip_days', 'leave_days', 'alpha', 'late', 'notes'])]
class AssessmentAttendance extends Model
{
    protected $table = 'assessment_attendance';

    protected function casts(): array
    {
        return [
            'assessment_id' => 'integer',
            'work_days' => 'integer',
            'present' => 'integer',
            'permit' => 'integer',
            'sick' => 'integer',
            'business_trip_days' => 'integer',
            'leave_days' => 'integer',
            'alpha' => 'integer',
            'late' => 'integer',
            'attendance_percentage' => 'decimal:2',
        ];
    }

    public function assessment(): BelongsTo
    {
        return $this->belongsTo(Assessment::class, 'assessment_id');
    }
}
