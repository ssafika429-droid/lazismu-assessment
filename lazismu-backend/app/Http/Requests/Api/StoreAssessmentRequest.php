<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreAssessmentRequest extends FormRequest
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
            'employee_id' => ['required', 'integer', 'min:1', 'exists:employees,id'],
            'assessment_type_id' => ['required', 'integer', 'min:1', 'exists:assessment_types,id'],
            'assessment_period_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('assessment_periods', 'id'),
            ],
            'assessment_code' => ['prohibited'],
            'status' => ['prohibited'],
            'created_by' => ['prohibited'],
            'submitted_at' => ['prohibited'],
            'completed_at' => ['prohibited'],
            'total_score' => ['prohibited'],
            'average_score' => ['prohibited'],
            'score_percentage' => ['prohibited'],
            'final_result' => ['prohibited'],
            'scores' => ['prohibited'],
            'attendance' => ['prohibited'],
            'interview' => ['prohibited'],
            'tests' => ['prohibited'],
        ];
    }
}
