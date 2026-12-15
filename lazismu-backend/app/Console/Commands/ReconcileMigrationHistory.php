<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Database\Migrations\DatabaseMigrationRepository;
use Illuminate\Support\Facades\Schema;

/**
 * Menyelaraskan tabel `migrations` dengan skema yang sudah ada (mis. dibuat dari DDL, bukan dari migrasi).
 *
 * Aman secara desain:
 * - Default hanya MENAMPILKAN rencana (dry-run); tidak menulis apa pun.
 * - Hanya mencatat migrasi pembuat tabel/baseline yang tabel DAN kolomnya terverifikasi lengkap.
 * - Tidak pernah mencatat migrasi yang mengubah kolom, constraint, atau data
 *   (business_trip_days, koreksi CHECK, sda_conclusion, Promosi Manager, Kelola Akun): itu dijalankan oleh `migrate`.
 * - Tidak membuat tabel `migrations`, tidak mengubah skema atau data aplikasi.
 */
class ReconcileMigrationHistory extends Command
{
    protected $signature = 'migrations:reconcile {--apply : Tulis catatan ke tabel migrations (default: hanya tampilkan rencana)}';

    protected $description = 'Catat migrasi pembuat tabel sebagai sudah jalan bila skema aslinya sudah lengkap (default dry-run)';

    /**
     * Migrasi pembuat tabel yang boleh dicatat sebagai "sudah jalan" bila tabel dan kolomnya sudah ada.
     * Daftar kolom berasal dari skema acuan (DDL inti + semua migrasi).
     *
     * @var array<string, array<string, list<string>>>
     */
    private const CREATE_MIGRATIONS = [
        '2026_10_05_000000_baseline_lazismu_schema' => [
            'roles' => ['id', 'name', 'display_name', 'description', 'created_at', 'updated_at'],
            'users' => ['id', 'role_id', 'username', 'password', 'name', 'email', 'division_id', 'avatar', 'is_active', 'last_login_at', 'created_at', 'updated_at'],
            'divisions' => ['id', 'code', 'name', 'description', 'is_active', 'created_at', 'updated_at'],
            'employees' => ['id', 'employee_code', 'name', 'position', 'division_id', 'status', 'start_date', 'phone', 'email', 'education', 'gender', 'notes', 'created_by', 'created_at', 'updated_at'],
            'employee_status_histories' => ['id', 'employee_id', 'old_status', 'new_status', 'reason', 'assessment_id', 'changed_by', 'changed_at'],
            'assessment_types' => ['id', 'code', 'name', 'description', 'is_active', 'created_at'],
            'assessment_periods' => ['id', 'name', 'start_date', 'end_date', 'description', 'is_active', 'created_at'],
            'indicators' => ['id', 'indicator_code', 'assessment_type_id', 'name', 'description', 'weight', 'scale_min', 'scale_max', 'display_order', 'is_active', 'created_by', 'created_at', 'updated_at'],
            'assessments' => ['id', 'assessment_code', 'employee_id', 'assessment_type_id', 'assessment_period_id', 'status', 'created_by', 'created_at', 'submitted_at', 'completed_at', 'total_score', 'average_score', 'score_percentage', 'final_result', 'sda_conclusion', 'updated_at'],
            'assessment_scores' => ['id', 'assessment_id', 'indicator_id', 'score', 'weight_snapshot', 'scale_min_snapshot', 'scale_max_snapshot', 'weighted_score', 'notes', 'scored_by', 'scored_at'],
            'assessment_attendance' => ['id', 'assessment_id', 'period_name', 'work_days', 'present', 'permit', 'sick', 'business_trip_days', 'leave_days', 'alpha', 'late', 'attendance_percentage', 'notes', 'created_at', 'updated_at'],
            'assessment_interviews' => ['id', 'assessment_id', 'commitment', 'self_description', 'achievements', 'problem_solving', 'family_relations', 'teamwork', 'positive_traits', 'negative_traits', 'work_initiative', 'aik_knowledge', 'zakat_institutions', 'philanthropy_knowledge', 'lazismu_knowledge', 'created_at', 'updated_at'],
            'assessment_tests' => ['id', 'assessment_id', 'disc_result', 'kreaplin_result', 'aik_result', 'cognitive_result', 'created_at', 'updated_at'],
            'assessment_files' => ['id', 'assessment_id', 'original_name', 'stored_name', 'file_path', 'mime_type', 'file_size', 'uploaded_by', 'uploaded_at'],
            'promotion_details' => ['id', 'assessment_id', 'current_position', 'proposed_position', 'current_division_id', 'proposed_division_id', 'recommendation', 'sk_number', 'sk_date', 'effective_date', 'inauguration_date', 'created_at', 'updated_at'],
            'assessment_reviews' => ['id', 'assessment_id', 'reviewer_id', 'reviewer_role', 'action', 'comments', 'notes', 'reviewed_at'],
            'assessment_histories' => ['id', 'assessment_id', 'old_status', 'new_status', 'action', 'description', 'performed_by', 'created_at'],
            'audit_logs' => ['id', 'user_id', 'action', 'table_name', 'record_id', 'old_data', 'new_data', 'ip_address', 'user_agent', 'created_at'],
            'notifications' => ['id', 'user_id', 'assessment_id', 'type', 'title', 'message', 'is_read', 'read_at', 'created_at'],
        ],
        '0001_01_01_000000_create_auth_support_tables' => [
            'password_reset_tokens' => ['email', 'token', 'created_at'],
        ],
        '0001_01_01_000001_create_cache_table' => [
            'cache' => ['key', 'value', 'expiration'],
            'cache_locks' => ['key', 'owner', 'expiration'],
        ],
        '0001_01_01_000002_create_jobs_table' => [
            'jobs' => ['id', 'queue', 'payload', 'attempts', 'reserved_at', 'available_at', 'created_at'],
            'job_batches' => ['id', 'name', 'total_jobs', 'pending_jobs', 'failed_jobs', 'failed_job_ids', 'options', 'cancelled_at', 'created_at', 'finished_at'],
            'failed_jobs' => ['id', 'uuid', 'connection', 'queue', 'payload', 'exception', 'failed_at'],
        ],
        '2026_10_05_060840_create_personal_access_tokens_table' => [
            'personal_access_tokens' => ['id', 'tokenable_type', 'tokenable_id', 'name', 'token', 'abilities', 'last_used_at', 'expires_at', 'created_at', 'updated_at'],
        ],
        '2026_11_19_000001_create_questions_table' => [
            'questions' => ['id', 'archived_at', 'created_by', 'created_at', 'updated_at'],
        ],
        '2026_11_19_000002_create_question_versions_table' => [
            'question_versions' => ['id', 'question_id', 'version_number', 'prompt', 'response_type', 'scale_min', 'scale_max', 'created_by', 'created_at'],
        ],
        '2026_11_19_000003_create_question_bank_configurations_table' => [
            'question_bank_configurations' => ['id', 'assessment_type_id', 'version_number', 'status', 'published_at', 'created_by', 'created_at', 'updated_at', 'published_for_type_id'],
        ],
        '2026_11_19_000004_create_question_bank_configuration_items_table' => [
            'question_bank_configuration_items' => ['id', 'configuration_id', 'question_id', 'question_version_id', 'indicator_id', 'is_required', 'display_order', 'created_at', 'updated_at'],
        ],
        '2026_11_19_000005_create_assessment_question_snapshots_table' => [
            'assessment_question_snapshots' => ['id', 'assessment_id', 'configuration_id', 'configuration_item_id', 'question_version_id', 'prompt_snapshot', 'response_type_snapshot', 'is_required_snapshot', 'display_order_snapshot', 'question_scale_min_snapshot', 'question_scale_max_snapshot', 'indicator_id', 'indicator_code_snapshot', 'indicator_name_snapshot', 'indicator_scale_min_snapshot', 'indicator_scale_max_snapshot', 'indicator_weight_snapshot', 'created_at'],
        ],
        '2026_11_19_000006_create_assessment_answers_table' => [
            'assessment_answers' => ['id', 'snapshot_id', 'response_type', 'score_value', 'text_value', 'created_at', 'updated_at'],
        ],
    ];

