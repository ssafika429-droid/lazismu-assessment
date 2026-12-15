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
        Schema::create('notifications', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('assessment_id')->nullable();
            $table->string('type', 50);
            $table->string('title', 255);
            $table->text('message');
            $table->boolean('is_read')->default(0);
            $table->timestamp('read_at')->nullable()->default(null);
            $table->timestamp('created_at')->nullable()->useCurrent();

            $table->index(['user_id', 'is_read', 'created_at'], 'notifications_user_unread_created_index');
            $table->index('assessment_id', 'assessment_id');
            $table->foreign('user_id', 'notifications_ibfk_1')
                ->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('assessment_id', 'notifications_ibfk_2')
                ->references('id')->on('assessments')->nullOnDelete();
        });

        DB::statement(
            "ALTER TABLE `notifications`
             ADD CONSTRAINT `notifications_read_state_check`
             CHECK (
                 (`is_read` = 0 AND `read_at` IS NULL)
                 OR (`is_read` = 1 AND `read_at` IS NOT NULL)
             )"
        );
    }

    public function down(): void
    {
        throw new \LogicException('DRAFT core schema migrations are forward-only.');
    }
};
