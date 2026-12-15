<?php

namespace App\Support;

/**
 * Aturan cakupan peserta penilaian berdasarkan status hubungan kerja karyawan.
 *
 * Status karyawan pada data master menentukan jenis penilaian yang boleh diikuti.
 * Daftar peserta dihitung langsung dari data master (dinamis), sehingga karyawan
 * baru atau karyawan yang statusnya berubah otomatis tampil pada cakupan yang tepat
 * tanpa input peserta ulang dan tanpa menulis data apa pun.
 *
 * Jenis penilaian yang tidak terdaftar di sini tidak dibatasi oleh aturan ini.
 * Karyawan Tetap dan Kadiv tidak mengikuti asesmen sehingga tidak memiliki cakupan otomatis.
 */
final class AssessmentParticipantScope
{
    /**
     * @var array<string, list<string>>
     */
    public const STATUSES_BY_TYPE = [
        'REKRUTMEN' => ['Calon Karyawan'],
        'STUDI_KONTRAK' => ['Karyawan Studi', 'Karyawan Kontrak'],
        'PROMOSI_KADIV' => ['Kandidat Promosi Kadiv'],
        // Promosi Manager adalah objek asesmen tersendiri (bukan salinan Promosi Kadiv).
        // Asesmen baru baru bisa dibuat setelah baris jenis asesmennya ada di database
        // (migrasi 2026_12_10_000002) dan formulirnya diterbitkan.
        'PROMOSI_MANAGER' => ['Kandidat Promosi Manager'],
    ];

    /**
     * Status assessment yang dianggap sudah selesai diproses.
     *
     * @var list<string>
     */
    public const FINAL_ASSESSMENT_STATUSES = ['DISETUJUI', 'DITOLAK', 'SELESAI'];

    public static function hasScope(?string $typeCode): bool
    {
        return $typeCode !== null && array_key_exists($typeCode, self::STATUSES_BY_TYPE);
    }

    /**
     * @return list<string>
     */
    public static function statusesFor(string $typeCode): array
    {
        return self::STATUSES_BY_TYPE[$typeCode] ?? [];
    }

    public static function isEligible(string $typeCode, ?string $employeeStatus): bool
    {
        if (! self::hasScope($typeCode)) {
            return true;
        }

        return in_array(trim((string) $employeeStatus), self::statusesFor($typeCode), true);
    }

    /**
     * @return list<string>
     */
    public static function typeCodesForStatus(?string $employeeStatus): array
    {
        $status = trim((string) $employeeStatus);

        return array_keys(array_filter(
            self::STATUSES_BY_TYPE,
            fn (array $statuses): bool => in_array($status, $statuses, true),
        ));
    }
}
