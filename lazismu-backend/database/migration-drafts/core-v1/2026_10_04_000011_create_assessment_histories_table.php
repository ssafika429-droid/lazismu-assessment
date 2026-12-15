<?php

// DRAFT — NOT APPROVED. Keep outside database/migrations.

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assessment_histories', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';
            $table->id();
            $table->unsignedBigInteger('assessment_id');
            $statuses = [
                'DRAFT',
                'DIAJUKAN',
                'REVIEW_KADIV',
                'REVIEW_MANAGER',
                'PERLU_REVISI',
                'DISETUJUI',
                'DITOLAK',
                'SELESAI',
            ];
            $table->enum('old_status', $statuses)->nullable();
            $table->enum('new_status', $statuses);
            $table->string('action', 100);
            $table->text('description')->nullable();
            $table->unsignedBigInteger('performed_by');
            $table->timestamp('created_at')->nullable()->useCurrent();

            $table->index('assessment_id', 'assessment_id');
            $table->index('performed_by', 'performed_by');
            $table->foreign('assessment_id', 'assessment_histories_ibfk_1')
                ->references('id')->on('assessments')->restrictOnDelete();
            $table->foreign('performed_by', 'assessment_histories_ibfk_2')
                ->references('id')->on('users')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        throw new \LogicException('DRAFT core schema migrations are forward-only.');
    }
};
