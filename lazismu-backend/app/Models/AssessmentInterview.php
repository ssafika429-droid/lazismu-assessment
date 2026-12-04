<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['assessment_id', 'commitment', 'self_description', 'achievements', 'problem_solving', 'family_relations', 'teamwork', 'positive_traits', 'negative_traits', 'work_initiative', 'aik_knowledge', 'zakat_institutions', 'philanthropy_knowledge', 'lazismu_knowledge'])]
class AssessmentInterview extends Model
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
