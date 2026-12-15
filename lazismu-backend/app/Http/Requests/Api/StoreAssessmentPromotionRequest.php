<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;

class StoreAssessmentPromotionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'proposed_position' => ['required', 'string', 'max:150', 'not_regex:/(*UCP)\A[\p{Z}\s\x00]*\z/u'],
            'proposed_division_id' => ['sometimes', 'nullable', 'integer', 'min:1', 'exists:divisions,id'],
            'current_position' => ['sometimes', 'nullable', 'string', 'max:150'],
            'recommendation' => ['sometimes', 'nullable', 'string', 'max:16000'],
            'assessment_id' => ['prohibited'],
            'sk_number' => ['prohibited'],
            'sk_date' => ['prohibited'],
            'effective_date' => ['prohibited'],
            'inauguration_date' => ['prohibited'],
        ];
    }
}
