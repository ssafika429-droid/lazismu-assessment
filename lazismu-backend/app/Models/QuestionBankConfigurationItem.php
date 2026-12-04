<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['configuration_id', 'question_id', 'question_version_id', 'indicator_id', 'is_required', 'display_order'])]
class QuestionBankConfigurationItem extends Model
{
    protected function casts(): array
    {
        return [
            'configuration_id' => 'integer',
            'question_id' => 'integer',
            'question_version_id' => 'integer',
            'indicator_id' => 'integer',
            'is_required' => 'boolean',
            'display_order' => 'integer',
        ];
    }

    public function configuration(): BelongsTo
    {
        return $this->belongsTo(QuestionBankConfiguration::class, 'configuration_id');
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class, 'question_id');
    }

    public function questionVersion(): BelongsTo
    {
        return $this->belongsTo(QuestionVersion::class, 'question_version_id');
    }

    public function indicator(): BelongsTo
    {
        return $this->belongsTo(Indicator::class, 'indicator_id');
    }
}
