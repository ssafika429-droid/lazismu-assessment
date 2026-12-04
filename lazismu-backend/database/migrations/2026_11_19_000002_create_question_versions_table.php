<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('question_versions', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->id();
            $table->unsignedBigInteger('question_id');
            $table->unsignedInteger('version_number');
            $table->text('prompt');
            $table->string('response_type', 10)->collation('utf8mb4_bin');
            $table->decimal('scale_min', 5, 2)->nullable();
            $table->decimal('scale_max', 5, 2)->nullable();
            $table->unsignedBigInteger('created_by');
            $table->dateTime('created_at', 6);

            $table->unique(['question_id', 'version_number'], 'uq_qv_question_ver');
            $table->unique(['id', 'question_id'], 'uq_qv_id_question');
            $table->unique(['id', 'response_type'], 'uq_qv_id_response');
            $table->index(['question_id', 'created_at'], 'ix_qv_question_created');
            $table->index('created_by', 'ix_qv_created_by');
            $table->foreign('question_id', 'fk_qv_question')
                ->references('id')
                ->on('questions')
                ->restrictOnDelete();
            $table->foreign('created_by', 'fk_qv_created_by')
                ->references('id')
                ->on('users')
                ->restrictOnDelete();
        });

        DB::statement(
            "ALTER TABLE `question_versions`
             ADD CONSTRAINT `ck_qv_version` CHECK (`version_number` >= 1),
             ADD CONSTRAINT `ck_qv_response_scale` CHECK (
                 (`response_type` = 'SCORE'
                    AND `scale_min` IS NOT NULL
                    AND `scale_max` IS NOT NULL
                    AND `scale_min` >= 0
                    AND `scale_max` > 0
                    AND `scale_min` < `scale_max`)
                 OR
                 (`response_type` = 'TEXT'
                    AND `scale_min` IS NULL
                    AND `scale_max` IS NULL)
             )"
        );
    }

    public function down(): void
    {
        $this->assertQuestionBankTablesAreEmpty();
        Schema::dropIfExists('question_versions');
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
