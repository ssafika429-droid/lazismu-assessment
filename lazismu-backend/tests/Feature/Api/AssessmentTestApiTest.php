<?php

namespace Tests\Feature\Api;

use App\Models\Assessment;
use App\Models\AssessmentTest as AssessmentTestResult;
use App\Models\Employee;
use App\Models\User;
use App\Services\Assessment\AssessmentScoringService;
use Illuminate\Support\Facades\DB;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class AssessmentTestApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_unauthenticated_request_receives_401_for_test_read_and_write(): void
    {
        $this->getJson('/api/assessments/1/test')->assertUnauthorized();
        $this->putJson('/api/assessments/1/test', $this->validPayload())->assertUnauthorized();
        $this->patchJson('/api/assessments/1/test', ['disc_result' => 'Updated'])->assertUnauthorized();
    }

    public function test_sda_gets_null_without_creating_a_test_record(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/test')
            ->assertOk()
            ->assertJsonPath('message', 'Data tes asesmen berhasil diambil.')
            ->assertJsonPath('data', null);

        $this->assertDatabaseCount('assessment_tests', 0);
    }

    public function test_sda_can_read_an_existing_test_without_internal_fields(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $tests = $this->createTestResult($assessment, ['disc_result' => 'Dominance.']);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/test')
            ->assertOk()
            ->assertJsonPath('data.disc_result', 'Dominance.')
            ->assertJsonMissingPath('data.id')
            ->assertJsonMissingPath('data.assessment_id')
            ->assertJsonPath('data.updated_at', $tests->updated_at?->toISOString());
    }

    public function test_kadiv_can_read_tests_within_their_division_only(): void
    {
        $divisionId = $this->createDivision();
        $kadiv = $this->createActor('kadiv', true, $divisionId);
        $sda = $this->createActor();
        $inScope = $this->createAssessmentFor($sda, $this->createEmployee($divisionId));
        $outOfScope = $this->createAssessmentFor($sda, $this->createEmployee($this->createDivision()));
        $this->createTestResult($inScope);
        $this->createTestResult($outOfScope);

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/assessments/'.$inScope->id.'/test')
            ->assertOk();

        $this->getJson('/api/assessments/'.$outOfScope->id.'/test')->assertNotFound();
    }

    public function test_manager_cannot_read_or_write_tests(): void
    {
        $manager = $this->createActor('manager');
        $assessment = $this->createAssessmentFor($this->createActor());
        $this->createTestResult($assessment, ['disc_result' => 'Existing DISC result.']);

        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/test')
            ->assertForbidden();

        $this->putJson('/api/assessments/'.$assessment->id.'/test', $this->validPayload())
            ->assertForbidden();
    }

    public function test_sda_put_creates_then_updates_one_test_record(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/test', $this->validPayload())
            ->assertOk()
            ->assertJsonPath('message', 'Data tes asesmen berhasil disimpan.')
            ->assertJsonPath('data.disc_result', 'Dominance.');

        $testId = (int) DB::table('assessment_tests')
            ->where('assessment_id', $assessment->id)
            ->value('id');

        $updatedPayload = [...$this->validPayload(), 'disc_result' => 'Conscientiousness.'];

        $this->putJson('/api/assessments/'.$assessment->id.'/test', $updatedPayload)
            ->assertOk()
            ->assertJsonPath('data.disc_result', 'Conscientiousness.');

        $this->assertDatabaseCount('assessment_tests', 1);
        $this->assertDatabaseHas('assessment_tests', [
            'id' => $testId,
            'assessment_id' => $assessment->id,
            'disc_result' => 'Conscientiousness.',
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'table_name' => 'assessment_tests',
            'record_id' => $testId,
            'action' => 'UPDATE',
        ]);
    }

    public function test_sda_patch_changes_only_supplied_test_fields(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $tests = $this->createTestResult($assessment, [
            'disc_result' => 'Existing DISC.',
            'aik_result' => 'Existing AIK.',
        ]);

        $this->actingAs($sda, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/test', [
                'disc_result' => 'Updated DISC.',
            ])
            ->assertOk()
            ->assertJsonPath('data.disc_result', 'Updated DISC.')
            ->assertJsonPath('data.aik_result', 'Existing AIK.');

        $this->assertDatabaseCount('assessment_tests', 1);
        $this->assertDatabaseHas('assessment_tests', [
            'id' => $tests->id,
            'disc_result' => 'Updated DISC.',
            'aik_result' => 'Existing AIK.',
        ]);
    }

    public function test_test_payload_validation_rejects_missing_and_non_string_values(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/test', ['disc_result' => []])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['disc_result', 'kreaplin_result', 'cognitive_result']);

        $this->patchJson('/api/assessments/'.$assessment->id.'/test', ['disc_result' => []])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('disc_result');

        $this->patchJson('/api/assessments/'.$assessment->id.'/test', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('tests');

        $this->assertDatabaseCount('assessment_tests', 0);
    }

    public function test_test_write_is_rejected_when_assessment_status_is_not_editable(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00');
        $assessment = $this->createAssessment($sda, $type);
        app(AssessmentScoringService::class)->recordScore($sda, $assessment->id, $indicatorId, '8.00');
        $this->submitAssessmentThroughWorkflow($sda, $assessment);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/test', $this->validPayload())
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment');

        $this->assertDatabaseCount('assessment_tests', 0);
    }

    public function test_kadiv_receives_403_when_writing_test_results(): void
    {
        $kadiv = $this->createActor('kadiv');
        $assessment = $this->createAssessmentFor($this->createActor());

        $this->actingAs($kadiv, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/test', ['disc_result' => 'No access.'])
            ->assertForbidden();
    }

    /**
     * @return array<string, string>
     */
    private function validPayload(): array
    {
        return [
            'disc_result' => 'Dominance.',
            'kreaplin_result' => 'Teliti dan konsisten.',
            'aik_result' => 'Pengetahuan AIK.',
            'cognitive_result' => 'Hasil kognitif.',
        ];
    }

    private function createAssessmentFor(User $actor, ?Employee $employee = null): Assessment
    {
        return $this->createAssessment($actor, $this->createType(), $employee);
    }

    /**
     * @param  array<string, string|null>  $attributes
     */
    private function createTestResult(Assessment $assessment, array $attributes = []): AssessmentTestResult
    {
        return AssessmentTestResult::query()->create([
            'assessment_id' => $assessment->id,
            ...$attributes,
        ]);
    }
}
