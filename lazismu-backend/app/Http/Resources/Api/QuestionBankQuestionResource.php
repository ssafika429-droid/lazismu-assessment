<?php

namespace App\Http\Resources\Api;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QuestionBankQuestionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'archived_at' => $this->archived_at,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
            'latest_version' => $this->whenLoaded(
                'latestVersion',
                fn () => $this->latestVersion === null
                    ? null
                    : QuestionVersionResource::make($this->latestVersion),
            ),
        ];
    }
}
