<?php

namespace Tests\Feature\Api;

use App\Models\Assessment;
use App\Models\AssessmentInterview;
use App\Models\Employee;
use App\Models\User;
use App\Services\Assessment\AssessmentScoringService;
use Illuminate\Support\Facades\DB;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class AssessmentInterviewApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_unauthenticated_request_receives_401_for_interview_read_and_write(): void
    {
        $this->getJson('/api/assessments/1/interview')->assertUnauthorized();
        $this->putJson('/api/assessments/1/interview', $this->validPayload())->assertUnauthorized();
        $this->patchJson('/api/assessments/1/interview', ['commitment' => 'Updated'])->assertUnauthorized();
    }

    public function test_sda_gets_null_without_creating_an_interview_record(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/interview')
            ->assertOk()
            ->assertJsonPath('message', 'Data wawancara asesmen berhasil diambil.')
            ->assertJsonPath('data', null);

        $this->assertDatabaseCount('assessment_interviews', 0);
    }

    public function test_sda_can_read_an_existing_interview_without_internal_fields(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $interview = $this->createInterview($assessment, ['commitment' => 'Komitmen kuat.']);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/interview')
            ->assertOk()
            ->assertJsonPath('data.commitment', 'Komitmen kuat.')
            ->assertJsonMissingPath('data.id')
            ->assertJsonMissingPath('data.assessment_id')
            ->assertJsonPath('data.updated_at', $interview->updated_at?->toISOString());
    }

    public function test_kadiv_can_read_interviews_within_their_division_only(): void
    {
        $divisionId = $this->createDivision();
        $kadiv = $this->createActor('kadiv', true, $divisionId);
        $sda = $this->createActor();
        $inScope = $this->createAssessmentFor($sda, $this->createEmployee($divisionId));
        $outOfScope = $this->createAssessmentFor($sda, $this->createEmployee($this->createDivision()));
        $this->createInterview($inScope, ['family_relations' => 'Kadiv-visible family field.']);
        $this->createInterview($outOfScope);

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/assessments/'.$inScope->id.'/interview')
            ->assertOk()
            ->assertJsonPath('data.family_relations', 'Kadiv-visible family field.');

        $this->getJson('/api/assessments/'.$outOfScope->id.'/interview')->assertNotFound();
    }

    public function test_manager_can_read_interviews_but_cannot_write_them(): void
    {
        $manager = $this->createActor('manager');
        $assessment = $this->createAssessmentFor($this->createActor());
        $this->createInterview($assessment, [
            'commitment' => 'Existing value.',
            'family_relations' => 'Manager-restricted family field.',
        ]);

        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/interview')
            ->assertOk()
            ->assertJsonPath('data.commitment', 'Existing value.')
            ->assertJsonMissingPath('data.family_relations');

        $this->putJson('/api/assessments/'.$assessment->id.'/interview', $this->validPayload())
            ->assertForbidden();
    }

    public function test_sda_put_creates_then_updates_one_interview_record(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/interview', $this->validPayload())
            ->assertOk()
            ->assertJsonPath('message', 'Data wawancara asesmen berhasil disimpan.')
            ->assertJsonPath('data.commitment', 'Komitmen awal.');

        $interviewId = (int) DB::table('assessment_interviews')
            ->where('assessment_id', $assessment->id)
            ->value('id');

        $updatedPayload = [...$this->validPayload(), 'commitment' => 'Komitmen diperbarui.'];

        $this->putJson('/api/assessments/'.$assessment->id.'/interview', $updatedPayload)
            ->assertOk()
            ->assertJsonPath('data.commitment', 'Komitmen diperbarui.');

        $this->assertDatabaseCount('assessment_interviews', 1);
        $this->assertDatabaseHas('assessment_interviews', [
            'id' => $interviewId,
            'assessment_id' => $assessment->id,
            'commitment' => 'Komitmen diperbarui.',
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'table_name' => 'assessment_interviews',
            'record_id' => $interviewId,
            'action' => 'UPDATE',
        ]);
    }

    public function test_sda_patch_changes_only_supplied_interview_fields(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $interview = $this->createInterview($assessment, [
            'commitment' => 'Existing commitment.',
            'self_description' => 'Existing description.',
        ]);

        $this->actingAs($sda, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/interview', [
                'commitment' => 'Updated commitment.',
            ])
            ->assertOk()
            ->assertJsonPath('data.commitment', 'Updated commitment.')
            ->assertJsonPath('data.self_description', 'Existing description.');

        $this->assertDatabaseCount('assessment_interviews', 1);
        $this->assertDatabaseHas('assessment_interviews', [
            'id' => $interview->id,
            'commitment' => 'Updated commitment.',
            'self_description' => 'Existing description.',
        ]);
    }

    public function test_interview_payload_validation_rejects_missing_and_non_string_values(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/interview', ['commitment' => []])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['commitment', 'self_description', 'lazismu_knowledge']);

        $this->patchJson('/api/assessments/'.$assessment->id.'/interview', ['commitment' => []])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('commitment');

        $this->patchJson('/api/assessments/'.$assessment->id.'/interview', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('interview');

        $this->assertDatabaseCount('assessment_interviews', 0);
    }

    public function test_interview_write_is_rejected_when_assessment_status_is_not_editable(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00');
        $assessment = $this->createAssessment($sda, $type);
        app(AssessmentScoringService::class)->recordScore($sda, $assessment->id, $indicatorId, '8.00');
        $this->submitAssessmentThroughWorkflow($sda, $assessment);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/interview', $this->validPayload())
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment');

        $this->assertDatabaseCount('assessment_interviews', 0);
    }

    public function test_kadiv_receives_403_when_writing_an_interview(): void
    {
        $kadiv = $this->createActor('kadiv');
        $assessment = $this->createAssessmentFor($this->createActor());

        $this->actingAs($kadiv, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/interview', ['commitment' => 'No access.'])
            ->assertForbidden();
    }

    /**
     * @return array<string, string>
     */
    private function validPayload(): array
    {
        return [
            'commitment' => 'Komitmen awal.',
            'self_description' => 'Deskripsi diri.',
            'achievements' => 'Pencapaian.',
            'problem_solving' => 'Pemecahan masalah.',
            'family_relations' => 'Relasi keluarga.',
            'teamwork' => 'Kerja sama.',
            'positive_traits' => 'Sifat positif.',
            'negative_traits' => 'Sifat yang perlu dikembangkan.',
            'work_initiative' => 'Inisiatif kerja.',
            'aik_knowledge' => 'Pengetahuan AIK.',
            'zakat_institutions' => 'Pengetahuan lembaga zakat.',
            'philanthropy_knowledge' => 'Pengetahuan filantropi.',
            'lazismu_knowledge' => 'Pengetahuan Lazismu.',
        ];
    }

    private function createAssessmentFor(User $actor, ?Employee $employee = null): Assessment
    {
        return $this->createAssessment($actor, $this->createType(), $employee);
    }

    /**
     * @param  array<string, string|null>  $attributes
     */
    private function createInterview(Assessment $assessment, array $attributes = []): AssessmentInterview
    {
        return AssessmentInterview::query()->create([
            'assessment_id' => $assessment->id,
            ...$attributes,
        ]);
    }
}
