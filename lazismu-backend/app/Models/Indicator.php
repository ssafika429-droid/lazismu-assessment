<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['indicator_code', 'assessment_type_id', 'name', 'description', 'weight', 'scale_min', 'scale_max', 'display_order', 'is_active', 'created_by'])]
class Indicator extends Model
{
    protected function casts(): array
    {
        return [
            'assessment_type_id' => 'integer',
            'created_by' => 'integer',
            'weight' => 'decimal:2',
            'scale_min' => 'decimal:2',
            'scale_max' => 'decimal:2',
            'display_order' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function assessmentType(): BelongsTo
    {
        return $this->belongsTo(AssessmentType::class, 'assessment_type_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function scores(): HasMany
    {
        return $this->hasMany(AssessmentScore::class, 'indicator_id');
    }
}
