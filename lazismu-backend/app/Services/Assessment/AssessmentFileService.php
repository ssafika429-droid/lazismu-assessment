<?php

namespace App\Services\Assessment;

use App\Models\Assessment;
use App\Models\AssessmentFile;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

/**
 * Bagian F: Bukti / Dokumen Pendukung.
 *
 * Aturan:
 * - Unggah: hanya SDA aktif, saat asesmen DRAFT atau PERLU_REVISI.
 * - Hapus: hanya SDA aktif, saat asesmen DRAFT.
 * - Maksimal 10 dokumen per asesmen dan 5 MB per dokumen.
 * - Jenis dokumen dikenali dari isi file dan harus cocok dengan ekstensinya.
 * - File disimpan di disk private `assessment_files` dengan nama acak.
 */
class AssessmentFileService extends AssessmentServiceSupport
{
    public const DISK = 'assessment_files';

    public const MAX_FILES = 10;

    public const MAX_FILE_SIZE_KB = 5120;

    public const MAX_FILE_SIZE_BYTES = self::MAX_FILE_SIZE_KB * 1024;

    public const UPLOAD_STATUSES = ['DRAFT', 'PERLU_REVISI'];

    public const DELETE_STATUSES = ['DRAFT'];

    public function __construct(private AssessmentFileTypeDetector $detector) {}

    public static function canUpload(?string $role, ?string $status): bool
    {
        return $role === 'sda' && in_array($status, self::UPLOAD_STATUSES, true);
    }

    public static function canDelete(?string $role, ?string $status): bool
    {
        return $role === 'sda' && in_array($status, self::DELETE_STATUSES, true);
    }

    public function upload(User $actor, int $assessmentId, UploadedFile $file): AssessmentFile
    {
        $this->authorizeRole($actor, 'sda');

        if (! $file->isValid()) {
            throw ValidationException::withMessages([
                'file' => 'Dokumen gagal diunggah. Pastikan ukurannya tidak lebih dari 5 MB, lalu coba lagi.',
            ]);
        }

        if ((int) $file->getSize() > self::MAX_FILE_SIZE_BYTES) {
            throw ValidationException::withMessages([
                'file' => 'Ukuran dokumen maksimal 5 MB.',
            ]);
        }

        $type = $this->detector->detect((string) $file->getRealPath());
        if ($type === null) {
            throw ValidationException::withMessages([
                'file' => 'Isi dokumen tidak dikenali sebagai PDF, JPG, PNG, DOCX, atau XLSX. Dokumen berisi makro juga tidak diizinkan.',
            ]);
        }

        if (! $this->detector->extensionMatches($type, $file->getClientOriginalExtension())) {
            throw ValidationException::withMessages([
                'file' => 'Ekstensi nama dokumen tidak sesuai dengan isinya (terdeteksi sebagai '
                    .AssessmentFileTypeDetector::TYPES[$type]['label'].').',
            ]);
        }

        $definition = AssessmentFileTypeDetector::TYPES[$type];
        $storedName = Str::uuid()->toString().'.'.$type;
        $originalName = $this->cleanOriginalName($file->getClientOriginalName(), $type);
        $disk = Storage::disk(self::DISK);
        $storedPath = null;

        try {
            return DB::transaction(function () use (
                $actor,
                $assessmentId,
                $file,
                $definition,
                $storedName,
                $originalName,
                $disk,
                &$storedPath,
            ): AssessmentFile {
                // Mengunci baris asesmen agar dua unggahan bersamaan tidak bisa
                // melewati batas 10 dokumen atau lolos saat status sedang berubah.
                $assessment = $this->lockAssessment($assessmentId);
                $this->authorizeRole($actor, 'sda');
                $this->assertStatusAllows($assessment, self::UPLOAD_STATUSES, 'Dokumen hanya dapat diunggah saat asesmen berstatus Draf atau Perlu Revisi.');

                $existing = AssessmentFile::query()->where('assessment_id', $assessment->id)->count();
                if ($existing >= self::MAX_FILES) {
                    throw ValidationException::withMessages([
                        'file' => 'Maksimal '.self::MAX_FILES.' dokumen per asesmen. Hapus dokumen lain terlebih dahulu.',
                    ]);
                }

                $path = $disk->putFileAs((string) $assessment->id, $file, $storedName);
                if (! is_string($path) || $path === '') {
                    throw new RuntimeException('Dokumen tidak berhasil disimpan ke penyimpanan.');
                }
                $storedPath = $path;

                $record = new AssessmentFile;
                $record->forceFill([
                    'assessment_id' => $assessment->id,
                    'original_name' => $originalName,
                    'stored_name' => $storedName,
                    'file_path' => $path,
                    'mime_type' => $definition['mime'],
                    'file_size' => (int) $file->getSize(),
                    'uploaded_by' => $actor->id,
                ])->save();

                $this->writeAudit(
                    $actor,
                    'ASSESSMENT_FILE_UPLOAD',
                    'assessment_files',
                    (int) $record->id,
                    null,
                    $this->auditData($record),
                );

                return $record;
            });
        } catch (Throwable $exception) {
            // File fisik sudah tertulis tetapi transaksi metadata gagal: bersihkan agar
            // tidak ada file yatim di penyimpanan.
            if ($storedPath !== null) {
                $this->deletePhysicalFile($storedPath, $assessmentId, 'upload-rollback');
            }

            throw $exception;
        }
    }

