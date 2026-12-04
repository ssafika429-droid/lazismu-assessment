<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['assessment_type_id', 'version_number', 'status', 'published_at', 'created_by'])]
class QuestionBankConfiguration extends Model
{
    public const STATUS_DRAFT = 'DRAFT';

    public const STATUS_PUBLISHED = 'PUBLISHED';

    public const STATUS_SUPERSEDED = 'SUPERSEDED';

    protected function casts(): array
    {
        return [
            'assessment_type_id' => 'integer',
            'version_number' => 'integer',
            'published_at' => 'datetime',
            'created_by' => 'integer',
            'published_for_type_id' => 'integer',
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

    public function items(): HasMany
    {
        return $this->hasMany(QuestionBankConfigurationItem::class, 'configuration_id');
    }
}
