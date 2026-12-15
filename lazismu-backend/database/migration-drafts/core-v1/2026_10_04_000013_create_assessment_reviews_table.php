<?php

// DRAFT — NOT APPROVED. Keep outside database/migrations.

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assessment_reviews', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';
            $table->id();
            $table->unsignedBigInteger('assessment_id');
            $table->unsignedBigInteger('reviewer_id');
            $table->enum('reviewer_role', ['kadiv', 'manager']);
            $table->enum('action', ['APPROVE', 'REVISION', 'REJECT']);
            $table->text('comments')->nullable();
            $table->text('notes')->nullable();
            $table->timestamp('reviewed_at')->nullable()->useCurrent();

            $table->index('assessment_id', 'assessment_id');
            $table->index('reviewer_id', 'reviewer_id');
            $table->foreign('assessment_id', 'assessment_reviews_ibfk_1')
                ->references('id')->on('assessments')->restrictOnDelete();
            $table->foreign('reviewer_id', 'assessment_reviews_ibfk_2')
                ->references('id')->on('users')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        throw new \LogicException('DRAFT core schema migrations are forward-only.');
    }
};
