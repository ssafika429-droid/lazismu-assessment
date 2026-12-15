<?php

// DRAFT — NOT APPROVED. Keep outside database/migrations.

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assessment_periods', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';
            $table->id();
            $table->string('name', 150);
            $table->date('start_date')->nullable()->default(null);
            $table->date('end_date')->nullable()->default(null);
            $table->text('description')->nullable();
            $table->boolean('is_active')->nullable()->default(1);
            $table->timestamp('created_at')->nullable()->useCurrent();
        });

        DB::statement(
            "ALTER TABLE `assessment_periods`
             ADD CONSTRAINT `assessment_periods_date_range_check`
             CHECK (
                 `start_date` IS NULL
                 OR `end_date` IS NULL
                 OR `end_date` >= `start_date`
             )"
        );
    }

    public function down(): void
    {
        throw new \LogicException('DRAFT core schema migrations are forward-only.');
    }
};
