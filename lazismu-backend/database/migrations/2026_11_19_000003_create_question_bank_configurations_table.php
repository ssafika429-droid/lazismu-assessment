<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('question_bank_configurations', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->id();
            $table->unsignedBigInteger('assessment_type_id');
            $table->unsignedInteger('version_number');
            $table->string('status', 12)->collation('utf8mb4_bin');
            $table->dateTime('published_at', 6)->nullable();
            $table->unsignedBigInteger('created_by');
            $table->dateTime('created_at', 6);
            $table->dateTime('updated_at', 6);
            $table->unsignedBigInteger('published_for_type_id')
                ->nullable()
                ->virtualAs("IF(`status` = 'PUBLISHED', `assessment_type_id`, NULL)");

            $table->unique(['assessment_type_id', 'version_number'], 'uq_qbc_type_version');
            $table->unique('published_for_type_id', 'uq_qbc_published_type');
            $table->index(['assessment_type_id', 'status'], 'ix_qbc_type_status');
            $table->index('created_by', 'ix_qbc_created_by');
            $table->foreign('assessment_type_id', 'fk_qbc_type')
                ->references('id')
                ->on('assessment_types')
                ->restrictOnDelete();
            $table->foreign('created_by', 'fk_qbc_created_by')
                ->references('id')
                ->on('users')
                ->restrictOnDelete();
        });

        DB::statement(
            "ALTER TABLE `question_bank_configurations`
             ADD CONSTRAINT `ck_qbc_status`
             CHECK (`status` IN ('DRAFT', 'PUBLISHED', 'SUPERSEDED'))"
        );
    }

    public function down(): void
    {
        $this->assertQuestionBankTablesAreEmpty();
        Schema::dropIfExists('question_bank_configurations');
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
