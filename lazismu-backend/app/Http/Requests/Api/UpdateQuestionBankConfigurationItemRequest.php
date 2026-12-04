<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateQuestionBankConfigurationItemRequest extends FormRequest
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
            'question_id' => ['prohibited'],
            'configuration_id' => ['prohibited'],
            'display_order' => ['prohibited'],
            'question_version_id' => [
                'sometimes',
                'required',
                'integer',
                'min:1',
                'exists:question_versions,id',
            ],
            'indicator_id' => ['sometimes', 'present', 'nullable', 'integer', 'min:1', 'exists:indicators,id'],
            'is_required' => ['sometimes', 'boolean'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if (! $this->hasAny(['question_version_id', 'indicator_id', 'is_required'])) {
                    $validator->errors()->add('item', 'Minimal satu atribut item harus dikirim.');
                }
            },
        ];
    }
}
