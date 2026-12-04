<?php

namespace App\Http\Requests\Api;

use App\Models\Assessment;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreAssessmentQuestionAnswersRequest extends FormRequest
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
        $assessment = $this->route('assessment');
        $revisionReason = $assessment instanceof Assessment && $assessment->status === 'PERLU_REVISI'
            ? ['required', 'string', 'not_regex:/(*UCP)\A[\p{Z}\s\x00]*\z/u']
            : ['sometimes', 'nullable', 'string'];

        return [
            'answers' => ['required', 'array', 'min:1'],
            'answers.*' => ['required', 'array:snapshot_id,score,text'],
            'answers.*.snapshot_id' => ['required', 'integer', 'min:1', 'distinct'],
            'answers.*.score' => ['sometimes', 'nullable', 'numeric', 'gte:0'],
            'answers.*.text' => ['sometimes', 'nullable', 'string', 'max:65535'],
            'revision_reason' => $revisionReason,
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                foreach (array_diff(array_keys($this->all()), ['answers', 'revision_reason']) as $field) {
                    $validator->errors()->add($field, 'Field tambahan tidak diperbolehkan.');
                }

                $answers = $this->input('answers');

                if (! is_array($answers)) {
                    return;
                }

                foreach ($answers as $index => $answer) {
                    if (
                        is_array($answer)
                        && is_string($answer['text'] ?? null)
                        && strlen($answer['text']) > 65535
                    ) {
                        $validator->errors()->add(
                            "answers.{$index}.text",
                            'Teks jawaban melebihi kapasitas penyimpanan.',
                        );
                    }
                }
            },
        ];
    }
}
