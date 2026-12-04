<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assessment_answers', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->id();
            $table->unsignedBigInteger('snapshot_id');
            $table->string('response_type', 10)->collation('utf8mb4_bin');
            $table->decimal('score_value', 5, 2)->nullable();
            $table->text('text_value')->nullable();
            $table->dateTime('created_at', 6);
            $table->dateTime('updated_at', 6);

            $table->unique('snapshot_id', 'uq_aa_snapshot');
            $table->index(['snapshot_id', 'response_type'], 'ix_aa_snapshot_response');
            $table->foreign(['snapshot_id', 'response_type'], 'fk_aa_snapshot_response')
                ->references(['id', 'response_type_snapshot'])
                ->on('assessment_question_snapshots')
                ->restrictOnDelete();
        });

        DB::statement(
            "ALTER TABLE `assessment_answers`
             ADD CONSTRAINT `ck_aa_shape` CHECK (
                 (
                    `response_type` = 'SCORE'
                    AND `score_value` IS NOT NULL
                    AND `score_value` >= 0
                    AND `text_value` IS NULL
                 )
                 OR
                 (
                    `response_type` = 'TEXT'
                    AND `score_value` IS NULL
                    AND `text_value` IS NOT NULL
                 )
             )"
        );
    }

    public function down(): void
    {
        $this->assertQuestionBankTablesAreEmpty();
        Schema::dropIfExists('assessment_answers');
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
