<?php

namespace Tests\Unit;

use App\Services\Assessment\AssessmentFileTypeDetector;
use PHPUnit\Framework\TestCase;
use ReflectionMethod;
use ZipArchive;

/**
 * Jalur cadangan pembaca nama entri ZIP dipakai bila ekstensi PHP zip tidak aktif
 * (sering terjadi di PHP Windows). Hasilnya harus sama dengan ZipArchive.
 */
class AssessmentFileTypeDetectorTest extends TestCase
{
    public function test_raw_zip_reader_finds_the_same_entries_as_zip_archive(): void
    {
        $detector = new AssessmentFileTypeDetector;
        $path = $this->zip([
            '[Content_Types].xml' => str_repeat('<Types/>', 200),
            'word/document.xml' => str_repeat('<w:p>teks</w:p>', 500),
            'word/vbaProject.bin' => 'macro',
        ]);

        $zipNames = $this->invoke($detector, 'zipEntryNames', $path);
        $rawNames = $this->invoke($detector, 'rawZipEntryNames', $path);
        @unlink($path);

        $this->assertSame(array_keys($zipNames), array_keys($rawNames));
        $this->assertArrayHasKey('word/vbaProject.bin', $rawNames);
    }

    public function test_raw_zip_reader_rejects_non_zip_content(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'notzip');
        file_put_contents($path, 'bukan zip');

        $this->assertNull($this->invoke(new AssessmentFileTypeDetector, 'rawZipEntryNames', $path));
        @unlink($path);
    }

    public function test_allowed_extensions_and_labels(): void
    {
        $this->assertSame(['pdf', 'jpg', 'jpeg', 'png', 'docx', 'xlsx'], AssessmentFileTypeDetector::allowedExtensions());
        $this->assertSame('DOCX', AssessmentFileTypeDetector::labelForMime('application/vnd.openxmlformats-officedocument.wordprocessingml.document'));
        $this->assertNull(AssessmentFileTypeDetector::labelForMime('text/html'));
    }

    private function invoke(AssessmentFileTypeDetector $detector, string $method, string $path): mixed
    {
        return (new ReflectionMethod($detector, $method))->invoke($detector, $path);
    }

    /**
     * @param  array<string, string>  $entries
     */
    private function zip(array $entries): string
    {
        $path = tempnam(sys_get_temp_dir(), 'ooxml');
        $zip = new ZipArchive;
        $zip->open($path, ZipArchive::OVERWRITE);
        foreach ($entries as $name => $content) {
            $zip->addFromString($name, $content);
        }
        $zip->close();

        return $path;
    }
}
