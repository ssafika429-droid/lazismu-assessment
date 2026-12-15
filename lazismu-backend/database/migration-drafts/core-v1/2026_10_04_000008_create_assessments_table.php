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
        Schema::create('assessments', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';
            $table->id();
            $table->string('assessment_code', 30);
            $table->unsignedBigInteger('employee_id');
            $table->unsignedBigInteger('assessment_type_id');
            $table->unsignedBigInteger('assessment_period_id')->nullable()->default(null);
            $table->enum('status', [
                'DRAFT',
                'DIAJUKAN',
                'REVIEW_KADIV',
                'REVIEW_MANAGER',
                'PERLU_REVISI',
                'DISETUJUI',
                'DITOLAK',
                'SELESAI',
            ])->default('DRAFT');
            $table->unsignedBigInteger('created_by');
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('submitted_at')->nullable()->default(null);
            $table->timestamp('completed_at')->nullable()->default(null);
            $table->decimal('total_score', 10, 2)->default('0.00');
            $table->decimal('average_score', 10, 2)->default('0.00');
            $table->decimal('score_percentage', 10, 2)->default('0.00');
            $table->text('final_result')->nullable();
            $table->timestamp('updated_at')->nullable()->useCurrent()->useCurrentOnUpdate();

            $table->unique('assessment_code', 'assessment_code');
            $table->index('employee_id', 'employee_id');
            $table->index('assessment_type_id', 'assessment_type_id');
            $table->index('assessment_period_id', 'assessment_period_id');
            $table->index('created_by', 'created_by');
            $table->foreign('employee_id', 'assessments_ibfk_1')
                ->references('id')->on('employees')->restrictOnDelete();
            $table->foreign('assessment_type_id', 'assessments_ibfk_2')
                ->references('id')->on('assessment_types')->restrictOnDelete();
            $table->foreign('assessment_period_id', 'assessments_ibfk_3')
                ->references('id')->on('assessment_periods')->nullOnDelete();
            $table->foreign('created_by', 'assessments_ibfk_4')
                ->references('id')->on('users')->restrictOnDelete();
        });

        DB::statement(
            "ALTER TABLE `assessments`
             ADD CONSTRAINT `assessments_score_percentage_check`
             CHECK (`score_percentage` BETWEEN 0.00 AND 100.00)"
        );
    }

    public function down(): void
    {
        throw new \LogicException('DRAFT core schema migrations are forward-only.');
    }
};
