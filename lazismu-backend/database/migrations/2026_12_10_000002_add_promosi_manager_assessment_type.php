<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Menambahkan jenis asesmen Promosi Manager sebagai objek tersendiri.
 *
 * Hanya menambah SATU baris data di assessment_types (tanpa perubahan struktur tabel).
 * Indikator, konfigurasi formulir, versi terbit, dan snapshot Promosi Manager otomatis
 * terpisah dari jenis lain karena semuanya terikat ke assessment_type_id.
 */
return new class extends Migration
{
    private const CODE = 'PROMOSI_MANAGER';

    public function up(): void
    {
        if (DB::table('assessment_types')->where('code', self::CODE)->exists()) {
            return;
        }

        $row = [
            'code' => self::CODE,
            'name' => 'Promosi Manager',
            'is_active' => true,
            'created_at' => now(),
        ];

        if (Schema::hasColumn('assessment_types', 'description')) {
            $row['description'] = 'Asesmen kandidat untuk promosi menjadi Manager Eksekutif';
        }

        DB::table('assessment_types')->insert($row);
    }

    public function down(): void
    {
        $typeId = DB::table('assessment_types')->where('code', self::CODE)->value('id');

        if ($typeId === null) {
            return;
        }

        foreach (['assessments', 'indicators', 'question_bank_configurations'] as $table) {
            if (Schema::hasTable($table) && DB::table($table)->where('assessment_type_id', $typeId)->exists()) {
                throw new LogicException(
                    "Jenis asesmen Promosi Manager sudah dipakai di tabel {$table}; baris tidak dihapus agar data tidak rusak.",
                );
            }
        }

        DB::table('assessment_types')->where('id', $typeId)->delete();
    }
};
