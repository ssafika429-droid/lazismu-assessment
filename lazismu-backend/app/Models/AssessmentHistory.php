<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AssessmentHistory extends Model
{
    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'assessment_id' => 'integer',
            'performed_by' => 'integer',
            'old_status' => 'string',
            'new_status' => 'string',
        ];
    }

    public function assessment(): BelongsTo
    {
        return $this->belongsTo(Assessment::class, 'assessment_id');
    }

    public function performer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'performed_by');
    }
}
