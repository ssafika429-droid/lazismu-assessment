<?php

namespace App\Http\Requests\Api;

use App\Models\QuestionVersion;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class IndexQuestionBankQuestionRequest extends FormRequest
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
            'search' => ['sometimes', 'string'],
            'response_type' => [
                'sometimes',
                'string',
                Rule::in([
                    QuestionVersion::RESPONSE_TYPE_SCORE,
                    QuestionVersion::RESPONSE_TYPE_TEXT,
                ]),
            ],
            'archived' => ['sometimes', 'string', Rule::in(['exclude', 'include'])],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }
}
