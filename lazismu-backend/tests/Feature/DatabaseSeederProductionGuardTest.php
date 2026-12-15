<?php

namespace Tests\Feature;

use Database\Seeders\DatabaseSeeder;
use RuntimeException;
use Tests\TestCase;

class DatabaseSeederProductionGuardTest extends TestCase
{
    public function test_default_seeder_refuses_to_run_in_production(): void
    {
        $this->app->detectEnvironment(fn (): string => 'production');

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('tidak boleh dijalankan di production');

        $this->app->make(DatabaseSeeder::class)->run();
    }
}
