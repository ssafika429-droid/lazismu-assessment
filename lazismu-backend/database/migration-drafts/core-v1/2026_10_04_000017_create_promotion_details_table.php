<?php

// DRAFT — NOT APPROVED. Keep outside database/migrations.

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('promotion_details', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';
            $table->id();
            $table->unsignedBigInteger('assessment_id');
            $table->string('current_position', 150);
            $table->string('proposed_position', 150);
            $table->unsignedBigInteger('current_division_id')->nullable();
            $table->unsignedBigInteger('proposed_division_id')->nullable();
            $table->text('recommendation')->nullable();
            $table->string('sk_number', 100)->nullable();
            $table->date('sk_date')->nullable();
            $table->date('effective_date')->nullable();
            $table->date('inauguration_date')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent()->useCurrentOnUpdate();

            $table->unique('assessment_id', 'unique_promotion_assessment');
            $table->index('current_division_id', 'current_division_id');
            $table->index('proposed_division_id', 'proposed_division_id');
            $table->foreign('assessment_id', 'promotion_details_ibfk_1')
                ->references('id')->on('assessments')->cascadeOnDelete();
            $table->foreign('current_division_id', 'promotion_details_ibfk_2')
                ->references('id')->on('divisions')->nullOnDelete();
            $table->foreign('proposed_division_id', 'promotion_details_ibfk_3')
                ->references('id')->on('divisions')->nullOnDelete();
        });
    }

    public function down(): void
    {
        throw new \LogicException('DRAFT core schema migrations are forward-only.');
    }
};
