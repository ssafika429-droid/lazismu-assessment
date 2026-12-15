<?php

namespace App\Console\Commands;

use App\Models\Division;
use App\Models\Role;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;

/**
 * Membuat satu akun aplikasi dari server (pengganti sementara halaman Kelola Akun
 * yang belum punya endpoint). Hanya memakai role dan divisi yang SUDAH ada di database;
 * tidak membuat role, tidak mengubah hak akses, dan tidak pernah mencetak password.
 *
 * Password diminta lewat prompt tersembunyi (atau variabel lingkungan ACCOUNT_PASSWORD
 * untuk otomatisasi; hindari menaruhnya di riwayat shell).
 */
class CreateAccount extends Command
{
    protected $signature = 'accounts:create
        {username : Nama pengguna untuk login}
        {role : sda, kadiv, atau manager (harus sudah ada di tabel roles)}
        {--name= : Nama lengkap}
        {--email= : Email (dipakai untuk reset password)}
        {--division= : Kode divisi (wajib untuk kadiv)}';

    protected $description = 'Buat satu akun aplikasi (role dan divisi harus sudah ada). Password diminta lewat prompt.';

    public function handle(): int
    {
        $role = Role::query()->where('name', $this->argument('role'))->first();
        if ($role === null) {
            $this->error('Role tidak ditemukan di database: '.$this->argument('role').'. Perintah ini tidak membuat role.');

            return self::FAILURE;
        }

        $division = null;
        if ($this->option('division') !== null) {
            $division = Division::query()->where('code', $this->option('division'))->first();
            if ($division === null) {
                $this->error('Divisi dengan kode tersebut tidak ditemukan. Perintah ini tidak membuat divisi.');

                return self::FAILURE;
            }
        }

        if ($role->name === 'kadiv' && $division === null) {
            $this->error('Akun kadiv wajib memakai --division=<kode divisi>.');

            return self::FAILURE;
        }

        $password = getenv('ACCOUNT_PASSWORD') ?: $this->secret('Password (min. 12 karakter, tidak ditampilkan)');
        $confirmation = getenv('ACCOUNT_PASSWORD') ?: $this->secret('Ulangi password');

        $validator = Validator::make([
            'username' => $this->argument('username'),
            'name' => $this->option('name') ?: $this->argument('username'),
            'email' => $this->option('email'),
            'password' => $password,
            'password_confirmation' => $confirmation,
        ], [
            'username' => ['required', 'string', 'max:100', 'unique:users,username'],
            'name' => ['required', 'string', 'max:150'],
            'email' => ['nullable', 'email', 'max:150', 'unique:users,email'],
            'password' => ['required', 'string', 'min:12', 'confirmed'],
        ]);

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $message) {
                $this->error($message);
            }

            return self::FAILURE;
        }

        $user = new User;
        $user->forceFill([
            'role_id' => $role->id,
            'division_id' => $division?->id,
            'username' => $this->argument('username'),
            'name' => $this->option('name') ?: $this->argument('username'),
            'email' => $this->option('email') ?: null,
            'password' => $password,
            'is_active' => true,
        ])->save();

        $this->info("Akun '{$user->username}' ({$role->name}) dibuat.");

        return self::SUCCESS;
    }
}
