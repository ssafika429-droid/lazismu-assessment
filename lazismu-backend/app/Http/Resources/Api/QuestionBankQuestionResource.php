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
            'is_deletable' => $this->deleteBlockReason() === null,
            'delete_block_reason' => $this->deleteBlockReason(),
            // Pemakaian di formulir per jenis asesmen. Versi yang sudah digantikan (SUPERSEDED)
            // tidak dihitung karena tidak lagi dipakai untuk asesmen baru.
            'usage' => $this->whenLoaded('configurationItems', fn (): array => $this->configurationItems
                ->map(fn ($item) => $item->configuration)
                ->filter(fn ($configuration) => $configuration !== null
                    && in_array($configuration->status, ['DRAFT', 'PUBLISHED'], true))
                ->unique('id')
                ->sortBy([['assessment_type_id', 'asc'], ['version_number', 'asc']])
                ->map(fn ($configuration): array => [
                    'configuration_id' => $configuration->id,
                    'status' => $configuration->status,
                    'version_number' => $configuration->version_number,
                    'assessment_type' => $configuration->assessmentType === null ? null : [
                        'id' => $configuration->assessmentType->id,
                        'code' => $configuration->assessmentType->code,
                        'name' => $configuration->assessmentType->name,
                    ],
                ])
                ->values()
                ->all()),
        ];
    }
}
