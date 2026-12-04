<?php

namespace App\Http\Resources\Api;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class IndicatorResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'indicator_code' => $this->indicator_code,
            'assessment_type' => $this->whenLoaded('assessmentType', fn (): ?array => $this->assessmentType === null ? null : [
                'code' => $this->assessmentType->code,
                'name' => $this->assessmentType->name,
            ]),
            'name' => $this->name,
            'description' => $this->description,
            'weight' => $this->weight,
            'scale_min' => $this->scale_min,
            'scale_max' => $this->scale_max,
            'display_order' => $this->display_order,
            'is_active' => $this->is_active,
        ];
    }
}
