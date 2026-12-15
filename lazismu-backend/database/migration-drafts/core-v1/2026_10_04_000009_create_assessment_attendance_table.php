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
        Schema::create('assessment_attendance', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';
            $table->id();
            $table->unsignedBigInteger('assessment_id');
            $table->string('period_name', 150)->nullable();
            $table->integer('work_days')->default(0);
            $table->integer('present')->default(0);
            $table->integer('permit')->default(0);
            $table->integer('sick')->default(0);
            $table->unsignedInteger('business_trip_days')->default(0);
            $table->integer('leave_days')->default(0);
            $table->integer('alpha')->default(0);
            $table->integer('late')->default(0);
            $table->decimal('attendance_percentage', 5, 2)->default('0.00');
            $table->text('notes')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent()->useCurrentOnUpdate();

            $table->unique('assessment_id', 'unique_assessment_attendance');
            $table->foreign('assessment_id', 'assessment_attendance_ibfk_1')
                ->references('id')->on('assessments')->cascadeOnDelete();
        });

        DB::statement(
            "ALTER TABLE `assessment_attendance`
             ADD CONSTRAINT `assessment_attendance_nonnegative_check`
             CHECK (
                 `work_days` >= 0 AND `present` >= 0 AND `permit` >= 0 AND `sick` >= 0
                 AND `leave_days` >= 0 AND `alpha` >= 0 AND `late` >= 0
             ),
             ADD CONSTRAINT `assessment_attendance_percentage_check`
             CHECK (`attendance_percentage` BETWEEN 0.00 AND 100.00)"
        );
    }

    public function down(): void
    {
        throw new \LogicException('DRAFT core schema migrations are forward-only.');
    }
};
