<?php

namespace App\Http\Requests\Api;

use App\Models\AssessmentType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class IndexAssessmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'employee_id' => ['sometimes', 'integer', 'min:1', 'exists:employees,id'],
            'assessment_type_id' => ['sometimes', 'integer', 'min:1', 'exists:assessment_types,id'],
            'assessment_type' => ['sometimes', 'string', Rule::in(AssessmentType::CODES)],
            'assessment_period_id' => ['sometimes', 'nullable', 'integer', 'exists:assessment_periods,id'],
            'status' => [
                'sometimes',
                'string',
                Rule::in([
                    'DRAFT',
                    'DIAJUKAN',
                    'REVIEW_KADIV',
                    'REVIEW_MANAGER',
                    'PERLU_REVISI',
                    'DISETUJUI',
                    'DITOLAK',
                    'SELESAI',
                ]),
            ],
            'search' => ['sometimes', 'string', 'max:100'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }
}
