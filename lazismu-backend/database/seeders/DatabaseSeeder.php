<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // Seeder bawaan ini hanya membuat akun uji (test@example.com). Jangan pernah
        // dijalankan di production: data awal production berasal dari skema/data yang
        // disetujui DBA, bukan dari seeder ini.
        if (app()->environment('production')) {
            throw new \RuntimeException('DatabaseSeeder tidak boleh dijalankan di production.');
        }

        // User::factory(10)->create();

        User::factory()->create([
            'name' => 'Test User',
            'email' => 'test@example.com',
        ]);
    }
}
