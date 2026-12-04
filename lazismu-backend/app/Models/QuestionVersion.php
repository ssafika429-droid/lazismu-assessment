<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use LogicException;

#[Fillable(['question_id', 'version_number', 'prompt', 'response_type', 'scale_min', 'scale_max', 'created_by'])]
class QuestionVersion extends Model
{
    public const UPDATED_AT = null;

    public const RESPONSE_TYPE_SCORE = 'SCORE';

    public const RESPONSE_TYPE_TEXT = 'TEXT';

    public function save(array $options = [])
    {
        if ($this->exists && $this->isDirty()) {
            $this->throwImmutableException('be updated');
        }

        return parent::save($options);
    }

    public function update(array $attributes = [], array $options = [])
    {
        if ($this->exists) {
            $this->throwImmutableException('be updated');
        }

        return parent::update($attributes, $options);
    }

    public function delete()
    {
        $this->throwImmutableException('be deleted');
    }

    public function forceDelete()
    {
        $this->throwImmutableException('be deleted');
    }

    protected function casts(): array
    {
        return [
            'question_id' => 'integer',
            'version_number' => 'integer',
            'scale_min' => 'decimal:2',
            'scale_max' => 'decimal:2',
            'created_by' => 'integer',
        ];
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class, 'question_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function configurationItems(): HasMany
    {
        return $this->hasMany(QuestionBankConfigurationItem::class, 'question_version_id');
    }

    private function throwImmutableException(string $operation): never
    {
        throw new LogicException("Question versions are immutable and cannot {$operation}; create a new version instead.");
    }
}
