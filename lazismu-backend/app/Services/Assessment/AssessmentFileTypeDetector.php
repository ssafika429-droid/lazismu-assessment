<?php

namespace App\Services\Assessment;

use ZipArchive;

/**
 * Bagian F: mengenali jenis dokumen dari ISI file, bukan dari nama, ekstensi, atau
 * Content-Type kiriman browser (keduanya bisa dipalsukan).
 *
 * - PDF, PNG, JPEG: dicek dari tanda tangan biner (magic bytes) di awal file.
 * - DOCX, XLSX: harus berupa ZIP Office Open XML yang memuat [Content_Types].xml dan
 *   bagian utama dokumennya. File berisi makro (vbaProject.bin) ditolak.
 */
class AssessmentFileTypeDetector
{
    /**
     * @var array<string, array{mime: string, label: string, extensions: list<string>}>
     */
    public const TYPES = [
        'pdf' => ['mime' => 'application/pdf', 'label' => 'PDF', 'extensions' => ['pdf']],
        'jpg' => ['mime' => 'image/jpeg', 'label' => 'JPG', 'extensions' => ['jpg', 'jpeg']],
        'png' => ['mime' => 'image/png', 'label' => 'PNG', 'extensions' => ['png']],
        'docx' => [
            'mime' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'label' => 'DOCX',
            'extensions' => ['docx'],
        ],
        'xlsx' => [
            'mime' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'label' => 'XLSX',
            'extensions' => ['xlsx'],
        ],
    ];

    /**
     * @return list<string>
     */
    public static function allowedExtensions(): array
    {
        return array_merge(...array_values(array_map(
            static fn (array $type): array => $type['extensions'],
            self::TYPES,
        )));
    }

    public static function labelForMime(?string $mime): ?string
    {
        foreach (self::TYPES as $type) {
            if ($type['mime'] === $mime) {
                return $type['label'];
            }
        }

        return null;
    }

    /**
     * Mengembalikan kunci tipe (pdf, jpg, png, docx, xlsx) atau null jika isi file
     * tidak dikenali sebagai salah satu format yang diizinkan.
     */
    public function detect(string $path): ?string
    {
        if (! is_file($path) || ! is_readable($path)) {
            return null;
        }

        $handle = fopen($path, 'rb');
        if ($handle === false) {
            return null;
        }
        $header = (string) fread($handle, 8);
        fclose($handle);

        if (str_starts_with($header, '%PDF-')) {
            return 'pdf';
        }

        if ($header === "\x89PNG\r\n\x1a\n") {
            return 'png';
        }

        if (str_starts_with($header, "\xFF\xD8\xFF")) {
            return 'jpg';
        }

        if (str_starts_with($header, "PK\x03\x04")) {
            return $this->detectOfficeOpenXml($path);
        }

        return null;
    }

    /**
     * Apakah ekstensi nama file asli cocok dengan tipe hasil deteksi isi.
     */
    public function extensionMatches(string $type, string $clientExtension): bool
    {
        return in_array(strtolower($clientExtension), self::TYPES[$type]['extensions'] ?? [], true);
    }

    private function detectOfficeOpenXml(string $path): ?string
    {
        $entries = class_exists(ZipArchive::class)
            ? $this->zipEntryNames($path)
            : $this->rawZipEntryNames($path);

        if ($entries === null || ! isset($entries['[Content_Types].xml'])) {
            return null;
        }

        foreach (array_keys($entries) as $name) {
            if (str_ends_with(strtolower($name), 'vbaproject.bin')) {
                return null;
            }
        }

        $isWord = isset($entries['word/document.xml']);
        $isExcel = isset($entries['xl/workbook.xml']);

        if ($isWord === $isExcel) {
            return null;
        }

        return $isWord ? 'docx' : 'xlsx';
    }

    /**
     * @return array<string, true>|null
     */
    private function zipEntryNames(string $path): ?array
    {
        $zip = new ZipArchive;
        if ($zip->open($path, ZipArchive::RDONLY) !== true) {
            return null;
        }

        $names = [];
        try {
            for ($index = 0; $index < $zip->numFiles; $index++) {
                $name = $zip->getNameIndex($index);
                if (is_string($name)) {
                    $names[$name] = true;
                }
            }
        } finally {
            $zip->close();
        }

        return $names;
    }

    /**
     * Cadangan bila ekstensi PHP zip tidak aktif: nama entri ZIP tersimpan tanpa
     * kompresi di header lokal, jadi cukup dicari sebagai teks biasa.
     *
     * @return array<string, true>|null
     */
    private function rawZipEntryNames(string $path): ?array
    {
        $content = @file_get_contents($path);
        if ($content === false) {
            return null;
        }

        $names = [];
        $offset = 0;
        while (($position = strpos($content, "PK\x03\x04", $offset)) !== false) {
            $header = substr($content, $position, 30);
            if (strlen($header) < 30) {
                break;
            }
            $nameLength = unpack('v', substr($header, 26, 2))[1];
            $name = substr($content, $position + 30, $nameLength);
            if ($name !== '') {
                $names[$name] = true;
            }
            $offset = $position + 4;
        }

        return $names === [] ? null : $names;
    }
}
