<?php

namespace Tests\Feature;

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\QueryException;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * Migrasi Kelola Akun hanya menambah dua kolom dan tidak mengubah baris yang ada.
 * Diuji di SQLite in-memory; uji MySQL dilakukan terpisah pada database disposable.
 */
class AccountLinkMigrationTest extends TestCase
{
    private function migration(): Migration
    {
        return require base_path('database/migrations/2026_12_11_000001_add_employee_link_and_password_flag_to_users_table.php');
    }

    protected function setUp(): void
    {
        parent::setUp();

        config(['database.default' => 'sqlite']);
        DB::setDefaultConnection('sqlite');
        DB::purge('sqlite');

        Schema::create('employees', function (Blueprint $table): void {
            $table->id();
            $table->string('employee_code')->unique();
        });
        Schema::create('users', function (Blueprint $table): void {
            $table->id();
            $table->string('username')->unique();
            $table->string('email')->nullable();
            $table->boolean('is_active')->nullable();
        });

        DB::table('employees')->insert([['employee_code' => 'E1'], ['employee_code' => 'E2']]);
        DB::table('users')->insert([
            ['username' => 'a', 'email' => 'dup@x.test', 'is_active' => true],
            ['username' => 'b', 'email' => 'dup@x.test', 'is_active' => true],
        ]);
    }

    public function test_up_adds_nullable_unique_link_and_default_false_flag_without_touching_rows(): void
    {
        $before = DB::table('users')->orderBy('id')->get()->map(fn ($row) => (array) $row)->all();

        $this->migration()->up();

        $this->assertTrue(Schema::hasColumn('users', 'employee_id'));
        $this->assertTrue(Schema::hasColumn('users', 'must_change_password'));

        $after = DB::table('users')->orderBy('id')->get()->map(function ($row): array {
            $row = (array) $row;
            $this->assertNull($row['employee_id'], 'Akun lama tidak tertaut otomatis.');
            $this->assertEquals(0, $row['must_change_password'], 'Akun lama tidak diwajibkan ganti password.');
            unset($row['employee_id'], $row['must_change_password']);

            return $row;
        })->all();
        $this->assertEquals($before, $after);

        // Email duplikat lama tetap diperbolehkan (belum ada UNIQUE pada email).
        $this->assertSame(2, DB::table('users')->where('email', 'dup@x.test')->count());

        DB::table('users')->where('id', 1)->update(['employee_id' => 1]);
        $this->expectException(QueryException::class);
        DB::table('users')->where('id', 2)->update(['employee_id' => 1]);
    }

    public function test_up_is_idempotent(): void
    {
        $this->migration()->up();
        $this->migration()->up();

        $this->assertTrue(Schema::hasColumn('users', 'employee_id'));
        $this->assertSame(2, DB::table('users')->count());
    }
}
