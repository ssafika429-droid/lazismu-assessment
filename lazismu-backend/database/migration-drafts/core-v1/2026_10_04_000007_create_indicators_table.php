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
        Schema::create('indicators', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';
            $table->id();
            $table->string('indicator_code', 30);
            $table->unsignedBigInteger('assessment_type_id');
            $table->string('name', 200);
            $table->text('description')->nullable();
            $table->decimal('weight', 5, 2);
            $table->decimal('scale_min', 5, 2)->default('1.00');
            $table->decimal('scale_max', 5, 2)->default('10.00');
            $table->integer('display_order')->default(1);
            $table->boolean('is_active')->default(1);
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent()->useCurrentOnUpdate();

            $table->unique('indicator_code', 'indicator_code');
            $table->index('assessment_type_id', 'assessment_type_id');
            $table->index('created_by', 'created_by');
            $table->foreign('assessment_type_id', 'indicators_ibfk_1')
                ->references('id')->on('assessment_types')->restrictOnDelete();
            $table->foreign('created_by', 'indicators_ibfk_2')
                ->references('id')->on('users')->nullOnDelete();
        });

        DB::statement(
            "ALTER TABLE `indicators`
             ADD CONSTRAINT `indicators_weight_check`
                 CHECK (`weight` BETWEEN 0.00 AND 100.00),
             ADD CONSTRAINT `indicators_scale_check`
                 CHECK (`scale_min` < `scale_max`),
             ADD CONSTRAINT `indicators_display_order_check`
                 CHECK (`display_order` >= 1)"
        );
    }

    public function down(): void
    {
        throw new \LogicException('DRAFT core schema migrations are forward-only.');
    }
};
