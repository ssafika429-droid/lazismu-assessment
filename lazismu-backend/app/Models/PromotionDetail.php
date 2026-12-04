<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['assessment_id', 'current_position', 'proposed_position', 'current_division_id', 'proposed_division_id', 'recommendation', 'sk_number', 'sk_date', 'effective_date', 'inauguration_date'])]
class PromotionDetail extends Model
{
    protected function casts(): array
    {
        return [
            'assessment_id' => 'integer',
            'current_division_id' => 'integer',
            'proposed_division_id' => 'integer',
            'sk_date' => 'date',
            'effective_date' => 'date',
            'inauguration_date' => 'date',
        ];
    }

    public function assessment(): BelongsTo
    {
        return $this->belongsTo(Assessment::class, 'assessment_id');
    }

    public function currentDivision(): BelongsTo
    {
        return $this->belongsTo(Division::class, 'current_division_id');
    }

    public function proposedDivision(): BelongsTo
    {
        return $this->belongsTo(Division::class, 'proposed_division_id');
    }
}
