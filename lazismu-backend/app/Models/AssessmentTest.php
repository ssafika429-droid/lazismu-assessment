<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['assessment_id', 'disc_result', 'kreaplin_result', 'aik_result', 'cognitive_result'])]
class AssessmentTest extends Model
{
    protected function casts(): array
    {
        return [
            'assessment_id' => 'integer',
        ];
    }

    public function assessment(): BelongsTo
    {
        return $this->belongsTo(Assessment::class, 'assessment_id');
    }
}
