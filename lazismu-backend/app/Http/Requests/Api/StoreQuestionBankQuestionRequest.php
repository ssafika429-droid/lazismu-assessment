<?php

namespace App\Http\Requests\Api;

use App\Models\QuestionVersion;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreQuestionBankQuestionRequest extends FormRequest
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
            'prompt' => ['required', 'string'],
            'response_type' => [
                'required',
                'string',
                Rule::in([
                    QuestionVersion::RESPONSE_TYPE_SCORE,
                    QuestionVersion::RESPONSE_TYPE_TEXT,
                ]),
            ],
            'scale_min' => [
                'required_if:response_type,SCORE',
                'prohibited_unless:response_type,SCORE',
                'nullable',
                'numeric',
                'decimal:0,2',
                'between:0,999.99',
            ],
            'scale_max' => [
                'required_if:response_type,SCORE',
                'prohibited_unless:response_type,SCORE',
                'nullable',
                'numeric',
                'decimal:0,2',
                'between:-999.99,999.99',
                'gt:0',
                'gt:scale_min',
            ],
            'id' => ['prohibited'],
            'question_id' => ['prohibited'],
            'version_number' => ['prohibited'],
            'created_by' => ['prohibited'],
            'actor' => ['prohibited'],
            'actor_id' => ['prohibited'],
            'user_id' => ['prohibited'],
            'archived_at' => ['prohibited'],
            'created_at' => ['prohibited'],
            'updated_at' => ['prohibited'],
        ];
    }
}
