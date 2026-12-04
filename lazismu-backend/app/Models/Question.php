<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['created_by', 'archived_at'])]
class Question extends Model
{
    protected function casts(): array
    {
        return [
            'created_by' => 'integer',
            'archived_at' => 'datetime',
        ];
    }

    public function versions(): HasMany
    {
        return $this->hasMany(QuestionVersion::class, 'question_id');
    }

    public function latestVersion(): HasOne
    {
        return $this->hasOne(QuestionVersion::class, 'question_id')
            ->ofMany('version_number', 'max');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function configurationItems(): HasMany
    {
        return $this->hasMany(QuestionBankConfigurationItem::class, 'question_id');
    }
}