    public function delete(User $actor, int $assessmentId, int $fileId): void
    {
        $deleted = DB::transaction(function () use ($actor, $assessmentId, $fileId): AssessmentFile {
            $assessment = $this->lockAssessment($assessmentId);
            $this->authorizeRole($actor, 'sda');

            $record = AssessmentFile::query()
                ->where('assessment_id', $assessment->id)
                ->lockForUpdate()
                ->findOrFail($fileId);

            $this->assertStatusAllows($assessment, self::DELETE_STATUSES, 'Dokumen hanya dapat dihapus saat asesmen berstatus Draf. Setelah diajukan, dokumen tidak dapat dihapus.');

            $oldData = $this->auditData($record);
            $record->delete();

            $this->writeAudit(
                $actor,
                'ASSESSMENT_FILE_DELETE',
                'assessment_files',
                (int) $record->id,
                $oldData,
                null,
            );

            return $record;
        });

        // Metadata dan audit sudah tersimpan. File fisik dihapus setelah commit; jika gagal,
        // catat sebagai file yatim agar bisa dibersihkan administrator.
        $this->deletePhysicalFile((string) $deleted->file_path, $assessmentId, 'delete');
    }

    /**
     * @param  list<string>  $statuses
     */
    private function assertStatusAllows(Assessment $assessment, array $statuses, string $message): void
    {
        if (! in_array($assessment->status, $statuses, true)) {
            throw ValidationException::withMessages(['assessment' => $message]);
        }
    }

    private function deletePhysicalFile(string $path, int $assessmentId, string $context): void
    {
        try {
            $disk = Storage::disk(self::DISK);
            if ($disk->exists($path)) {
                $disk->delete($path);
            }
        } catch (Throwable $exception) {
            Log::warning('Dokumen asesmen yatim belum terhapus dari penyimpanan.', [
                'assessment_id' => $assessmentId,
                'path' => $path,
                'context' => $context,
                'error' => $exception->getMessage(),
            ]);
        }
    }

    private function cleanOriginalName(string $name, string $type): string
    {
        $name = str_replace(['/', '\\'], '_', $name);
        $name = (string) preg_replace('/[\x00-\x1F\x7F]+/u', '', $name);
        $name = trim($name, " .\t");

        if ($name === '') {
            $name = 'dokumen.'.$type;
        }

        return Str::limit($name, 255, '');
    }

    /**
     * @return array<string, mixed>
     */
    private function auditData(AssessmentFile $record): array
    {
        return [
            'assessment_id' => (int) $record->assessment_id,
            'original_name' => $record->original_name,
            'stored_name' => $record->stored_name,
            'mime_type' => $record->mime_type,
            'file_size' => (int) $record->file_size,
        ];
    }
}
