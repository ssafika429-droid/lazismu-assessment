<?php

namespace App\Http\Requests\Api;

use App\Models\Assessment;
use App\Models\AssessmentAttendance;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreAssessmentAttendanceRequest extends FormRequest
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
        $isPatch = $this->isMethod('PATCH');
        $assessment = $this->route('assessment');
        $hasExistingAttendance = $assessment instanceof Assessment
            && AssessmentAttendance::query()->where('assessment_id', $assessment->id)->exists();
        $presence = $isPatch && $hasExistingAttendance ? 'sometimes' : 'required';

        return [
            'work_days' => [$presence, 'integer', 'min:1', 'max:2147483647'],
            'present_days' => [$presence, 'integer', 'min:0', 'max:2147483647'],
            'permit_days' => [$presence, 'integer', 'min:0', 'max:2147483647'],
            'sick_days' => [$presence, 'integer', 'min:0', 'max:2147483647'],
            'business_trip_days' => [$presence, 'integer', 'min:0', 'max:2147483647'],
            'period_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'leave_days' => ['sometimes', 'integer', 'min:0', 'max:2147483647'],
            'alpha' => ['sometimes', 'integer', 'min:0', 'max:2147483647'],
            'late' => ['sometimes', 'integer', 'min:0', 'max:2147483647'],
            'notes' => ['sometimes', 'nullable', 'string'],
            'attendance_percentage' => ['prohibited'],
            'assessment_id' => ['prohibited'],
            'present' => ['prohibited'],
            'permit' => ['prohibited'],
            'sick' => ['prohibited'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if (
                    $this->isMethod('PATCH')
                    && ! $this->hasAny([
                        'work_days',
                        'present_days',
                        'permit_days',
                        'sick_days',
                        'business_trip_days',
                        'period_name',
                        'leave_days',
                        'alpha',
                        'late',
                        'notes',
                    ])
                ) {
                    $validator->errors()->add(
                        'attendance',
                        'Minimal satu field attendance harus diberikan.',
                    );
                }
            },
        ];
    }
}
