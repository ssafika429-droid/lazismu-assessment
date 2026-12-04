<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;

class StoreQuestionBankConfigurationRequest extends FormRequest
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
            'assessment_type_id' => ['required', 'integer', 'min:1', 'exists:assessment_types,id'],
            'copy_from_configuration_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
            ],
            'version_number' => ['prohibited'],
            'status' => ['prohibited'],
        ];
    }
}
