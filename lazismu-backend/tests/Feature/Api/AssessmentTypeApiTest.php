<?php

namespace Tests\Feature\Api;

use Illuminate\Support\Facades\DB;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class AssessmentTypeApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
    }

    public function test_assessment_types_require_authentication(): void
    {
        $this->getJson('/api/assessment-types')->assertUnauthorized();
    }

    public function test_sda_receives_active_supported_types_with_database_ids(): void
    {
        DB::table('assessment_types')->insert([
            [
                'id' => 17,
                'code' => 'REKRUTMEN',
                'name' => 'Rekrutmen',
                'is_active' => true,
                'created_at' => now(),
            ],
            [
                'id' => 23,
                'code' => 'STUDI_KONTRAK',
                'name' => 'Studi Kontrak',
                'is_active' => false,
                'created_at' => now(),
            ],
            [
                'id' => 31,
                'code' => 'UNSUPPORTED',
                'name' => 'Unsupported',
                'is_active' => true,
                'created_at' => now(),
            ],
        ]);

        $this->actingAs($this->createActor(), 'sanctum')
            ->getJson('/api/assessment-types')
            ->assertOk()
            ->assertExactJson([
                'data' => [
                    [
                        'id' => 17,
                        'code' => 'REKRUTMEN',
                        'name' => 'Rekrutmen',
                    ],
                ],
            ]);
    }

    public function test_only_sda_can_list_assessment_types(): void
    {
        foreach (['kadiv', 'manager'] as $role) {
            $this->actingAs($this->createActor($role), 'sanctum')
                ->getJson('/api/assessment-types')
                ->assertForbidden();
        }
    }
}
