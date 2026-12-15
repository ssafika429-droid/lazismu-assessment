<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['employee_code', 'name', 'position', 'division_id', 'start_date', 'phone', 'email', 'education', 'gender', 'notes'])]
class Employee extends Model
{
    protected function casts(): array
    {
        return [
            'division_id' => 'integer',
            'created_by' => 'integer',
            'start_date' => 'date',
            'gender' => 'string',
            'status' => 'string',
        ];
    }

    public function division(): BelongsTo
    {
        return $this->belongsTo(Division::class, 'division_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * Akun login milik pegawai ini (paling banyak satu; dijamin UNIQUE users.employee_id).
     */
    public function account(): HasOne
    {
        return $this->hasOne(User::class, 'employee_id');
    }

    public function assessments(): HasMany
    {
        return $this->hasMany(Assessment::class, 'employee_id');
    }

    public function statusHistories(): HasMany
    {
        return $this->hasMany(EmployeeStatusHistory::class, 'employee_id');
    }
}
