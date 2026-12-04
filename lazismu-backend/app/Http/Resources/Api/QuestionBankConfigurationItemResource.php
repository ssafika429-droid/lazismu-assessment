<?php

namespace App\Http\Resources\Api;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QuestionBankConfigurationItemResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'question_id' => $this->question_id,
            'question_version_id' => $this->question_version_id,
            'question' => $this->whenLoaded('question', fn (): ?array => $this->question === null ? null : [
                'id' => $this->question->id,
                'archived_at' => $this->question->archived_at,
            ]),
            'question_version' => $this->whenLoaded(
                'questionVersion',
                fn () => $this->questionVersion === null
                    ? null
                    : QuestionVersionResource::make($this->questionVersion),
            ),
            'indicator_id' => $this->indicator_id,
            'indicator' => $this->whenLoaded('indicator', fn (): ?array => $this->indicator === null ? null : [
                'id' => $this->indicator->id,
                'indicator_code' => $this->indicator->indicator_code,
                'name' => $this->indicator->name,
                'weight' => $this->indicator->weight,
                'scale_min' => $this->indicator->scale_min,
                'scale_max' => $this->indicator->scale_max,
                'is_active' => $this->indicator->is_active,
            ]),
            'is_required' => $this->is_required,
            'display_order' => $this->display_order,
        ];
    }
}
