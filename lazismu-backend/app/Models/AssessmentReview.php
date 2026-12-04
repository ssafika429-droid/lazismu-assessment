<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['assessment_id', 'action', 'comments', 'notes'])]
class AssessmentReview extends Model
{
    public const CREATED_AT = 'reviewed_at';

    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'assessment_id' => 'integer',
            'reviewer_id' => 'integer',
            'reviewer_role' => 'string',
            'action' => 'string',
            'reviewed_at' => 'datetime',
        ];
    }

    public function assessment(): BelongsTo
    {
        return $this->belongsTo(Assessment::class, 'assessment_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewer_id');
    }
}
