<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreAssessmentConclusionRequest;
use App\Models\Assessment;
use App\Services\Assessment\AssessmentService;
use Illuminate\Http\JsonResponse;

class AssessmentConclusionController extends Controller
{
    /**
     * Bagian G: menyimpan Catatan Kesimpulan & Rekomendasi SDA.
     * Hanya SDA (middleware role:sda) dan hanya saat asesmen DRAFT atau PERLU_REVISI (service).
     */
    public function update(
        StoreAssessmentConclusionRequest $request,
        Assessment $assessment,
        AssessmentService $assessmentService,
    ): JsonResponse {
        $saved = $assessmentService->saveConclusion(
            $request->user(),
            $assessment->id,
            $request->validated('sda_conclusion'),
        );

        return response()->json([
            'message' => 'Catatan kesimpulan SDA berhasil disimpan.',
            'data' => [
                'id' => $saved->id,
                'sda_conclusion' => $saved->sda_conclusion,
                'updated_at' => $saved->updated_at?->toISOString(),
            ],
        ]);
    }
}
