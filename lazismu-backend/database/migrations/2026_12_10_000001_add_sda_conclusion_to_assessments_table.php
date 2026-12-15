<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Bagian G formulir asesmen: Catatan Kesimpulan & Rekomendasi SDA.
 * Hanya menambah satu kolom TEXT NULL; data asesmen lama tidak diubah.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('assessments', 'sda_conclusion')) {
            return;
        }

        Schema::table('assessments', function (Blueprint $table): void {
            $table->text('sda_conclusion')->nullable()->after('final_result');
        });
    }

    public function down(): void
    {
        // Mengikuti pola migration add_business_trip_days: kolom tidak dihapus otomatis
        // agar catatan SDA yang sudah tersimpan tidak hilang.
        throw new LogicException('Removing sda_conclusion would discard SDA conclusions.');
    }
};
