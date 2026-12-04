<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('question_bank_configuration_items', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->id();
            $table->unsignedBigInteger('configuration_id');
            $table->unsignedBigInteger('question_id');
            $table->unsignedBigInteger('question_version_id');
            $table->unsignedBigInteger('indicator_id')->nullable();
            $table->boolean('is_required');
            $table->unsignedInteger('display_order');
            $table->dateTime('created_at', 6);
            $table->dateTime('updated_at', 6);

            $table->unique(['configuration_id', 'question_id'], 'uq_qbci_config_question');
            $table->unique(['id', 'configuration_id', 'question_version_id'], 'uq_qbci_id_config_qv');
            $table->unique(['id', 'indicator_id'], 'uq_qbci_id_indicator');
            $table->index(['configuration_id', 'display_order', 'id'], 'ix_qbci_config_order');
            $table->index(['question_version_id', 'question_id'], 'ix_qbci_qv_question');
            $table->index('indicator_id', 'ix_qbci_indicator');
            $table->foreign('configuration_id', 'fk_qbci_configuration')
                ->references('id')
                ->on('question_bank_configurations')
                ->restrictOnDelete();
            $table->foreign(['question_version_id', 'question_id'], 'fk_qbci_version_question')
                ->references(['id', 'question_id'])
                ->on('question_versions')
                ->restrictOnDelete();
            $table->foreign('indicator_id', 'fk_qbci_indicator')
                ->references('id')
                ->on('indicators')
                ->restrictOnDelete();
        });

        DB::statement(
            "ALTER TABLE `question_bank_configuration_items`
             ADD CONSTRAINT `ck_qbci_required` CHECK (`is_required` IN (0, 1)),
             ADD CONSTRAINT `ck_qbci_order` CHECK (`display_order` >= 1)"
        );
    }

    public function down(): void
    {
        $this->assertQuestionBankTablesAreEmpty();
        Schema::dropIfExists('question_bank_configuration_items');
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
