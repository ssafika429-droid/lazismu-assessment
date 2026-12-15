<?php

namespace Tests\Feature\Api;

use App\Models\AssessmentType;
use App\Services\QuestionBank\QuestionBankIndicatorService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class IndicatorApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();

        Schema::connection('sqlite')->table('indicators', function (Blueprint $table): void {
            $table->text('description')->nullable();
            $table->unsignedInteger('display_order')->default(1);
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();
            $table->unique('indicator_code');
        });

        $this->createQuestionBankAssessmentSchema();
    }

    public function test_indicator_api_requires_authentication(): void
    {
        $this->getJson('/api/indicators')->assertUnauthorized();
    }

    public function test_sda_can_list_active_indicators_filtered_by_assessment_type(): void
    {
        $actor = $this->createActor();
        $recruitmentType = $this->createTypeWithCode('REKRUTMEN');
        $contractType = $this->createTypeWithCode('STUDI_KONTRAK');
        $firstId = $this->createIndicator($recruitmentType, 'IND-001', 1);
        $secondId = $this->createIndicator($recruitmentType, 'IND-002', 2);
        $this->createIndicator($contractType, 'IND-003', 1);
        $inactiveId = $this->createIndicator($recruitmentType, 'IND-004', 3, false);

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/indicators?assessment_type=REKRUTMEN')
            ->assertOk()
            ->assertJsonPath('message', 'Daftar indikator berhasil diambil.')
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $firstId)
            ->assertJsonPath('data.0.assessment_type.code', 'REKRUTMEN')
            ->assertJsonPath('data.0.scale_min', '1.00')
            ->assertJsonPath('data.1.id', $secondId)
            ->assertJsonMissing(['id' => $inactiveId]);
    }

    public function test_indicator_type_filter_rejects_unknown_assessment_type(): void
    {
        $this->actingAs($this->createActor(), 'sanctum')
            ->getJson('/api/indicators?assessment_type=PROMOSI_DIREKTUR')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment_type');
    }

    public function test_only_sda_can_read_or_manage_indicators(): void
    {
        $indicatorCount = DB::table('indicators')->count();

        foreach (['kadiv', 'manager'] as $role) {
            $actor = $this->createActor($role);

            $this->actingAs($actor, 'sanctum')
                ->getJson('/api/indicators')
                ->assertForbidden();

            $this->actingAs($actor, 'sanctum')
                ->postJson('/api/indicators', $this->validIndicatorData('REKRUTMEN'))
                ->assertForbidden();
        }

        $this->assertSame($indicatorCount, DB::table('indicators')->count());
    }

    public function test_non_sda_roles_cannot_update_or_delete_indicators(): void
    {
        $type = $this->createTypeWithCode('REKRUTMEN');
        $indicatorId = $this->createIndicator($type, 'IND-ROLE-BOUNDARY', 1);

        foreach (['kadiv', 'manager'] as $role) {
            $actor = $this->createActor($role);

            $this->actingAs($actor, 'sanctum')
                ->putJson('/api/indicators/'.$indicatorId, ['name' => 'Unauthorized update'])
                ->assertForbidden();

            $this->actingAs($actor, 'sanctum')
                ->deleteJson('/api/indicators/'.$indicatorId)
                ->assertForbidden();
        }

        $this->assertDatabaseHas('indicators', [
            'id' => $indicatorId,
            'name' => 'Indicator IND-ROLE-BOUNDARY',
            'is_active' => true,
        ]);
    }

    public function test_sda_can_create_indicator_using_assessment_type_code(): void
    {
        $actor = $this->createActor();
        $type = $this->createTypeWithCode('REKRUTMEN');
        $this->createIndicator($type, 'IND-010', 4);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/indicators', $this->validIndicatorData('REKRUTMEN'))
            ->assertCreated()
            ->assertJsonPath('message', 'Indikator berhasil ditambahkan.')
            ->assertJsonPath('data.indicator_code', 'IND-NEW')
            ->assertJsonPath('data.assessment_type.code', 'REKRUTMEN')
            ->assertJsonPath('data.display_order', 5)
            ->assertJsonPath('data.is_active', true);

        $this->assertDatabaseHas('indicators', [
            'indicator_code' => 'IND-NEW',
            'assessment_type_id' => $type->id,
            'created_by' => $actor->id,
            'scale_min' => 1,
            'scale_max' => 10,
        ]);
    }

    public function test_indicator_creation_validates_code_weight_and_scale(): void
    {
        $actor = $this->createActor();
        $type = $this->createTypeWithCode('REKRUTMEN');
        $this->createIndicator($type, 'IND-DUPLICATE', 1);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/indicators', [
                ...$this->validIndicatorData('REKRUTMEN'),
                'indicator_code' => 'IND-DUPLICATE',
                'weight' => 100.01,
                'scale_min' => 10,
                'scale_max' => 1,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['indicator_code', 'weight', 'scale_max']);

        foreach ([
            [['scale_min' => -1], 'scale_min'],
            [['scale_max' => 0], 'scale_max'],
            [['scale_max' => -1], 'scale_max'],
        ] as [$scaleOverrides, $errorField]) {
            $this->actingAs($actor, 'sanctum')
                ->postJson('/api/indicators', [
                    ...$this->validIndicatorData('REKRUTMEN'),
                    ...$scaleOverrides,
                ])
                ->assertUnprocessable()
                ->assertJsonValidationErrors($errorField);
        }
    }

    public function test_sda_can_update_and_deactivate_indicator_without_deleting_history(): void
    {
        $actor = $this->createActor();
        $type = $this->createTypeWithCode('PROMOSI_KADIV');
        $indicatorId = $this->createIndicator($type, 'IND-UPDATE', 1);

        $this->actingAs($actor, 'sanctum')
            ->putJson('/api/indicators/'.$indicatorId, [
                'name' => 'Updated indicator',
                'description' => 'Updated description',
                'weight' => 20,
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Updated indicator')
            ->assertJsonPath('data.assessment_type.code', 'PROMOSI_KADIV');

        $this->actingAs($actor, 'sanctum')
            ->deleteJson('/api/indicators/'.$indicatorId)
            ->assertOk()
            ->assertJsonPath('message', 'Indikator berhasil dinonaktifkan. Riwayat asesmen tetap dipertahankan.');

        $this->assertDatabaseHas('indicators', [
            'id' => $indicatorId,
            'name' => 'Updated indicator',
            'is_active' => false,
        ]);

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/indicators?assessment_type=PROMOSI_KADIV')
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_published_configuration_blocks_new_active_indicator(): void
    {
        $actor = $this->createActor();
        $type = $this->createTypeWithCode('REKRUTMEN');
        $this->createPublishedQuestionBankConfiguration($type, $actor);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/indicators', $this->validIndicatorData('REKRUTMEN'))
            ->assertStatus(409);

        $this->assertDatabaseMissing('indicators', ['indicator_code' => 'IND-NEW']);
    }

    public function test_indicator_mutations_cannot_invalidate_published_configuration(): void
    {
        $actor = $this->createActor();
        $type = $this->createTypeWithCode('REKRUTMEN');
        $configuration = $this->createPublishedQuestionBankConfiguration($type, $actor);
        $indicatorIds = $configuration['indicator_ids'];

        $this->actingAs($actor, 'sanctum')
            ->putJson('/api/indicators/'.$indicatorIds[0], [
                'name' => 'Changed indicator',
                'description' => 'Changed description',
                'weight' => 30,
            ])
            ->assertStatus(409);

        $this->actingAs($actor, 'sanctum')
            ->deleteJson('/api/indicators/'.$indicatorIds[0])
            ->assertStatus(409);

        $this->assertDatabaseHas('indicators', [
            'id' => $indicatorIds[0],
            'weight' => 25,
            'is_active' => true,
        ]);
    }

    public function test_indicator_update_rejects_invalid_weight_and_scale(): void
    {
        $actor = $this->createActor();
        $type = $this->createTypeWithCode('STUDI_KONTRAK');
        $indicatorId = $this->createIndicator($type, 'IND-INVALID', 1);

        $this->actingAs($actor, 'sanctum')
            ->putJson('/api/indicators/'.$indicatorId, [
                'name' => 'Invalid update',
                'description' => null,
                'weight' => -1,
                'scale_min' => 10,
                'scale_max' => 2,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['weight', 'scale_max']);

        foreach ([
            [['scale_min' => -1, 'scale_max' => 10], 'scale_min'],
            [['scale_min' => 1, 'scale_max' => 0], 'scale_max'],
            [['scale_min' => 0, 'scale_max' => -1], 'scale_max'],
        ] as [$scaleOverrides, $errorField]) {
            $this->actingAs($actor, 'sanctum')
                ->putJson('/api/indicators/'.$indicatorId, [
                    'name' => 'Invalid scale update',
                    'description' => null,
                    'weight' => 25,
                    ...$scaleOverrides,
                ])
                ->assertUnprocessable()
                ->assertJsonValidationErrors($errorField);
        }
    }

    public function test_indicator_service_rejects_negative_minimum_and_nonpositive_maximum(): void
    {
        $actor = $this->createActor();
        $this->createTypeWithCode('REKRUTMEN');
        $service = app(QuestionBankIndicatorService::class);

        foreach ([
            ['scale_min' => '-1.00', 'scale_max' => '10.00'],
            ['scale_min' => '0.00', 'scale_max' => '0.00'],
            ['scale_min' => '0.00', 'scale_max' => '-1.00'],
        ] as $index => $scale) {
            try {
                $service->create($actor, [
                    'indicator_code' => 'IND-SERVICE-'.$index,
                    'assessment_type' => 'REKRUTMEN',
                    'name' => 'Invalid scale',
                    'weight' => '100.00',
                    ...$scale,
                ]);
                $this->fail('Invalid scales must be rejected by the indicator service.');
            } catch (ValidationException) {
            }
        }

        $this->assertDatabaseCount('indicators', 0);
    }

    private function createTypeWithCode(string $code): AssessmentType
    {
        $id = DB::table('assessment_types')->insertGetId([
            'code' => $code,
            'name' => $code,
            'is_active' => true,
            'created_at' => now(),
        ]);

        return AssessmentType::query()->findOrFail($id);
    }

    private function createIndicator(
        AssessmentType $type,
        string $code,
        int $order,
        bool $active = true,
    ): int {
        return (int) DB::table('indicators')->insertGetId([
            'indicator_code' => $code,
            'assessment_type_id' => $type->id,
            'name' => 'Indicator '.$code,
            'description' => 'Description '.$code,
            'weight' => 25,
            'scale_min' => 1,
            'scale_max' => 10,
            'display_order' => $order,
            'is_active' => $active,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validIndicatorData(string $assessmentType): array
    {
        return [
            'indicator_code' => 'IND-NEW',
            'assessment_type' => $assessmentType,
            'name' => 'New indicator',
            'description' => 'Description for new indicator',
            'weight' => 25,
            'scale_min' => 1,
            'scale_max' => 10,
        ];
    }
}
