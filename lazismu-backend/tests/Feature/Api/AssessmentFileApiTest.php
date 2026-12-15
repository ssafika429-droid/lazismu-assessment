<?php

namespace Tests\Feature\Api;

use App\Models\Assessment;
use App\Models\AssessmentFile;
use App\Models\Employee;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;
use ZipArchive;

/**
 * Tahap 3 — Bagian F: Bukti / Dokumen Pendukung.
 * SQLite in-memory + Storage::fake; tidak menyentuh database atau penyimpanan nyata.
 */
class AssessmentFileApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    private const DISK = 'assessment_files';

    private const FIVE_MB = 5 * 1024 * 1024;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
        Storage::fake(self::DISK);
    }

    protected function tearDown(): void
    {
        AssessmentFile::flushEventListeners();
        parent::tearDown();
    }

    public function test_unauthenticated_requests_receive_401(): void
    {
        $this->getJson('/api/assessments/1/files')->assertUnauthorized();
        $this->postJson('/api/assessments/1/files')->assertUnauthorized();
        $this->getJson('/api/assessments/1/files/1/download')->assertUnauthorized();
        $this->deleteJson('/api/assessments/1/files/1')->assertUnauthorized();
    }

    /**
     * @return array<string, array{string, callable(): string, string}>
     */
    public static function allowedFiles(): array
    {
        return [
            'pdf' => ['laporan kinerja.pdf', fn (): string => self::pdf(), 'application/pdf'],
            'jpg' => ['foto-kegiatan.jpg', fn (): string => self::jpeg(), 'image/jpeg'],
            'jpeg' => ['FOTO.JPEG', fn (): string => self::jpeg(), 'image/jpeg'],
            'png' => ['sertifikat.png', fn (): string => self::png(), 'image/png'],
            'docx' => ['surat rekomendasi.docx', fn (): string => self::docx(), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
            'xlsx' => ['rekap absensi.xlsx', fn (): string => self::xlsx(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
        ];
    }

    #[DataProvider('allowedFiles')]
    public function test_sda_uploads_each_allowed_format_with_a_random_private_name(string $name, callable $content, string $mime): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $bytes = $content();

        $response = $this->actingAs($sda, 'sanctum')
            ->post('/api/assessments/'.$assessment->id.'/files', ['file' => $this->upload($name, $bytes)], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('message', 'Dokumen berhasil diunggah.')
            ->assertJsonPath('data.original_name', $name)
            ->assertJsonPath('data.mime_type', $mime)
            ->assertJsonPath('data.file_size', strlen($bytes))
            ->assertJsonPath('data.uploaded_by.id', $sda->id);

        // Lokasi penyimpanan tidak pernah dikirim ke klien.
        $this->assertArrayNotHasKey('file_path', $response->json('data'));
        $this->assertArrayNotHasKey('stored_name', $response->json('data'));
        $this->assertStringNotContainsString('assessment-files', $response->getContent());

        $record = AssessmentFile::query()->sole();
        $this->assertMatchesRegularExpression('/^[0-9a-f-]{36}\.(pdf|jpg|png|docx|xlsx)$/', $record->stored_name);
        $this->assertStringNotContainsString(pathinfo($name, PATHINFO_FILENAME), $record->stored_name);
        $this->assertSame($assessment->id.'/'.$record->stored_name, $record->file_path);
        Storage::disk(self::DISK)->assertExists($record->file_path);
        $this->assertSame($bytes, Storage::disk(self::DISK)->get($record->file_path));
    }

    public function test_exactly_5_mb_is_accepted_and_one_byte_more_is_rejected(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->uploadAs($sda, $assessment, 'tepat-5mb.pdf', self::pdf(self::FIVE_MB))->assertCreated();

        $this->uploadAs($sda, $assessment, 'lebih-5mb.pdf', self::pdf(self::FIVE_MB + 1))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['file' => 'Ukuran dokumen maksimal 5 MB.']);

        $this->assertSame(1, AssessmentFile::query()->count());
        $this->assertCount(1, Storage::disk(self::DISK)->allFiles());
    }

    public function test_the_eleventh_file_is_rejected(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        for ($index = 1; $index <= 10; $index++) {
            $this->uploadAs($sda, $assessment, "dokumen-{$index}.pdf", self::pdf())->assertCreated();
        }

        $this->uploadAs($sda, $assessment, 'dokumen-11.pdf', self::pdf())
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['file' => 'Maksimal 10 dokumen per asesmen. Hapus dokumen lain terlebih dahulu.']);

        $this->assertSame(10, AssessmentFile::query()->count());
        $this->assertCount(10, Storage::disk(self::DISK)->allFiles());

        // Batas berlaku per asesmen, bukan global.
        $this->uploadAs($sda, $this->createAssessmentFor($sda), 'lain.pdf', self::pdf())->assertCreated();
    }

    /**
     * @return array<string, array{string, callable(): string}>
     */
    public static function fakeFiles(): array
    {
        return [
            'teks biasa berekstensi pdf' => ['palsu.pdf', fn (): string => 'Ini hanya teks biasa, bukan PDF.'],
            'program windows berekstensi pdf' => ['setup.pdf', fn (): string => "MZ\x90\x00".str_repeat("\x00", 64)],
            'html berekstensi jpg' => ['gambar.jpg', fn (): string => '<html><script>alert(1)</script></html>'],
            'isi png berekstensi docx' => ['surat.docx', fn (): string => self::png()],
            'isi pdf berekstensi png' => ['foto.png', fn (): string => self::pdf()],
            'isi docx berekstensi xlsx' => ['tabel.xlsx', fn (): string => self::docx()],
            'zip biasa berekstensi docx' => ['arsip.docx', fn (): string => self::zip(['catatan.txt' => 'halo'])],
            'xlsx berisi makro' => ['makro.xlsx', fn (): string => self::xlsx(['xl/vbaProject.bin' => 'macro'])],
            'ekstensi exe walau isi pdf' => ['dokumen.exe', fn (): string => self::pdf()],
            'tanpa ekstensi' => ['dokumen', fn (): string => self::pdf()],
        ];
    }

    #[DataProvider('fakeFiles')]
    public function test_files_with_fake_or_mismatched_content_are_rejected(string $name, callable $content): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->uploadAs($sda, $assessment, $name, $content())
            ->assertUnprocessable()
            ->assertJsonValidationErrors('file');

        $this->assertSame(0, AssessmentFile::query()->count());
        $this->assertSame([], Storage::disk(self::DISK)->allFiles());
        $this->assertSame(0, DB::table('audit_logs')->where('action', 'ASSESSMENT_FILE_UPLOAD')->count());
    }

    public function test_server_controlled_fields_cannot_be_sent(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->post('/api/assessments/'.$assessment->id.'/files', [
                'file' => $this->upload('a.pdf', self::pdf()),
                'file_path' => '../../.env',
                'uploaded_by' => 999,
            ], ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['file_path', 'uploaded_by']);

        $this->assertSame([], Storage::disk(self::DISK)->allFiles());
    }

    public function test_sda_can_upload_while_draft_and_while_needing_revision(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->uploadAs($sda, $assessment, 'draf.pdf', self::pdf())->assertCreated();

        $this->setStatus($assessment, 'PERLU_REVISI');
        $this->uploadAs($sda, $assessment, 'revisi.pdf', self::pdf())->assertCreated();

        $this->assertSame(2, AssessmentFile::query()->count());
    }

    /**
     * @return array<string, array{string}>
     */
    public static function lockedStatuses(): array
    {
        return array_combine(
            ['DIAJUKAN', 'REVIEW_KADIV', 'REVIEW_MANAGER', 'DISETUJUI', 'DITOLAK', 'SELESAI'],
            [['DIAJUKAN'], ['REVIEW_KADIV'], ['REVIEW_MANAGER'], ['DISETUJUI'], ['DITOLAK'], ['SELESAI']],
        );
    }

    #[DataProvider('lockedStatuses')]
    public function test_upload_is_rejected_after_submission(string $status): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $this->setStatus($assessment, $status);

        $this->uploadAs($sda, $assessment, 'terlambat.pdf', self::pdf())
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['assessment' => 'Dokumen hanya dapat diunggah saat asesmen berstatus Draf atau Perlu Revisi.']);

        $this->assertSame([], Storage::disk(self::DISK)->allFiles());
    }

    public function test_delete_is_allowed_only_while_draft(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $first = $this->uploadedRecord($sda, $assessment, 'pertama.pdf');
        $second = $this->uploadedRecord($sda, $assessment, 'kedua.pdf');

        $this->actingAs($sda, 'sanctum')
            ->deleteJson($this->fileUrl($assessment, $first))
            ->assertOk()
            ->assertJsonPath('message', 'Dokumen berhasil dihapus.');

        $this->assertNull(AssessmentFile::query()->find($first->id));
        Storage::disk(self::DISK)->assertMissing($first->file_path);

        foreach (['PERLU_REVISI', 'DIAJUKAN', 'REVIEW_KADIV', 'REVIEW_MANAGER', 'DISETUJUI', 'DITOLAK', 'SELESAI'] as $status) {
            $this->setStatus($assessment, $status);
            $this->deleteJson($this->fileUrl($assessment, $second))
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['assessment' => 'Dokumen hanya dapat dihapus saat asesmen berstatus Draf. Setelah diajukan, dokumen tidak dapat dihapus.']);
        }

        $this->assertNotNull(AssessmentFile::query()->find($second->id));
        Storage::disk(self::DISK)->assertExists($second->file_path);
    }

    public function test_kadiv_and_manager_can_only_view_and_download(): void
    {
        $sda = $this->createActor();
        $employee = $this->createEmployee();
        $assessment = $this->createAssessmentFor($sda, $employee);
        $record = $this->uploadedRecord($sda, $assessment, 'bukti.pdf');
        $kadiv = $this->createActor('kadiv', true, (int) $employee->division_id);
        $manager = $this->createActor('manager');

        foreach ([$kadiv, $manager] as $viewer) {
            $this->actingAs($viewer, 'sanctum')
                ->getJson('/api/assessments/'.$assessment->id.'/files')
                ->assertOk()
                ->assertJsonCount(1, 'data')
                ->assertJsonPath('data.0.original_name', 'bukti.pdf')
                ->assertJsonPath('meta.permissions.can_upload', false)
                ->assertJsonPath('meta.permissions.can_delete', false);

            $this->get($this->fileUrl($assessment, $record).'/download')->assertOk();

            $this->post('/api/assessments/'.$assessment->id.'/files', ['file' => $this->upload('x.pdf', self::pdf())], ['Accept' => 'application/json'])
                ->assertForbidden();
            $this->deleteJson($this->fileUrl($assessment, $record))->assertForbidden();
        }

        $this->assertSame(1, AssessmentFile::query()->count());
        Storage::disk(self::DISK)->assertExists($record->file_path);
    }

    public function test_kadiv_from_another_division_cannot_list_or_download(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $record = $this->uploadedRecord($sda, $assessment, 'rahasia.pdf');
        $otherKadiv = $this->createActor('kadiv', true, $this->createDivision());

        $this->actingAs($otherKadiv, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/files')
            ->assertNotFound();
        $this->getJson($this->fileUrl($assessment, $record).'/download')->assertNotFound();
    }

    public function test_inactive_sda_and_unknown_roles_have_no_access(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $record = $this->uploadedRecord($sda, $assessment, 'bukti.pdf');

        foreach ([$this->createActor('sda', false), $this->createActor('karyawan')] as $user) {
            $this->actingAs($user, 'sanctum')
                ->getJson('/api/assessments/'.$assessment->id.'/files')
                ->assertForbidden();
            $this->getJson($this->fileUrl($assessment, $record).'/download')->assertForbidden();
            $this->post('/api/assessments/'.$assessment->id.'/files', ['file' => $this->upload('x.pdf', self::pdf())], ['Accept' => 'application/json'])
                ->assertForbidden();
            $this->deleteJson($this->fileUrl($assessment, $record))->assertForbidden();
        }
    }

    public function test_a_file_cannot_be_reached_through_another_assessment(): void
    {
        $sda = $this->createActor();
        $owner = $this->createAssessmentFor($sda);
        $other = $this->createAssessmentFor($sda);
        $record = $this->uploadedRecord($sda, $owner, 'milik-asesmen-lain.pdf');

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$other->id.'/files/'.$record->id.'/download')
            ->assertNotFound();
        $this->deleteJson('/api/assessments/'.$other->id.'/files/'.$record->id)->assertNotFound();

        Storage::disk(self::DISK)->assertExists($record->file_path);
    }

    public function test_download_is_forced_as_attachment_without_sniffing_or_caching(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $bytes = self::pdf();
        $record = $this->uploadedRecord($sda, $assessment, 'Laporan Kinerja Q4.pdf', $bytes);

        $response = $this->actingAs($sda, 'sanctum')
            ->get($this->fileUrl($assessment, $record).'/download')
            ->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('Content-Type', 'application/pdf');

        $this->assertStringStartsWith('attachment;', (string) $response->headers->get('Content-Disposition'));
        $this->assertStringContainsString('Laporan Kinerja Q4.pdf', (string) $response->headers->get('Content-Disposition'));
        $cacheControl = (string) $response->headers->get('Cache-Control');
        $this->assertStringContainsString('private', $cacheControl);
        $this->assertStringContainsString('no-store', $cacheControl);
        $this->assertSame($bytes, $response->streamedContent());
    }

    public function test_download_reports_a_missing_physical_file_clearly(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $record = $this->uploadedRecord($sda, $assessment, 'hilang.pdf');
        Storage::disk(self::DISK)->delete($record->file_path);

        $this->actingAs($sda, 'sanctum')
            ->getJson($this->fileUrl($assessment, $record).'/download')
            ->assertNotFound()
            ->assertJsonPath('message', 'Berkas dokumen tidak ditemukan di penyimpanan server.');
    }

    public function test_stored_files_are_not_served_by_the_public_storage_route(): void
    {
        // Folder assessment-files berada di dalam root disk `local`, yang punya route
        // bawaan /storage/{path}. Tanpa URL bertanda tangan, route itu harus menolak.
        Storage::fake('local');
        Storage::disk('local')->put('assessment-files/1/rahasia.pdf', self::pdf());

        foreach (['/storage/assessment-files/1/rahasia.pdf', '/storage/app/private/assessment-files/1/rahasia.pdf'] as $url) {
            $status = $this->get($url)->getStatusCode();
            $this->assertContains($status, [403, 404], $url.' mengembalikan '.$status);
        }
    }

    public function test_physical_file_is_cleaned_up_when_metadata_cannot_be_saved(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        AssessmentFile::creating(function (): void {
            throw new RuntimeException('Simulasi kegagalan database.');
        });

        $this->withoutExceptionHandling();
        try {
            $this->uploadAs($sda, $assessment, 'gagal.pdf', self::pdf());
            $this->fail('Unggahan seharusnya gagal.');
        } catch (RuntimeException $exception) {
            $this->assertSame('Simulasi kegagalan database.', $exception->getMessage());
        }

        $this->assertSame([], Storage::disk(self::DISK)->allFiles());
        $this->assertSame(0, AssessmentFile::query()->count());
        $this->assertSame(0, DB::table('audit_logs')->where('action', 'ASSESSMENT_FILE_UPLOAD')->count());
    }

    public function test_upload_and_delete_are_written_to_the_audit_log(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $record = $this->uploadedRecord($sda, $assessment, 'audit.pdf');

        $upload = DB::table('audit_logs')->where('action', 'ASSESSMENT_FILE_UPLOAD')->sole();
        $this->assertSame($sda->id, (int) $upload->user_id);
        $this->assertSame('assessment_files', $upload->table_name);
        $this->assertSame($record->id, (int) $upload->record_id);
        $this->assertNull($upload->old_data);
        $uploadData = json_decode($upload->new_data, true);
        $this->assertSame('audit.pdf', $uploadData['original_name']);
        $this->assertSame($assessment->id, $uploadData['assessment_id']);
        $this->assertSame('application/pdf', $uploadData['mime_type']);
        $this->assertArrayNotHasKey('file_path', $uploadData);

        $this->actingAs($sda, 'sanctum')->deleteJson($this->fileUrl($assessment, $record))->assertOk();

        $delete = DB::table('audit_logs')->where('action', 'ASSESSMENT_FILE_DELETE')->sole();
        $this->assertSame($record->id, (int) $delete->record_id);
        $this->assertNull($delete->new_data);
        $this->assertSame('audit.pdf', json_decode($delete->old_data, true)['original_name']);
    }

    public function test_list_reports_permissions_by_role_and_status(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $this->uploadedRecord($sda, $assessment, 'a.pdf');

        $expectations = [
            'DRAFT' => [true, true],
            'PERLU_REVISI' => [true, false],
            'DIAJUKAN' => [false, false],
            'SELESAI' => [false, false],
        ];

        foreach ($expectations as $status => [$canUpload, $canDelete]) {
            $this->setStatus($assessment, $status);
            $this->actingAs($sda, 'sanctum')
                ->getJson('/api/assessments/'.$assessment->id.'/files')
                ->assertOk()
                ->assertJsonPath('meta.assessment_status', $status)
                ->assertJsonPath('meta.count', 1)
                ->assertJsonPath('meta.permissions.can_upload', $canUpload)
                ->assertJsonPath('meta.permissions.can_delete', $canDelete)
                ->assertJsonPath('meta.limits.max_files', 10)
                ->assertJsonPath('meta.limits.max_file_size_bytes', self::FIVE_MB)
                ->assertJsonPath('meta.limits.allowed_extensions', ['pdf', 'jpg', 'jpeg', 'png', 'docx', 'xlsx'])
                ->assertJsonMissingPath('data.0.file_path')
                ->assertJsonMissingPath('data.0.stored_name');
        }
    }

    public function test_other_sections_of_the_assessment_are_untouched(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $before = DB::table('assessments')->where('id', $assessment->id)->first();

        $record = $this->uploadedRecord($sda, $assessment, 'a.pdf');
        $this->actingAs($sda, 'sanctum')->deleteJson($this->fileUrl($assessment, $record))->assertOk();

        $this->assertEquals($before, DB::table('assessments')->where('id', $assessment->id)->first());
    }

    private function createAssessmentFor(User $actor, ?Employee $employee = null): Assessment
    {
        return $this->createAssessment($actor, $this->createType(), $employee);
    }

    private function setStatus(Assessment $assessment, string $status): void
    {
        DB::table('assessments')->where('id', $assessment->id)->update(['status' => $status]);
    }

    private function upload(string $name, string $content): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, $content);
    }

    private function uploadAs(User $user, Assessment $assessment, string $name, string $content): TestResponse
    {
        return $this->actingAs($user, 'sanctum')->post(
            '/api/assessments/'.$assessment->id.'/files',
            ['file' => $this->upload($name, $content)],
            ['Accept' => 'application/json'],
        );
    }

    private function uploadedRecord(User $user, Assessment $assessment, string $name, ?string $content = null): AssessmentFile
    {
        $id = $this->uploadAs($user, $assessment, $name, $content ?? self::pdf())->assertCreated()->json('data.id');

        return AssessmentFile::query()->findOrFail($id);
    }

    private function fileUrl(Assessment $assessment, AssessmentFile $record): string
    {
        return '/api/assessments/'.$assessment->id.'/files/'.$record->id;
    }

    private static function pdf(int $size = 0): string
    {
        $body = "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n";

        return $size > strlen($body) ? $body.str_repeat('0', $size - strlen($body)) : $body;
    }

    private static function png(): string
    {
        return (string) base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==');
    }

    private static function jpeg(): string
    {
        return "\xFF\xD8\xFF\xE0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xFF\xD9";
    }

    /**
     * @param  array<string, string>  $extra
     */
    private static function docx(array $extra = []): string
    {
        return self::zip(array_merge([
            '[Content_Types].xml' => '<?xml version="1.0"?><Types/>',
            '_rels/.rels' => '<?xml version="1.0"?><Relationships/>',
            'word/document.xml' => '<?xml version="1.0"?><w:document/>',
        ], $extra));
    }

    /**
     * @param  array<string, string>  $extra
     */
    private static function xlsx(array $extra = []): string
    {
        return self::zip(array_merge([
            '[Content_Types].xml' => '<?xml version="1.0"?><Types/>',
            '_rels/.rels' => '<?xml version="1.0"?><Relationships/>',
            'xl/workbook.xml' => '<?xml version="1.0"?><workbook/>',
        ], $extra));
    }

    /**
     * @param  array<string, string>  $entries
     */
    private static function zip(array $entries): string
    {
        $path = tempnam(sys_get_temp_dir(), 'ooxml');
        $zip = new ZipArchive;
        $zip->open($path, ZipArchive::OVERWRITE);
        foreach ($entries as $name => $content) {
            $zip->addFromString($name, $content);
        }
        $zip->close();
        $bytes = (string) file_get_contents($path);
        @unlink($path);

        return $bytes;
    }
}