    public function handle(): int
    {
        /** @var DatabaseMigrationRepository $repository */
        $repository = $this->laravel->make('migration.repository');

        if (! $repository->repositoryExists()) {
            $this->error('Tabel migrations belum ada. Buat dulu dengan `php artisan migrate:install` (hanya membuat tabel catatan kosong), lalu jalankan ulang.');

            return self::FAILURE;
        }

        $recorded = $repository->getRan();
        $plan = [];
        $blocked = false;

        foreach (self::CREATE_MIGRATIONS as $migration => $tables) {
            if (in_array($migration, $recorded, true)) {
                $this->line("  sudah tercatat : {$migration}");

                continue;
            }

            $problem = $this->verify($tables);

            if ($problem === null) {
                $plan[] = $migration;
                $this->info("  akan dicatat   : {$migration}");
            } else {
                $blocked = true;
                $this->warn("  DIBIARKAN      : {$migration} ({$problem}); selaraskan skema dengan DBA dulu dan JANGAN jalankan `migrate` sebelum itu selesai");
            }
        }

        $this->newLine();
        $this->line('Tidak disentuh (dijalankan oleh `php artisan migrate`): business_trip_days, koreksi CHECK Question Bank, sda_conclusion, Promosi Manager, Kelola Akun (users.employee_id).');

        if ($plan === []) {
            $this->info('Tidak ada yang perlu dicatat.');

            return $blocked ? self::FAILURE : self::SUCCESS;
        }

        if (! $this->option('apply')) {
            $this->warn(count($plan).' catatan akan ditulis bila dijalankan dengan --apply. Dry-run: tidak ada yang diubah.');

            return $blocked ? self::FAILURE : self::SUCCESS;
        }

        if (! $this->confirm('Tulis '.count($plan).' catatan ke tabel migrations pada koneksi "'.config('database.default').'" / database "'.config('database.connections.'.config('database.default').'.database').'"?')) {
            $this->warn('Dibatalkan. Tidak ada yang diubah.');

            return self::FAILURE;
        }

        $batch = $repository->getNextBatchNumber();

        foreach ($plan as $migration) {
            $repository->log($migration, $batch);
        }

        $this->info(count($plan)." catatan ditulis (batch {$batch}). Selanjutnya: php artisan migrate --pretend, lalu migrate.");

        return $blocked ? self::FAILURE : self::SUCCESS;
    }

    /**
     * @param  array<string, list<string>>  $tables
     */
    private function verify(array $tables): ?string
    {
        foreach ($tables as $table => $expectedColumns) {
            if (! Schema::hasTable($table)) {
                return "tabel {$table} tidak ada";
            }

            $actual = Schema::getColumnListing($table);
            $missing = array_diff($expectedColumns, $actual);
            $extra = array_diff($actual, $expectedColumns);

            if ($missing !== [] || $extra !== []) {
                return "kolom {$table} tidak sesuai (kurang: ".implode(',', $missing).'; lebih: '.implode(',', $extra).')';
            }
        }

        return null;
    }
}
