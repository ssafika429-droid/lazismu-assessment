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
        Schema::create('assessment_scores', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';
            $table->id();
            $table->unsignedBigInteger('assessment_id');
            $table->unsignedBigInteger('indicator_id');
            $table->decimal('score', 5, 2);
            $table->decimal('weight_snapshot', 5, 2);
            $table->decimal('scale_min_snapshot', 5, 2);
            $table->decimal('scale_max_snapshot', 5, 2);
            $table->decimal('weighted_score', 10, 4);
            $table->text('notes')->nullable();
            $table->unsignedBigInteger('scored_by');
            $table->timestamp('scored_at')->nullable()->useCurrent();

            $table->unique(['assessment_id', 'indicator_id'], 'unique_assessment_indicator');
            $table->index('indicator_id', 'indicator_id');
            $table->index('scored_by', 'scored_by');
            $table->foreign('assessment_id', 'assessment_scores_ibfk_1')
                ->references('id')->on('assessments')->cascadeOnDelete();
            $table->foreign('indicator_id', 'assessment_scores_ibfk_2')
                ->references('id')->on('indicators')->restrictOnDelete();
            $table->foreign('scored_by', 'assessment_scores_ibfk_3')
                ->references('id')->on('users')->restrictOnDelete();
        });

        DB::statement(
            "ALTER TABLE `assessment_scores`
             ADD CONSTRAINT `assessment_scores_snapshot_check`
             CHECK (
                 `weight_snapshot` BETWEEN 0.00 AND 100.00
                 AND `scale_min_snapshot` < `scale_max_snapshot`
                 AND `score` BETWEEN `scale_min_snapshot` AND `scale_max_snapshot`
                 AND `weighted_score` = ROUND(
                     `score` / `scale_max_snapshot` * `weight_snapshot`,
                     4
                 )
             )"
        );
    }

    public function down(): void
    {
        throw new \LogicException('DRAFT core schema migrations are forward-only.');
    }
};
