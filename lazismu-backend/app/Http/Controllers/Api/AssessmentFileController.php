<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreAssessmentFileRequest;
use App\Http\Resources\Api\AssessmentFileResource;
use App\Models\Assessment;
use App\Models\AssessmentFile;
use App\Models\User;
use App\Services\Assessment\AssessmentFileService;
use App\Services\Assessment\AssessmentFileTypeDetector;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Bagian F: Bukti / Dokumen Pendukung.
 *
 * Lihat dan unduh mengikuti hak akses asesmen: SDA dan Manager semua asesmen, Kadiv
 * hanya divisinya (di luar divisi: 404). Unggah dan hapus hanya SDA (route role:sda),
 * dengan aturan status di AssessmentFileService.
 */
class AssessmentFileController extends Controller
{
    public function index(Request $request, Assessment $assessment): JsonResponse
    {
        $user = $request->user();
        $assessment = $this->visibleAssessments($user)->findOrFail($assessment->id);
        $files = AssessmentFile::query()
            ->where('assessment_id', $assessment->id)
            ->with('uploader:id,name')
            ->orderBy('uploaded_at')
            ->orderBy('id')
            ->get();
        $role = $user->role()->value('name');

        return response()->json([
            'message' => 'Dokumen pendukung asesmen berhasil diambil.',
            'data' => AssessmentFileResource::collection($files),
            'meta' => [
                'assessment_status' => $assessment->status,
                'count' => $files->count(),
                'permissions' => [
                    'can_upload' => AssessmentFileService::canUpload($role, $assessment->status),
                    'can_delete' => AssessmentFileService::canDelete($role, $assessment->status),
                ],
                'limits' => [
                    'max_files' => AssessmentFileService::MAX_FILES,
                    'max_file_size_bytes' => AssessmentFileService::MAX_FILE_SIZE_BYTES,
                    'allowed_extensions' => AssessmentFileTypeDetector::allowedExtensions(),
                ],
            ],
        ]);
    }

    public function store(
        StoreAssessmentFileRequest $request,
        Assessment $assessment,
        AssessmentFileService $fileService,
    ): JsonResponse {
        $record = $fileService->upload($request->user(), $assessment->id, $request->file('file'));
        $record->load('uploader:id,name');

        return response()->json([
            'message' => 'Dokumen berhasil diunggah.',
            'data' => AssessmentFileResource::make($record),
        ], Response::HTTP_CREATED);
    }

    public function download(Request $request, Assessment $assessment, string $file): StreamedResponse|JsonResponse
    {
        $assessment = $this->visibleAssessments($request->user())->findOrFail($assessment->id);
        $record = AssessmentFile::query()
            ->where('assessment_id', $assessment->id)
            ->findOrFail((int) $file);

        $disk = Storage::disk(AssessmentFileService::DISK);
        if (! $disk->exists((string) $record->file_path)) {
            return response()->json([
                'message' => 'Berkas dokumen tidak ditemukan di penyimpanan server.',
            ], Response::HTTP_NOT_FOUND);
        }

        return $disk->download((string) $record->file_path, (string) $record->original_name, [
            'Content-Type' => $record->mime_type ?: 'application/octet-stream',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function destroy(
        Request $request,
        Assessment $assessment,
        string $file,
        AssessmentFileService $fileService,
    ): JsonResponse {
        $fileService->delete($request->user(), $assessment->id, (int) $file);

        return response()->json([
            'message' => 'Dokumen berhasil dihapus.',
        ]);
    }

    private function visibleAssessments(User $user): Builder
    {
        $role = $user->role()->value('name');
        $this->ensureKadivHasAssignedDivision($user, $role);

        return Assessment::query()->when(
            $role === 'kadiv',
            fn (Builder $query) => $query->whereHas(
                'employee',
                fn (Builder $employeeQuery) => $employeeQuery->where('division_id', $user->division_id),
            ),
        );
    }
}
