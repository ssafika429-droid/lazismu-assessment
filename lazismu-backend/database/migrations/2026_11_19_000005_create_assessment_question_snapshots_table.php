<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assessment_question_snapshots', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->id();
            $table->unsignedBigInteger('assessment_id');
            $table->unsignedBigInteger('configuration_id');
            $table->unsignedBigInteger('configuration_item_id');
            $table->unsignedBigInteger('question_version_id');
            $table->text('prompt_snapshot');
            $table->string('response_type_snapshot', 10)->collation('utf8mb4_bin');
            $table->boolean('is_required_snapshot');
            $table->unsignedInteger('display_order_snapshot');
            $table->decimal('question_scale_min_snapshot', 5, 2)->nullable();
            $table->decimal('question_scale_max_snapshot', 5, 2)->nullable();
            $table->unsignedBigInteger('indicator_id')->nullable();
            $table->string('indicator_code_snapshot', 30)->nullable();
            $table->string('indicator_name_snapshot', 200)->nullable();
            $table->decimal('indicator_scale_min_snapshot', 5, 2)->nullable();
            $table->decimal('indicator_scale_max_snapshot', 5, 2)->nullable();
            $table->decimal('indicator_weight_snapshot', 5, 2)->nullable();
            $table->dateTime('created_at', 6);

            $table->unique(['assessment_id', 'configuration_item_id'], 'uq_aqs_assessment_item');
            $table->unique(['id', 'response_type_snapshot'], 'uq_aqs_id_response');
            $table->index(['assessment_id', 'display_order_snapshot', 'id'], 'ix_aqs_assessment_order');
            $table->index(['assessment_id', 'indicator_id'], 'ix_aqs_assessment_indicator');
            $table->index(
                ['configuration_item_id', 'configuration_id', 'question_version_id'],
                'ix_aqs_item_config_version',
            );
            $table->index(['configuration_item_id', 'indicator_id'], 'ix_aqs_item_indicator');
            $table->index(['question_version_id', 'response_type_snapshot'], 'ix_aqs_version_response');
            $table->foreign('assessment_id', 'fk_aqs_assessment')
                ->references('id')
                ->on('assessments')
                ->restrictOnDelete();
            $table->foreign(
                ['configuration_item_id', 'configuration_id', 'question_version_id'],
                'fk_aqs_item_config_version',
            )
                ->references(['id', 'configuration_id', 'question_version_id'])
                ->on('question_bank_configuration_items')
                ->restrictOnDelete();
            $table->foreign(['configuration_item_id', 'indicator_id'], 'fk_aqs_item_indicator')
                ->references(['id', 'indicator_id'])
                ->on('question_bank_configuration_items')
                ->restrictOnDelete();
            $table->foreign(
                ['question_version_id', 'response_type_snapshot'],
                'fk_aqs_version_response',
            )
                ->references(['id', 'response_type'])
                ->on('question_versions')
                ->restrictOnDelete();
        });

        DB::statement(
            "ALTER TABLE `assessment_question_snapshots`
             ADD CONSTRAINT `ck_aqs_required` CHECK (`is_required_snapshot` IN (0, 1)),
             ADD CONSTRAINT `ck_aqs_order` CHECK (`display_order_snapshot` >= 1),
             ADD CONSTRAINT `ck_aqs_snapshot_shape` CHECK (
                 (
                    `response_type_snapshot` = 'SCORE'
                    AND `question_scale_min_snapshot` IS NOT NULL
                    AND `question_scale_max_snapshot` IS NOT NULL
                    AND `question_scale_min_snapshot` >= 0
                    AND `question_scale_max_snapshot` > 0
                    AND `question_scale_min_snapshot` < `question_scale_max_snapshot`
                    AND `indicator_id` IS NOT NULL
                    AND `indicator_code_snapshot` IS NOT NULL
                    AND `indicator_name_snapshot` IS NOT NULL
                    AND `indicator_scale_min_snapshot` IS NOT NULL
                    AND `indicator_scale_max_snapshot` IS NOT NULL
                    AND `indicator_scale_min_snapshot` >= 0
                    AND `indicator_scale_max_snapshot` > 0
                    AND `indicator_weight_snapshot` IS NOT NULL
                    AND `indicator_scale_min_snapshot` < `indicator_scale_max_snapshot`
                 )
                 OR
                 (
                    `response_type_snapshot` = 'TEXT'
                    AND `question_scale_min_snapshot` IS NULL
                    AND `question_scale_max_snapshot` IS NULL
                    AND (
                        `indicator_id` IS NULL
                        AND `indicator_code_snapshot` IS NULL
                        AND `indicator_name_snapshot` IS NULL
                        AND `indicator_scale_min_snapshot` IS NULL
                        AND `indicator_scale_max_snapshot` IS NULL
                        AND `indicator_weight_snapshot` IS NULL
                        OR
                        `indicator_id` IS NOT NULL
                        AND `indicator_code_snapshot` IS NOT NULL
                        AND `indicator_name_snapshot` IS NOT NULL
                        AND `indicator_scale_min_snapshot` IS NOT NULL
                        AND `indicator_scale_max_snapshot` IS NOT NULL
                        AND `indicator_scale_min_snapshot` >= 0
                        AND `indicator_scale_max_snapshot` > 0
                        AND `indicator_weight_snapshot` IS NOT NULL
                        AND `indicator_scale_min_snapshot` < `indicator_scale_max_snapshot`
                    )
                 )
             )"
        );
    }

    public function down(): void
    {
        $this->assertQuestionBankTablesAreEmpty();
        Schema::dropIfExists('assessment_question_snapshots');
    }

    private function assertQuestionBankTablesAreEmpty(): void
    {
        foreach ([
            'questions',
            'question_versions',
            'question_bank_configurations',
            'question_bank_configuration_items',
            'assessment_question_snapshots',
            'assessment_answers',
        ] as $table) {
            if (Schema::hasTable($table) && DB::table($table)->exists()) {
                throw new LogicException("Cannot roll back Question Bank tables: [{$table}] contains data.");
            }
        }
    }
};
