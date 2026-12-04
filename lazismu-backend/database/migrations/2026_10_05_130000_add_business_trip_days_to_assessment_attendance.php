<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('assessment_attendance', 'business_trip_days')) {
            return;
        }

        Schema::table('assessment_attendance', function (Blueprint $table): void {
            $table->unsignedInteger('business_trip_days')->default(0)->after('sick');
        });
    }

    public function down(): void
    {
        throw new LogicException('Removing business_trip_days would discard attendance data.');
    }
};
