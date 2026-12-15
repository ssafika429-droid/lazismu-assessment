<?php

namespace App\Models;

use App\Notifications\FrontendResetPasswordNotification;
// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

#[Fillable(['username', 'name', 'email', 'password', 'avatar'])]
#[Hidden(['password'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'role_id' => 'integer',
            'division_id' => 'integer',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'must_change_password' => 'boolean',
            'last_login_at' => 'datetime',
        ];
    }

    public function sendPasswordResetNotification(#[\SensitiveParameter] $token): void
    {
        $this->notify(new FrontendResetPasswordNotification($token));
    }

    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class, 'role_id');
    }

    public function division(): BelongsTo
    {
        return $this->belongsTo(Division::class, 'division_id');
    }

    /**
     * Identitas pegawai/kandidat yang menjadi pemilik akun (users.employee_id, UNIQUE).
     */
    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }

    public function employeesCreated(): HasMany
    {
        return $this->hasMany(Employee::class, 'created_by');
    }

    public function assessmentsCreated(): HasMany
    {
        return $this->hasMany(Assessment::class, 'created_by');
    }

    public function indicatorsCreated(): HasMany
    {
        return $this->hasMany(Indicator::class, 'created_by');
    }

    public function questionsCreated(): HasMany
    {
        return $this->hasMany(Question::class, 'created_by');
    }

    public function questionVersionsCreated(): HasMany
    {
        return $this->hasMany(QuestionVersion::class, 'created_by');
    }

    public function questionBankConfigurationsCreated(): HasMany
    {
        return $this->hasMany(QuestionBankConfiguration::class, 'created_by');
    }

    public function scoresScored(): HasMany
    {
        return $this->hasMany(AssessmentScore::class, 'scored_by');
    }

    public function filesUploaded(): HasMany
    {
        return $this->hasMany(AssessmentFile::class, 'uploaded_by');
    }

    public function assessmentReviews(): HasMany
    {
        return $this->hasMany(AssessmentReview::class, 'reviewer_id');
    }

    public function assessmentHistoriesPerformed(): HasMany
    {
        return $this->hasMany(AssessmentHistory::class, 'performed_by');
    }

    public function employeeStatusHistoriesChanged(): HasMany
    {
        return $this->hasMany(EmployeeStatusHistory::class, 'changed_by');
    }

    public function auditLogs(): HasMany
    {
        return $this->hasMany(AuditLog::class, 'user_id');
    }

    public function notifications(): HasMany
    {
        return $this->hasMany(Notification::class, 'user_id');
    }
}
