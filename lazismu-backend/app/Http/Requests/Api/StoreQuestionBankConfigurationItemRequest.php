<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;

class StoreQuestionBankConfigurationItemRequest extends FormRequest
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
            'question_version_id' => ['required', 'integer', 'min:1', 'exists:question_versions,id'],
            'indicator_id' => ['present', 'nullable', 'integer', 'min:1', 'exists:indicators,id'],
            'is_required' => ['required', 'boolean'],
            'display_order' => ['required', 'integer', 'min:1'],
        ];
    }
}
