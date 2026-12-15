<?php

// DRAFT — NOT APPROVED. Keep outside database/migrations.

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employees', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_ci';
            $table->id();
            $table->string('employee_code', 30);
            $table->string('name', 150);
            $table->string('position', 150);
            $table->unsignedBigInteger('division_id');
            $table->string('status', 50);
            $table->date('start_date')->nullable();
            $table->string('phone', 30)->nullable();
            $table->string('email', 150)->nullable();
            $table->string('education', 255)->nullable();
            $table->enum('gender', ['Laki-laki', 'Perempuan'])->nullable();
            $table->text('notes')->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent()->useCurrentOnUpdate();

            $table->unique('employee_code', 'employee_code');
            $table->index('division_id', 'fk_employee_division');
            $table->index('created_by', 'fk_employee_creator');
            $table->foreign('created_by', 'fk_employee_creator')
                ->references('id')->on('users')->nullOnDelete()->cascadeOnUpdate();
            $table->foreign('division_id', 'fk_employee_division')
                ->references('id')->on('divisions')->restrictOnDelete()->cascadeOnUpdate();
        });
    }

    public function down(): void
    {
        throw new \LogicException('DRAFT core schema migrations are forward-only.');
    }
};
