<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Kelola Akun: menautkan akun (users) ke identitas pegawai/kandidat (employees) dan
 * menandai akun yang wajib mengganti password sementara.
 *
 * Hanya menambah dua kolom pada users; tidak ada baris yang diubah atau dihapus:
 *  - employee_id          BIGINT UNSIGNED NULL, UNIQUE, FK ke employees.id (RESTRICT).
 *                         UNIQUE inilah yang menjamin satu pegawai hanya punya satu akun,
 *                         juga bila dua permintaan masuk bersamaan. NULL boleh berulang,
 *                         jadi akun lama yang belum terverifikasi tetap tidak tertaut.
 *  - must_change_password TINYINT(1) NOT NULL DEFAULT 0. Akun lama mendapat 0 sehingga
 *                         tidak ada yang tiba-tiba diwajibkan mengganti password.
 *
 * Tidak ada UNIQUE pada users.email: data lama belum dianalisis (lihat deploy/DEPLOYMENT.md).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('users', 'employee_id')) {
            Schema::table('users', function (Blueprint $table): void {
                $table->unsignedBigInteger('employee_id')->nullable()->after('division_id');
            });

            Schema::table('users', function (Blueprint $table): void {
                $table->unique('employee_id', 'uq_users_employee');
                $table->foreign('employee_id', 'fk_users_employee')
                    ->references('id')->on('employees')
                    ->restrictOnDelete()->cascadeOnUpdate();
            });
        }

        if (! Schema::hasColumn('users', 'must_change_password')) {
            Schema::table('users', function (Blueprint $table): void {
                $table->boolean('must_change_password')->default(false)->after('is_active');
            });
        }
    }

    /**
     * Rollback hanya membuang dua kolom baru (tautan akun-pegawai ikut hilang; akun,
     * pegawai, dan riwayat asesmen tidak tersentuh).
     */
    public function down(): void
    {
        if (Schema::hasColumn('users', 'employee_id')) {
            Schema::table('users', function (Blueprint $table): void {
                $table->dropForeign('fk_users_employee');
            });
            Schema::table('users', function (Blueprint $table): void {
                $table->dropUnique('uq_users_employee');
            });
            Schema::table('users', function (Blueprint $table): void {
                $table->dropColumn('employee_id');
            });
        }

        if (Schema::hasColumn('users', 'must_change_password')) {
            Schema::table('users', function (Blueprint $table): void {
                $table->dropColumn('must_change_password');
            });
        }
    }
};
