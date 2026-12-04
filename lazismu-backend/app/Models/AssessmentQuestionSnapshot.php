<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable([
    'assessment_id',
    'configuration_id',
    'configuration_item_id',
    'question_version_id',
    'prompt_snapshot',
    'response_type_snapshot',
    'is_required_snapshot',
    'display_order_snapshot',
    'question_scale_min_snapshot',
    'question_scale_max_snapshot',
    'indicator_id',
    'indicator_code_snapshot',
    'indicator_name_snapshot',
    'indicator_scale_min_snapshot',
    'indicator_scale_max_snapshot',
    'indicator_weight_snapshot',
])]
class AssessmentQuestionSnapshot extends Model
{
    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'assessment_id' => 'integer',
            'configuration_id' => 'integer',
            'configuration_item_id' => 'integer',
            'question_version_id' => 'integer',
            'response_type_snapshot' => 'string',
            'is_required_snapshot' => 'boolean',
            'display_order_snapshot' => 'integer',
            'question_scale_min_snapshot' => 'decimal:2',
            'question_scale_max_snapshot' => 'decimal:2',
            'indicator_id' => 'integer',
            'indicator_scale_min_snapshot' => 'decimal:2',
            'indicator_scale_max_snapshot' => 'decimal:2',
            'indicator_weight_snapshot' => 'decimal:2',
        ];
    }

    public function assessment(): BelongsTo
    {
        return $this->belongsTo(Assessment::class, 'assessment_id');
    }

    public function answer(): HasOne
    {
        return $this->hasOne(AssessmentAnswer::class, 'snapshot_id');
    }

    public function configuration(): BelongsTo
    {
        return $this->belongsTo(QuestionBankConfiguration::class, 'configuration_id');
    }

    public function configurationItem(): BelongsTo
    {
        return $this->belongsTo(QuestionBankConfigurationItem::class, 'configuration_item_id');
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
