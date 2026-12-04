<?php

namespace App\Http\Resources\Api;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AssessmentScoreResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'indicator' => $this->indicator === null ? null : [
                'id' => $this->indicator->id,
                'code' => $this->indicator->indicator_code,
                'name' => $this->indicator->name,
            ],
            'score' => $this->score,
            'scale_max' => $this->scale_max_snapshot,
            'weight' => $this->weight_snapshot,
            'weighted_score' => $this->weighted_score,
            'notes' => $this->notes,
            'scored_at' => $this->scored_at?->toISOString(),
        ];
    }
}
