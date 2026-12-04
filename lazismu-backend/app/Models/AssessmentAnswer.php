<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['snapshot_id', 'response_type', 'score_value', 'text_value'])]
class AssessmentAnswer extends Model
{
    protected function casts(): array
    {
        return [
            'snapshot_id' => 'integer',
            'response_type' => 'string',
            'score_value' => 'decimal:2',
        ];
    }

    public function snapshot(): BelongsTo
    {
        return $this->belongsTo(AssessmentQuestionSnapshot::class, 'snapshot_id');
    }
}
