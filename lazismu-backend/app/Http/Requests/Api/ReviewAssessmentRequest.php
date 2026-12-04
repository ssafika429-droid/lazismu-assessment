<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ReviewAssessmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return in_array($this->user()?->role()->value('name'), ['kadiv', 'manager'], true)
            && (bool) $this->user()?->is_active;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $allowedActions = $this->user()?->role()->value('name') === 'kadiv'
            ? ['APPROVE', 'REVISION']
            : ['APPROVE', 'REVISION', 'REJECT'];
        $commentRules = ['sometimes', 'nullable', 'string'];

        if ($this->input('action') === 'REVISION') {
            $commentRules = [
                'required',
                'string',
                'not_regex:/(*UCP)\A[\p{Z}\s\x00]*\z/u',
            ];
        }

        return [
            'action' => ['required', 'string', Rule::in($allowedActions)],
            'comments' => $commentRules,
            'notes' => ['sometimes', 'nullable', 'string'],
            'status' => ['prohibited'],
            'assessment_id' => ['prohibited'],
            'reviewer_id' => ['prohibited'],
            'reviewer_role' => ['prohibited'],
            'reviewed_at' => ['prohibited'],
        ];
    }
}
