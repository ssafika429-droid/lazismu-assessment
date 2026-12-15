<?php

// DRAFT — NOT APPROVED. Keep outside database/migrations.

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assessment_files', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';
            $table->id();
            $table->unsignedBigInteger('assessment_id');
            $table->string('original_name', 255);
            $table->string('stored_name', 255);
            $table->string('file_path', 500);
            $table->string('mime_type', 100)->nullable();
            $table->unsignedBigInteger('file_size')->nullable();
            $table->unsignedBigInteger('uploaded_by');
            $table->timestamp('uploaded_at')->nullable()->useCurrent();

            $table->index('assessment_id', 'assessment_id');
            $table->index('uploaded_by', 'uploaded_by');
            $table->foreign('assessment_id', 'assessment_files_ibfk_1')
                ->references('id')->on('assessments')->cascadeOnDelete();
            $table->foreign('uploaded_by', 'assessment_files_ibfk_2')
                ->references('id')->on('users')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        throw new \LogicException('DRAFT core schema migrations are forward-only.');
    }
};
