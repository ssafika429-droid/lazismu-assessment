<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['assessment_code', 'employee_id', 'assessment_type_id', 'assessment_period_id'])]
class Assessment extends Model
{
    protected function casts(): array
    {
        return [
            'employee_id' => 'integer',
            'assessment_type_id' => 'integer',
            'assessment_period_id' => 'integer',
            'created_by' => 'integer',
            'status' => 'string',
            'submitted_at' => 'datetime',
            'completed_at' => 'datetime',
            'total_score' => 'decimal:2',
            'average_score' => 'decimal:2',
            'score_percentage' => 'decimal:2',
        ];
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }

    public function assessmentType(): BelongsTo
    {
        return $this->belongsTo(AssessmentType::class, 'assessment_type_id');
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(AssessmentPeriod::class, 'assessment_period_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function scores(): HasMany
    {
        return $this->hasMany(AssessmentScore::class, 'assessment_id');
    }

    public function questionSnapshots(): HasMany
    {
        return $this->hasMany(AssessmentQuestionSnapshot::class, 'assessment_id');
    }

    public function attendance(): HasOne
    {
        return $this->hasOne(AssessmentAttendance::class, 'assessment_id');
    }

    public function interview(): HasOne
    {
        return $this->hasOne(AssessmentInterview::class, 'assessment_id');
    }

    public function tests(): HasOne
    {
        return $this->hasOne(AssessmentTest::class, 'assessment_id');
    }

    public function files(): HasMany
    {
        return $this->hasMany(AssessmentFile::class, 'assessment_id');
    }

    public function promotionDetail(): HasOne
    {
        return $this->hasOne(PromotionDetail::class, 'assessment_id');
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(AssessmentReview::class, 'assessment_id');
    }

    public function histories(): HasMany
    {
        return $this->hasMany(AssessmentHistory::class, 'assessment_id');
    }

    public function employeeStatusHistories(): HasMany
    {
        return $this->hasMany(EmployeeStatusHistory::class, 'assessment_id');
    }

    public function notifications(): HasMany
    {
        return $this->hasMany(Notification::class, 'assessment_id');
    }
}
