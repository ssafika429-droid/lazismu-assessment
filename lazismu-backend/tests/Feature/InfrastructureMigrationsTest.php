<?php

namespace Tests\Feature;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use PDO;
use Tests\TestCase;

class InfrastructureMigrationsTest extends TestCase
{
    private bool $safeToClean = false;

    protected function setUp(): void
    {
        parent::setUp();

        $this->assertSame('sqlite', config('database.default'));
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
        $this->assertSame('array', config('cache.default'));
        $this->assertSame('array', config('session.driver'));
        $this->assertSame('sync', config('queue.default'));
        $this->assertSame('array', config('mail.default'));

        $connection = DB::connection();
        $this->assertSame('sqlite', $connection->getPdo()->getAttribute(PDO::ATTR_DRIVER_NAME));
        $this->assertSame(':memory:', $connection->getDatabaseName());

        $this->safeToClean = true;
    }

    protected function tearDown(): void
    {
        if ($this->safeToClean) {
            Schema::dropIfExists('assessment_attendance');
            Schema::dropIfExists('jobs');
            Schema::dropIfExists('job_batches');
            Schema::dropIfExists('failed_jobs');
        }

        parent::tearDown();
    }

    public function test_business_trip_days_migration_is_idempotent_and_defaults_existing_rows(): void
    {
        Schema::create('assessment_attendance', function (Blueprint $table): void {
            $table->id();
            $table->unsignedInteger('sick');
        });

        $migration = require database_path(
            'migrations/2026_10_05_130000_add_business_trip_days_to_assessment_attendance.php',
        );

        $migration->up();
        $migration->up();

        $this->assertTrue(Schema::hasColumn('assessment_attendance', 'business_trip_days'));

        $attendanceId = DB::table('assessment_attendance')->insertGetId(['sick' => 0]);

        $this->assertSame(
            0,
            (int) DB::table('assessment_attendance')
                ->where('id', $attendanceId)
                ->value('business_trip_days'),
        );
    }

    public function test_jobs_migration_creates_the_tables_used_by_database_queue_and_failures(): void
    {
        $migration = require database_path(
            'migrations/0001_01_01_000002_create_jobs_table.php',
        );

        $migration->up();

        $this->assertTrue(Schema::hasTable('jobs'));
        $this->assertTrue(Schema::hasTable('job_batches'));
        $this->assertTrue(Schema::hasTable('failed_jobs'));
        $this->assertTrue(Schema::hasColumn('jobs', 'payload'));
        $this->assertTrue(Schema::hasColumn('failed_jobs', 'exception'));
    }

    public function test_jobs_migration_refuses_to_drop_queued_data_during_rollback(): void
    {
        $migration = require database_path(
            'migrations/0001_01_01_000002_create_jobs_table.php',
        );
        $migration->up();
        DB::table('jobs')->insert([
            'queue' => 'default',
            'payload' => '{}',
            'attempts' => 0,
            'available_at' => 1,
            'created_at' => 1,
        ]);

        try {
            $migration->down();
            $this->fail('Expected rollback to preserve non-empty queue tables.');
        } catch (\LogicException $exception) {
            $this->assertStringContainsString('[jobs] contains data', $exception->getMessage());
        }

        $this->assertSame(1, DB::table('jobs')->count());
        $this->assertTrue(Schema::hasTable('job_batches'));
        $this->assertTrue(Schema::hasTable('failed_jobs'));

        DB::table('jobs')->delete();
        $migration->down();

        $this->assertFalse(Schema::hasTable('jobs'));
        $this->assertFalse(Schema::hasTable('job_batches'));
        $this->assertFalse(Schema::hasTable('failed_jobs'));
    }
}
