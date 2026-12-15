<?php

// DRAFT — NOT APPROVED. Keep outside database/migrations.

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employee_status_histories', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';
            $table->id();
            $table->unsignedBigInteger('employee_id');
            $table->string('old_status', 50)->nullable();
            $table->string('new_status', 50);
            $table->text('reason')->nullable();
            $table->unsignedBigInteger('assessment_id')->nullable()->default(null);
            $table->unsignedBigInteger('changed_by')->nullable();
            $table->timestamp('changed_at')->nullable()->useCurrent();

            $table->index('employee_id', 'employee_id');
            $table->index('assessment_id', 'assessment_id');
            $table->index('changed_by', 'changed_by');
            $table->foreign('employee_id', 'employee_status_histories_ibfk_1')
                ->references('id')->on('employees')->restrictOnDelete();
            $table->foreign('assessment_id', 'employee_status_histories_ibfk_3')
                ->references('id')->on('assessments')->nullOnDelete();
            $table->foreign('changed_by', 'employee_status_histories_ibfk_2')
                ->references('id')->on('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        throw new \LogicException('DRAFT core schema migrations are forward-only.');
    }
};
