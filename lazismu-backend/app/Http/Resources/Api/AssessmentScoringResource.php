<?php

namespace App\Http\Resources\Api;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AssessmentScoringResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'assessment' => [
                'id' => $this->resource['assessment']->id,
                'assessment_code' => $this->resource['assessment']->assessment_code,
                'status' => $this->resource['assessment']->status,
                'summary' => [
                    'total_score' => $this->resource['assessment']->total_score,
                    'average_score' => $this->resource['assessment']->average_score,
                    'score_percentage' => $this->resource['assessment']->score_percentage,
                ],
            ],
            'indicators' => $this->resource['indicators'],
        ];
    }
}
