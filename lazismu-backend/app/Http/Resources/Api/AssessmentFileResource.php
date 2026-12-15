<?php

namespace App\Http\Resources\Api;

use App\Models\AssessmentFile;
use App\Services\Assessment\AssessmentFileTypeDetector;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Metadata dokumen pendukung. Lokasi penyimpanan (file_path, stored_name) sengaja
 * tidak pernah dikirim ke klien.
 *
 * @mixin AssessmentFile
 */
class AssessmentFileResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'assessment_id' => $this->assessment_id,
            'original_name' => $this->original_name,
            'format' => AssessmentFileTypeDetector::labelForMime($this->mime_type),
            'mime_type' => $this->mime_type,
            'file_size' => $this->file_size,
            'uploaded_at' => $this->uploaded_at?->toISOString(),
            'uploaded_by' => $this->whenLoaded('uploader', fn () => $this->uploader === null ? null : [
                'id' => $this->uploader->id,
                'name' => $this->uploader->name,
            ]),
        ];
    }
}
