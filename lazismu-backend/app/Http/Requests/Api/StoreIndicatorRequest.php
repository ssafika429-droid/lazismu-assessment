<?php

namespace App\Http\Requests\Api;

use App\Models\AssessmentType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreIndicatorRequest extends FormRequest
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
            'indicator_code' => ['required', 'string', 'max:30', Rule::unique('indicators', 'indicator_code')],
            'assessment_type' => [
                'required',
                'string',
                Rule::in(AssessmentType::CODES),
                Rule::exists('assessment_types', 'code')->where('is_active', true),
            ],
            'name' => ['required', 'string', 'max:200'],
            'description' => ['sometimes', 'nullable', 'string'],
            'weight' => ['required', 'numeric', 'between:0,100', 'decimal:0,2'],
            'scale_min' => ['sometimes', 'required', 'numeric', 'decimal:0,2', 'gte:0'],
            'scale_max' => ['sometimes', 'required', 'numeric', 'decimal:0,2', 'gt:0'],
            'display_order' => ['sometimes', 'required', 'integer', 'min:1'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $minimum = $this->input('scale_min', 1);
                $maximum = $this->input('scale_max', 10);

                if (is_numeric($minimum) && is_numeric($maximum) && (float) $minimum >= (float) $maximum) {
                    $validator->errors()->add('scale_max', 'Batas maksimum skala harus lebih besar dari batas minimum.');
                }
            },
        ];
    }
}
