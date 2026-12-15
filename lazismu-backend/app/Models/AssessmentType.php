<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['code', 'name', 'description', 'is_active'])]
class AssessmentType extends Model
{
    public const CODES = [
        'REKRUTMEN',
        'STUDI_KONTRAK',
        'PROMOSI_KADIV',
        'PROMOSI_MANAGER',
    ];

    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function assessments(): HasMany
    {
        return $this->hasMany(Assessment::class, 'assessment_type_id');
    }

    public function indicators(): HasMany
    {
        return $this->hasMany(Indicator::class, 'assessment_type_id');
    }
}
