<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreAssessmentTestRequest extends FormRequest
{
    public const FIELDS = [
        'disc_result',
        'kreaplin_result',
        'aik_result',
        'cognitive_result',
    ];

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
        $presence = $this->isMethod('PUT') ? 'present' : 'sometimes';
        $rules = array_fill_keys(self::FIELDS, [$presence, 'nullable', 'string']);

        return [
            ...$rules,
            'id' => ['prohibited'],
            'assessment_id' => ['prohibited'],
            'created_at' => ['prohibited'],
            'updated_at' => ['prohibited'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($this->isMethod('PATCH') && ! $this->hasAny(self::FIELDS)) {
                    $validator->errors()->add(
                        'tests',
                        'Minimal satu hasil tes harus diberikan.',
                    );
                }
            },
        ];
    }
}
