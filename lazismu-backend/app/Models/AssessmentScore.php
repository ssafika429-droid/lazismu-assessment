<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['assessment_id', 'indicator_id', 'score', 'notes'])]
class AssessmentScore extends Model
{
    public const CREATED_AT = 'scored_at';

    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'assessment_id' => 'integer',
            'indicator_id' => 'integer',
            'scored_by' => 'integer',
            'score' => 'decimal:2',
            'weight_snapshot' => 'decimal:2',
            'scale_min_snapshot' => 'decimal:2',
            'scale_max_snapshot' => 'decimal:2',
            'weighted_score' => 'decimal:4',
            'scored_at' => 'datetime',
        ];
    }

    public function assessment(): BelongsTo
    {
        return $this->belongsTo(Assessment::class, 'assessment_id');
    }

    public function indicator(): BelongsTo
    {
        return $this->belongsTo(Indicator::class, 'indicator_id');
    }

    public function scorer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'scored_by');
    }
}
