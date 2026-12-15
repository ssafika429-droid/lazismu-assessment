<?php

// DRAFT — NOT APPROVED. Keep outside database/migrations.

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assessment_interviews', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';
            $table->id();
            $table->unsignedBigInteger('assessment_id');
            $table->text('commitment')->nullable();
            $table->text('self_description')->nullable();
            $table->text('achievements')->nullable();
            $table->text('problem_solving')->nullable();
            $table->text('family_relations')->nullable();
            $table->text('teamwork')->nullable();
            $table->text('positive_traits')->nullable();
            $table->text('negative_traits')->nullable();
            $table->text('work_initiative')->nullable();
            $table->text('aik_knowledge')->nullable();
            $table->text('zakat_institutions')->nullable();
            $table->text('philanthropy_knowledge')->nullable();
            $table->text('lazismu_knowledge')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent()->useCurrentOnUpdate();

            $table->unique('assessment_id', 'unique_assessment_interview');
            $table->foreign('assessment_id', 'assessment_interviews_ibfk_1')
                ->references('id')->on('assessments')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        throw new \LogicException('DRAFT core schema migrations are forward-only.');
    }
};
