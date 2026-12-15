<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class CreateAccountCommandTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();

        $this->createAssessmentSchema();
    }

    private function seedRoles(): void
    {
        foreach (['sda', 'kadiv', 'manager'] as $name) {
            DB::table('roles')->insert(['name' => $name, 'display_name' => strtoupper($name)]);
        }
        DB::table('divisions')->insert(['code' => 'KEU', 'name' => 'Keuangan']);
    }

    public function test_creates_account_with_hashed_password_and_never_prints_it(): void
    {
        $this->seedRoles();

        $this->artisan('accounts:create', ['username' => 'sda.baru', 'role' => 'sda', '--name' => 'SDA Baru', '--email' => 'sda@contoh.org'])
            ->expectsQuestion('Password (min. 12 karakter, tidak ditampilkan)', 'KataSandiKuat-123')
            ->expectsQuestion('Ulangi password', 'KataSandiKuat-123')
            ->expectsOutputToContain("Akun 'sda.baru' (sda) dibuat.")
            ->doesntExpectOutputToContain('KataSandiKuat-123')
            ->assertExitCode(0);

        $user = User::query()->where('username', 'sda.baru')->firstOrFail();
        $this->assertNotSame('KataSandiKuat-123', $user->password);
        $this->assertTrue(Hash::check('KataSandiKuat-123', $user->password));
        $this->assertTrue((bool) $user->is_active);
    }

    public function test_refuses_unknown_role_without_creating_roles(): void
    {
        $this->artisan('accounts:create', ['username' => 'x', 'role' => 'admin'])
            ->expectsOutputToContain('Role tidak ditemukan')
            ->assertExitCode(1);

        $this->assertSame(0, Role::query()->count());
        $this->assertSame(0, User::query()->count());
    }

    public function test_kadiv_requires_existing_division(): void
    {
        $this->seedRoles();

        $this->artisan('accounts:create', ['username' => 'kadiv1', 'role' => 'kadiv'])
            ->expectsOutputToContain('wajib memakai --division')
            ->assertExitCode(1);

        $this->artisan('accounts:create', ['username' => 'kadiv1', 'role' => 'kadiv', '--division' => 'NOPE'])
            ->expectsOutputToContain('Divisi dengan kode tersebut tidak ditemukan')
            ->assertExitCode(1);

        $this->assertSame(0, User::query()->count());
    }

    public function test_rejects_short_mismatched_password_and_duplicate_username(): void
    {
        $this->seedRoles();

        $this->artisan('accounts:create', ['username' => 'a1', 'role' => 'sda'])
            ->expectsQuestion('Password (min. 12 karakter, tidak ditampilkan)', 'pendek')
            ->expectsQuestion('Ulangi password', 'pendek')
            ->assertExitCode(1);

        $this->artisan('accounts:create', ['username' => 'a1', 'role' => 'sda'])
            ->expectsQuestion('Password (min. 12 karakter, tidak ditampilkan)', 'KataSandiKuat-123')
            ->expectsQuestion('Ulangi password', 'BEDA-KataSandi-123')
            ->assertExitCode(1);

        $this->assertSame(0, User::query()->count());

        $this->artisan('accounts:create', ['username' => 'a1', 'role' => 'sda'])
            ->expectsQuestion('Password (min. 12 karakter, tidak ditampilkan)', 'KataSandiKuat-123')
            ->expectsQuestion('Ulangi password', 'KataSandiKuat-123')
            ->assertExitCode(0);

        $this->artisan('accounts:create', ['username' => 'a1', 'role' => 'sda'])
            ->expectsQuestion('Password (min. 12 karakter, tidak ditampilkan)', 'KataSandiKuat-123')
            ->expectsQuestion('Ulangi password', 'KataSandiKuat-123')
            ->assertExitCode(1);

        $this->assertSame(1, User::query()->count());
    }
}
