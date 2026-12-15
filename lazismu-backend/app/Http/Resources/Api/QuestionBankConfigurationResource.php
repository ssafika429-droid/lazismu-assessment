<?php

namespace App\Http\Resources\Api;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QuestionBankConfigurationResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'assessment_type_id' => $this->assessment_type_id,
            'assessment_type' => $this->whenLoaded(
                'assessmentType',
                fn (): ?array => $this->assessmentType === null ? null : [
                    'id' => $this->assessmentType->id,
                    'code' => $this->assessmentType->code,
                    'name' => $this->assessmentType->name,
                ],
            ),
            'version_number' => $this->version_number,
            'status' => $this->status,
            'published_at' => $this->published_at,
            'items_count' => $this->whenCounted('items'),
            'score_items_count' => $this->whenCounted('score_items'),
            'text_items_count' => $this->whenCounted('text_items'),
            'indicators_count' => $this->whenCounted('indicators'),
            'items' => $this->whenLoaded(
                'items',
                fn () => QuestionBankConfigurationItemResource::collection($this->items),
            ),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
