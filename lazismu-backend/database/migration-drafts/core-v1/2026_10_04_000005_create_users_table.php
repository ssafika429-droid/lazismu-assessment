<?php

// DRAFT — NOT APPROVED. Keep outside database/migrations.

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';
            $table->id();
            $table->unsignedBigInteger('role_id');
            $table->string('username', 100);
            $table->string('password', 255);
            $table->string('name', 150);
            $table->string('email', 150)->nullable()->default(null);
            $table->unsignedBigInteger('division_id')->nullable()->default(null);
            $table->string('avatar', 10)->nullable()->default(null);
            $table->boolean('is_active')->nullable()->default(1);
            $table->timestamp('last_login_at')->nullable()->default(null);
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent()->useCurrentOnUpdate();

            $table->unique('username', 'username');
            $table->index('role_id', 'fk_users_role');
            $table->index('division_id', 'fk_users_division');
            $table->foreign('role_id', 'fk_users_role')
                ->references('id')->on('roles')->restrictOnDelete()->cascadeOnUpdate();
            $table->foreign('division_id', 'fk_users_division')
                ->references('id')->on('divisions')->nullOnDelete()->cascadeOnUpdate();
        });
    }

    public function down(): void
    {
        throw new \LogicException('DRAFT core schema migrations are forward-only.');
    }
};
