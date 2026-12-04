<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $expectedTables = [
            'roles',
            'users',
            'divisions',
            'employees',
            'employee_status_histories',
            'assessment_types',
            'assessment_periods',
            'indicators',
            'assessments',
            'assessment_scores',
            'assessment_attendance',
            'assessment_interviews',
            'assessment_tests',
            'assessment_files',
            'promotion_details',
            'assessment_reviews',
            'assessment_histories',
            'audit_logs',
            'notifications',
        ];

        foreach ($expectedTables as $table) {
            if (! Schema::hasTable($table)) {
                throw new RuntimeException("Cannot baseline Lazismu schema: missing table [{$table}].");
            }
        }

        $database = DB::connection()->getDatabaseName();
        $foreignKeyCount = DB::selectOne(
            'SELECT COUNT(*) AS aggregate
            FROM information_schema.key_column_usage
            WHERE constraint_schema = ?
              AND referenced_table_name IS NOT NULL',
            [$database],
        );

        if ((int) $foreignKeyCount->aggregate !== 31) {
            throw new RuntimeException('Cannot baseline Lazismu schema: expected 31 foreign keys.');
        }
    }

    /**
     * The baseline represents an externally managed schema and cannot be rolled back.
     */
    public function down(): void
    {
        throw new LogicException('The Lazismu schema baseline cannot be rolled back.');
    }
};
