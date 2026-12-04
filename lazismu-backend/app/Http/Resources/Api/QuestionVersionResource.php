<?php

namespace App\Http\Resources\Api;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QuestionVersionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'version_number' => $this->version_number,
            'prompt' => $this->prompt,
            'response_type' => $this->response_type,
            'scale_min' => $this->scale_min,
            'scale_max' => $this->scale_max,
            'created_at' => $this->created_at,
        ];
    }
}
