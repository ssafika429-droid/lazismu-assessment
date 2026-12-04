<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;

class StoreAssessmentReviewDetailsRequest extends FormRequest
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
        $commentRules = $this->route()?->getActionMethod() === 'requestRevision'
            ? ['required', 'string', 'not_regex:/(*UCP)\A[\p{Z}\s\x00]*\z/u']
            : ['sometimes', 'nullable', 'string'];

        return [
            'comments' => $commentRules,
            'notes' => ['sometimes', 'nullable', 'string'],
            'action' => ['prohibited'],
            'status' => ['prohibited'],
            'assessment_id' => ['prohibited'],
            'reviewer_id' => ['prohibited'],
            'reviewer_role' => ['prohibited'],
            'reviewed_at' => ['prohibited'],
        ];
    }
}
