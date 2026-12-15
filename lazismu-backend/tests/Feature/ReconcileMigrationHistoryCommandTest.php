<?php

namespace Tests\Feature;

use App\Console\Commands\ReconcileMigrationHistory;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use ReflectionClassConstant;
use Tests\TestCase;

class ReconcileMigrationHistoryCommandTest extends TestCase
{
    private const SDA = '2026_12_10_000001_add_sda_conclusion_to_assessments_table';

    /** @return array<string, array<string, list<string>>> */
    private function expected(): array
    {
        return (new ReflectionClassConstant(ReconcileMigrationHistory::class, 'CREATE_MIGRATIONS'))->getValue();
    }

    private function createSchemaFromReference(): void
    {
        foreach ($this->expected() as $tables) {
            foreach ($tables as $table => $columns) {
                Schema::create($table, function (Blueprint $blueprint) use ($columns): void {
                    foreach ($columns as $column) {
                        $blueprint->string($column)->nullable();
                    }
                });
            }
        }

        $this->app->make('migration.repository')->createRepository();
        $this->app->make('migration.repository')->log(self::SDA, 1);
    }

    /** @return list<string> */
    private function recorded(): array
    {
        return DB::table('migrations')->pluck('migration')->all();
    }

    public function test_dry_run_reports_the_plan_and_writes_nothing(): void
    {
        $this->createSchemaFromReference();

        $this->artisan('migrations:reconcile')
            ->expectsOutputToContain('akan dicatat')
            ->expectsOutputToContain('Dry-run: tidak ada yang diubah')
            ->assertSuccessful();

        $this->assertSame([self::SDA], $this->recorded());
    }

    public function test_apply_records_only_verified_create_migrations_and_never_data_migrations(): void
    {
        $this->createSchemaFromReference();

        $this->artisan('migrations:reconcile --apply')
            ->expectsConfirmation('Tulis 11 catatan ke tabel migrations pada koneksi "'.config('database.default').'" / database "'.config('database.connections.'.config('database.default').'.database').'"?', 'yes')
            ->assertSuccessful();

        $recorded = $this->recorded();
        $this->assertCount(12, $recorded);
        $this->assertContains('2026_10_05_000000_baseline_lazismu_schema', $recorded);
        $this->assertNotContains('2026_12_10_000002_add_promosi_manager_assessment_type', $recorded);
        $this->assertNotContains('2026_11_22_000001_correct_question_bank_check_constraints', $recorded);
        $this->assertNotContains('2026_10_05_130000_add_business_trip_days_to_assessment_attendance', $recorded);

        $this->artisan('migrations:reconcile')->expectsOutputToContain('Tidak ada yang perlu dicatat')->assertSuccessful();
    }

    public function test_declining_the_confirmation_changes_nothing(): void
    {
        $this->createSchemaFromReference();

        $this->artisan('migrations:reconcile --apply')
            ->expectsConfirmation('Tulis 11 catatan ke tabel migrations pada koneksi "'.config('database.default').'" / database "'.config('database.connections.'.config('database.default').'.database').'"?', 'no')
            ->assertFailed();

        $this->assertSame([self::SDA], $this->recorded());
    }

    public function test_a_table_with_missing_columns_is_left_unrecorded_and_fails_the_command(): void
    {
        $this->createSchemaFromReference();
        Schema::table('questions', function (Blueprint $table): void {
            $table->dropColumn('archived_at');
        });

        $this->artisan('migrations:reconcile')
            ->expectsOutputToContain('DIBIARKAN')
            ->assertFailed();

        $this->assertSame([self::SDA], $this->recorded());
    }

    public function test_it_refuses_to_create_the_migrations_table(): void
    {
        $this->artisan('migrations:reconcile')
            ->expectsOutputToContain('migrate:install')
            ->assertFailed();
    }
}
