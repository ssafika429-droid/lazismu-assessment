<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('questions', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->id();
            $table->dateTime('archived_at', 6)->nullable();
            $table->unsignedBigInteger('created_by');
            $table->dateTime('created_at', 6);
            $table->dateTime('updated_at', 6);

            $table->index('created_by', 'ix_q_created_by');
            $table->foreign('created_by', 'fk_q_created_by')
                ->references('id')
                ->on('users')
                ->restrictOnDelete();
        });
    }

    public function down(): void
    {
        $this->assertQuestionBankTablesAreEmpty();
        Schema::dropIfExists('questions');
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
