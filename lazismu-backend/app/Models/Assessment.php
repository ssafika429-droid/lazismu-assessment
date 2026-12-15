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

    /**
     * Hasil akhir keputusan Manager. Asesmen yang diputuskan sebelum kolom final_result diisi
     * dibaca dari review Manager yang sudah tersimpan (tanpa mengubah data).
     */
    public function resolvedFinalResult(): ?string
    {
        if ($this->final_result !== null && $this->final_result !== '') {
            return $this->final_result;
        }

        if (! $this->relationLoaded('reviews')) {
            return null;
        }

        $managerActions = $this->reviews->where('reviewer_role', 'manager')->pluck('action');

        return match (true) {
            in_array($this->status, ['DISETUJUI', 'SELESAI'], true) && $managerActions->contains('APPROVE') => 'Disetujui',
            $this->status === 'DITOLAK' && $managerActions->contains('REJECT') => 'Ditolak',
            default => null,
        };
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

    /**
     * Alasan asesmen tidak boleh dihapus, atau null bila statusnya memungkinkan (DRAFT yang belum pernah
     * dikirim dan belum direview). Memakai relasi reviews yang sudah dimuat bila ada (tanpa query tambahan).
     */
    public function deleteBlockReason(): ?string
    {
        if ($this->status === 'PERLU_REVISI') {
            return 'Asesmen berstatus Perlu Revisi sudah pernah dikirim dan direview, sehingga tidak dapat dihapus. Perbaiki lalu ajukan ulang.';
        }

        if ($this->status !== 'DRAFT') {
            return 'Asesmen yang sudah dikirim, sedang direview, atau sudah diputuskan tidak dapat dihapus karena menjadi bagian dari riwayat.';
        }

        $hasReviews = $this->relationLoaded('reviews') ? $this->reviews->isNotEmpty() : $this->reviews()->exists();

        if ($this->submitted_at !== null || $hasReviews) {
            return 'Asesmen ini sudah pernah dikirim sebelumnya sehingga riwayatnya harus dipertahankan dan tidak dapat dihapus.';
        }

        return null;
    }
}
