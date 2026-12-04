<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;

class StoreAssessmentScoreRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role()->value('name') === 'sda'
            && (bool) $this->user()?->is_active;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'indicator_id' => ['required', 'integer', 'min:1', 'exists:indicators,id'],
            'score' => ['required', 'numeric', 'gte:0'],
            'notes' => ['sometimes', 'nullable', 'string'],
            'assessment_id' => ['prohibited'],
            'weighted_score' => ['prohibited'],
            'weight_snapshot' => ['prohibited'],
            'scale_min_snapshot' => ['prohibited'],
            'scale_max_snapshot' => ['prohibited'],
            'scored_by' => ['prohibited'],
            'scored_at' => ['prohibited'],
        ];
    }
}
