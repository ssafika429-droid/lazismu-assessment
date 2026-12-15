<?php

namespace Tests\Feature\Api;

use App\Models\Assessment;
use App\Models\AssessmentAnswer;
use App\Models\AssessmentType;
use App\Models\Employee;
use App\Models\User;
use App\Services\Assessment\AssessmentScoringService;
use App\Services\Assessment\AssessmentService;
use Illuminate\Support\Facades\DB;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class AssessmentApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_unauthenticated_user_receives_401_from_assessment_get(): void
    {
        $this->getJson('/api/assessments')->assertUnauthorized();
    }

    public function test_unauthenticated_user_receives_401_from_assessment_post(): void
    {
        $this->postJson('/api/assessments', [])->assertUnauthorized();
    }

    public function test_unauthenticated_user_receives_401_from_questionnaire_get(): void
    {
        $this->getJson('/api/assessments/1/questionnaire')->assertUnauthorized();
    }

    public function test_sda_can_list_assessments_with_filters_search_and_pagination(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $employee = $this->createEmployee($this->createDivision());
        $periodId = $this->createPeriod();
        $assessment = $this->createAssessmentFor($sda, $employee, $type, $periodId);
        $this->createAssessmentFor($sda, $this->createEmployee(), $type);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments?employee_id='.$employee->id
                .'&assessment_type_id='.$type->id
                .'&assessment_period_id='.$periodId
                .'&status=DRAFT'
                .'&search='.$assessment->assessment_code
                .'&per_page=1')
            ->assertOk()
            ->assertJsonPath('message', 'Daftar asesmen berhasil diambil.')
            ->assertJsonPath('data.0.assessment_code', $assessment->assessment_code)
            ->assertJsonPath('data.0.employee.division.id', $employee->division_id)
            ->assertJsonPath('data.0.assessment_type.id', $type->id)
            ->assertJsonPath('data.0.assessment_period.id', $periodId)
            ->assertJsonPath('data.0.status', 'DRAFT')
            ->assertJsonPath('meta.per_page', 1)
            ->assertJsonCount(1, 'data');
    }

    public function test_assessment_search_matches_employee_name_and_code(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $employee = $this->createEmployee($this->createDivision());
        $employee->name = 'Searchable Amil';
        $employee->employee_code = 'KRY-SEARCH-100';
        $employee->position = 'Searchable Position';
        $employee->save();
        DB::table('divisions')->where('id', $employee->division_id)
            ->update(['name' => 'Searchable Division']);
        $assessment = $this->createAssessmentFor($sda, $employee, $type);
        $this->createAssessmentFor($sda, $this->createEmployee(), $type);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments?search=Searchable%20Amil&per_page=1')
            ->assertOk()
            ->assertJsonPath('data.0.id', $assessment->id)
            ->assertJsonPath('meta.total', 1);

        $this->getJson('/api/assessments?search=KRY-SEARCH-100&per_page=1')
            ->assertOk()
            ->assertJsonPath('data.0.id', $assessment->id)
            ->assertJsonPath('meta.total', 1);

        $this->getJson('/api/assessments?search=Searchable%20Position&per_page=1')
            ->assertOk()
            ->assertJsonPath('data.0.id', $assessment->id)
            ->assertJsonPath('meta.total', 1);

        $this->getJson('/api/assessments?search=Searchable%20Division&per_page=1')
            ->assertOk()
            ->assertJsonPath('data.0.id', $assessment->id)
            ->assertJsonPath('meta.total', 1);
    }

    public function test_sda_can_view_assessment_details_and_available_relations(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $employee = $this->createEmployee($this->createDivision());
        $indicatorId = $this->addIndicator($type, '100.00');
        $assessment = $this->createAssessmentFor($sda, $employee, $type);

        app(AssessmentScoringService::class)->recordScore(
            $sda,
            (int) $assessment->id,
            $indicatorId,
            '8.00',
            'Skor penilaian.',
        );
        DB::table('assessment_attendance')->insert([
            'assessment_id' => $assessment->id,
            'work_days' => 20,
            'present' => 18,
            'permit' => 1,
            'sick' => 1,
            'business_trip_days' => 0,
            'attendance_percentage' => '100.00',
        ]);
        DB::table('assessment_interviews')->insert([
            'assessment_id' => $assessment->id,
            'commitment' => 'Komitmen yang relevan.',
        ]);
        DB::table('assessment_tests')->insert([
            'assessment_id' => $assessment->id,
            'disc_result' => 'Hasil DISC.',
        ]);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id)
            ->assertOk()
            ->assertJsonPath('message', 'Detail asesmen berhasil diambil.')
            ->assertJsonPath('data.employee.id', $employee->id)
            ->assertJsonPath('data.employee.created_at', $employee->created_at?->toISOString())
            ->assertJsonPath('data.employee.updated_at', $employee->updated_at?->toISOString())
            ->assertJsonPath('data.employee.division.id', $employee->division_id)
            ->assertJsonPath('data.assessment_type.name', $type->name)
            ->assertJsonPath('data.scores.0.indicator.id', $indicatorId)
            ->assertJsonPath('data.attendance.present', 18)
            ->assertJsonPath('data.interview.commitment', 'Komitmen yang relevan.')
            ->assertJsonPath('data.tests.disc_result', 'Hasil DISC.')
            ->assertJsonPath('data.questionnaire.mode', 'LEGACY')
            ->assertJsonCount(0, 'data.questionnaire.items')
            ->assertJsonPath('data.histories.0.new_status', 'DRAFT')
            ->assertJsonMissingPath('data.employee.email')
            ->assertJsonMissingPath('data.scores.0.scored_by')
            ->assertJsonMissingPath('data.created_by');
    }

    public function test_sda_can_read_questionnaire_snapshots_and_saved_answers_in_order(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $employee = $this->createEmployee($this->createDivision());
        $configuration = $this->createPublishedQuestionBankConfiguration($type, $sda);
        $assessment = app(AssessmentService::class)->create($sda, [
            'employee_id' => $employee->id,
            'assessment_type_id' => $type->id,
        ]);
        $scoreSnapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('configuration_item_id', $configuration['item_ids'][0])
            ->value('id');
        $textSnapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('configuration_item_id', $configuration['item_ids'][4])
            ->value('id');

        AssessmentAnswer::query()->create([
            'snapshot_id' => $scoreSnapshotId,
            'response_type' => 'SCORE',
            'score_value' => '8.50',
            'text_value' => null,
        ]);
        AssessmentAnswer::query()->create([
            'snapshot_id' => $textSnapshotId,
            'response_type' => 'TEXT',
            'score_value' => null,
            'text_value' => 'Saved text response.',
        ]);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/questionnaire')
            ->assertOk()
            ->assertJsonPath('message', 'Questionnaire asesmen berhasil diambil.')
            ->assertJsonPath('data.assessment_code', $assessment->assessment_code)
            ->assertJsonPath('data.questionnaire.mode', 'QUESTION_BANK')
            ->assertJsonPath('data.questionnaire.assessment_id', $assessment->id)
            ->assertJsonPath('data.questionnaire.configuration_id', $configuration['configuration_id'])
            ->assertJsonCount(5, 'data.questionnaire.questions')
            ->assertJsonCount(5, 'data.questionnaire.items')
            ->assertJsonPath('data.questionnaire.questions.0.snapshot_id', $scoreSnapshotId)
            ->assertJsonPath('data.questionnaire.questions.0.prompt', 'Question 1')
            ->assertJsonPath('data.questionnaire.questions.0.response_type', 'SCORE')
            ->assertJsonPath('data.questionnaire.questions.0.required', true)
            ->assertJsonPath('data.questionnaire.questions.0.order', 1)
            ->assertJsonPath('data.questionnaire.questions.0.scale.min', '1.00')
            ->assertJsonPath('data.questionnaire.questions.0.scale.max', '10.00')
            ->assertJsonPath(
                'data.questionnaire.questions.0.indicator.id',
                $configuration['indicator_ids'][0],
            )
            ->assertJsonPath('data.questionnaire.questions.0.answer.score', '8.50')
            ->assertJsonPath('data.questionnaire.questions.1.answer', null)
            ->assertJsonPath('data.questionnaire.questions.4.response_type', 'TEXT')
            ->assertJsonPath('data.questionnaire.questions.4.answer.text', 'Saved text response.');
    }

    public function test_legacy_questionnaire_is_empty_and_assessment_visibility_is_preserved(): void
    {
        $sda = $this->createActor();
        $divisionId = $this->createDivision();
        $employee = $this->createEmployee($divisionId);
        $assessment = $this->createAssessment($sda, $this->createType(), $employee);
        $kadiv = $this->createActor('kadiv', true, $divisionId);
        $otherKadiv = $this->createActor('kadiv', true, $this->createDivision());
        $manager = $this->createActor('manager');

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/questionnaire')
            ->assertOk()
            ->assertJsonPath('data.questionnaire.mode', 'LEGACY')
            ->assertJsonPath('data.questionnaire.assessment_id', $assessment->id)
            ->assertJsonPath('data.questionnaire.configuration_id', null)
            ->assertJsonCount(0, 'data.questionnaire.questions');

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/questionnaire')
            ->assertOk();

        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/questionnaire')
            ->assertOk();

        $this->actingAs($otherKadiv, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/questionnaire')
            ->assertNotFound();
    }

    public function test_kadiv_can_list_and_view_assessments_within_their_division(): void
    {
        $divisionId = $this->createDivision();
        $kadiv = $this->createActor('kadiv', true, $divisionId);
        $type = $this->createType();
        $employee = $this->createEmployee($divisionId);
        $assessment = $this->createAssessmentFor($this->createActor(), $employee, $type);

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/assessments')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $assessment->id);

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id)
            ->assertOk()
            ->assertJsonPath('data.id', $assessment->id)
            ->assertJsonPath('data.employee.id', $employee->id)
            ->assertJsonMissingPath('data.employee.created_at')
            ->assertJsonMissingPath('data.employee.updated_at');
    }

    public function test_kadiv_receives_404_for_assessment_from_another_division(): void
    {
        $kadiv = $this->createActor('kadiv', true, $this->createDivision());
        $employee = $this->createEmployee($this->createDivision());
        $assessment = $this->createAssessmentFor($this->createActor(), $employee, $this->createType());

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id)
            ->assertNotFound();

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/assessments?employee_id='.$employee->id)
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_kadiv_without_division_cannot_read_assessments_or_nested_data(): void
    {
        $divisionId = $this->createDivision();
        $employee = $this->createEmployee($divisionId);
        $assessment = $this->createAssessment(
            $this->createActor(),
            $this->createType(),
            $employee,
        );
        $kadiv = $this->createActor('kadiv', true, $divisionId);
        $kadiv->forceFill(['division_id' => null])->save();

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/assessments')
            ->assertForbidden();

        foreach ([
            '/api/assessments/'.$assessment->id,
            '/api/assessments/'.$assessment->id.'/questionnaire',
            '/api/assessments/'.$assessment->id.'/scores',
            '/api/assessments/'.$assessment->id.'/attendance',
            '/api/assessments/'.$assessment->id.'/interview',
            '/api/assessments/'.$assessment->id.'/test',
        ] as $endpoint) {
            $this->getJson($endpoint)->assertForbidden();
        }
    }

    public function test_manager_can_read_assessments_across_divisions_without_write_access(): void
    {
        $manager = $this->createActor('manager');
        $employee = $this->createEmployee($this->createDivision());
        $assessment = $this->createAssessmentFor($this->createActor(), $employee, $this->createType());

        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/assessments')
            ->assertOk()
            ->assertJsonPath('data.0.id', $assessment->id);

        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id)
            ->assertOk()
            ->assertJsonPath('data.id', $assessment->id)
            ->assertJsonPath('data.employee.id', $employee->id)
            ->assertJsonMissingPath('data.employee.created_at')
            ->assertJsonMissingPath('data.employee.updated_at');

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments', $this->validAssessmentData($employee, $this->createType()))
            ->assertForbidden();
    }

    public function test_manager_assessment_detail_omits_restricted_interview_test_and_history_data(): void
    {
        $manager = $this->createActor('manager');
        $employee = $this->createEmployee($this->createDivision());
        $assessment = $this->createAssessmentFor($this->createActor(), $employee, $this->createType());
        DB::table('assessment_interviews')->insert([
            'assessment_id' => $assessment->id,
            'commitment' => 'Allowed interview field.',
            'family_relations' => 'Restricted family field.',
        ]);
        DB::table('assessment_tests')->insert([
            'assessment_id' => $assessment->id,
            'disc_result' => 'Restricted test result.',
        ]);

        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id)
            ->assertOk()
            ->assertJsonPath('data.employee.id', $employee->id)
            ->assertJsonMissingPath('data.employee.created_at')
            ->assertJsonMissingPath('data.employee.updated_at')
            ->assertJsonPath('data.interview.commitment', 'Allowed interview field.')
            ->assertJsonMissingPath('data.interview.family_relations')
            ->assertJsonMissingPath('data.tests')
            ->assertJsonMissingPath('data.histories');
    }

    public function test_manager_can_read_text_answers_without_receiving_restricted_assessment_data(): void
    {
        $sda = $this->createActor();
        $manager = $this->createActor('manager');
        $divisionId = $this->createDivision();
        $employee = $this->createEmployee($divisionId);
        $type = $this->createType();
        $configuration = $this->createPublishedQuestionBankConfiguration($type, $sda);
        $assessment = app(AssessmentService::class)->create($sda, [
            'employee_id' => $employee->id,
            'assessment_type_id' => $type->id,
        ]);
        $textSnapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('configuration_item_id', $configuration['item_ids'][4])
            ->value('id');

        AssessmentAnswer::query()->create([
            'snapshot_id' => $textSnapshotId,
            'response_type' => 'TEXT',
            'score_value' => null,
            'text_value' => 'Approved manager-readable answer.',
        ]);
        DB::table('assessment_interviews')->insert([
            'assessment_id' => $assessment->id,
            'commitment' => 'Allowed interview field.',
            'family_relations' => 'Sensitive family marker.',
        ]);
        DB::table('assessment_tests')->insert([
            'assessment_id' => $assessment->id,
            'disc_result' => 'Sensitive test marker.',
        ]);

        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id)
            ->assertOk()
            ->assertJsonPath(
                'data.questionnaire.questions.4.answer.text',
                'Approved manager-readable answer.',
            )
            ->assertJsonPath(
                'data.questionnaire.items.4.answer.text',
                'Approved manager-readable answer.',
            )
            ->assertJsonMissingPath('data.employee.created_at')
            ->assertJsonMissingPath('data.employee.updated_at')
            ->assertJsonMissingPath('data.employee.status_histories')
            ->assertJsonMissingPath('data.interview.family_relations')
            ->assertJsonMissingPath('data.tests')
            ->assertJsonMissingPath('data.histories')
            ->assertDontSee('Sensitive family marker.')
            ->assertDontSee('Sensitive test marker.');

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id)
            ->assertOk()
            ->assertJsonPath('data.questionnaire.questions.4.answer.text', 'Approved manager-readable answer.')
            ->assertJsonPath('data.employee.created_at', $employee->created_at?->toISOString())
            ->assertJsonPath('data.employee.updated_at', $employee->updated_at?->toISOString());

        $kadiv = $this->createActor('kadiv', divisionId: $divisionId);

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id)
            ->assertOk()
            ->assertJsonPath('data.questionnaire.questions.4.answer.text', 'Approved manager-readable answer.')
            ->assertJsonMissingPath('data.employee.created_at')
            ->assertJsonMissingPath('data.employee.updated_at');
    }

    public function test_sda_can_create_assessment_with_automatically_generated_code(): void
    {
        $sda = $this->createActor();
        $employee = $this->createEmployee();
        $type = $this->createType();
        $periodId = $this->createPeriod();
        $configuration = $this->createPublishedQuestionBankConfiguration($type, $sda);

        $response = $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments', [
                'employee_id' => $employee->id,
                'assessment_type_id' => $type->id,
                'assessment_period_id' => $periodId,
            ])
            ->assertCreated()
            ->assertJsonPath('message', 'Asesmen berhasil dibuat.')
            ->assertJsonPath('data.status', 'DRAFT')
            ->assertJsonPath('data.employee.id', $employee->id)
            ->assertJsonPath('data.employee.created_at', $employee->created_at?->toISOString())
            ->assertJsonPath('data.employee.updated_at', $employee->updated_at?->toISOString())
            ->assertJsonPath('data.assessment_type.id', $type->id)
            ->assertJsonPath('data.assessment_period.id', $periodId)
            ->assertJsonPath('data.questionnaire.mode', 'QUESTION_BANK')
            ->assertJsonPath('data.questionnaire.configuration_id', $configuration['configuration_id'])
            ->assertJsonCount(5, 'data.questionnaire.items')
            ->assertJsonPath('data.histories.0.action', 'CREATE')
            ->assertJsonMissingPath('data.created_by');

        $assessmentCode = $response->json('data.assessment_code');
        $this->assertMatchesRegularExpression('/^ASM-\d{4}-\d{4}$/', $assessmentCode);
        $this->assertDatabaseHas('assessments', [
            'assessment_code' => $assessmentCode,
            'employee_id' => $employee->id,
            'assessment_type_id' => $type->id,
            'assessment_period_id' => $periodId,
            'created_by' => $sda->id,
        ]);
        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $response->json('data.id'),
            'new_status' => 'DRAFT',
            'performed_by' => $sda->id,
        ]);
    }

    public function test_sda_receives_422_when_the_assessment_combination_is_duplicate(): void
    {
        $sda = $this->createActor();
        $employee = $this->createEmployee();
        $type = $this->createType();
        $periodId = $this->createPeriod();
        $this->createPublishedQuestionBankConfiguration($type, $sda);
        $attributes = $this->validAssessmentData($employee, $type, $periodId);
        $this->createAssessmentFor($sda, $employee, $type, $periodId);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments', $attributes)
            ->assertUnprocessable()
            ->assertJsonValidationErrors('employee_id')
            ->assertJsonPath(
                'errors.employee_id.0',
                'Asesmen untuk karyawan, jenis, dan periode tersebut sudah tercatat.',
            );

        $this->assertDatabaseCount('assessments', 1);
    }

    public function test_create_returns_structured_conflict_without_a_published_configuration(): void
    {
        $sda = $this->createActor();
        $employee = $this->createEmployee();
        $type = $this->createType();

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments', $this->validAssessmentData($employee, $type))
            ->assertConflict()
            ->assertJsonPath('code', 'QUESTION_CONFIGURATION_NOT_PUBLISHED');

        $this->assertDatabaseCount('assessments', 0);
        $this->assertDatabaseCount('assessment_question_snapshots', 0);
        $this->assertDatabaseCount('assessment_histories', 0);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_create_validation_rejects_missing_fields_and_invalid_foreign_keys(): void
    {
        $sda = $this->createActor();

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['employee_id', 'assessment_type_id']);
    }

    public function test_create_validation_rejects_nonexistent_foreign_keys(): void
    {
        $sda = $this->createActor();

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments', [
                'employee_id' => 99999,
                'assessment_type_id' => 99999,
                'assessment_period_id' => 99999,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['employee_id', 'assessment_type_id', 'assessment_period_id']);
    }

    public function test_create_rejects_client_controlled_code_status_and_score_fields(): void
    {
        $sda = $this->createActor();
        $otherActor = $this->createActor('manager');
        $employee = $this->createEmployee();
        $type = $this->createType();

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments', [
                ...$this->validAssessmentData($employee, $type),
                'assessment_code' => 'ASM-2026-9999',
                'status' => 'SELESAI',
                'created_by' => $otherActor->id,
                'submitted_at' => now()->toISOString(),
                'completed_at' => now()->toISOString(),
                'final_result' => 'Client-controlled result',
                'scores' => [['score' => 10]],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'assessment_code',
                'status',
                'created_by',
                'submitted_at',
                'completed_at',
                'final_result',
                'scores',
            ]);

        $this->assertDatabaseCount('assessments', 0);
    }

    public function test_kadiv_receives_403_when_attempting_to_create_an_assessment(): void
    {
        $kadiv = $this->createActor('kadiv');

        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/assessments', [])
            ->assertForbidden();
    }

    public function test_put_and_patch_are_not_available_for_assessment_updates(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor(
            $sda,
            $this->createEmployee(),
            $this->createType(),
        );

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id, ['assessment_code' => 'ASM-2026-9999'])
            ->assertMethodNotAllowed();

        $this->actingAs($sda, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id, ['status' => 'SELESAI'])
            ->assertMethodNotAllowed();

        $this->actingAs($sda, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id, ['scores' => [['score' => 10]]])
            ->assertMethodNotAllowed();

        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'assessment_code' => $assessment->assessment_code,
            'status' => 'DRAFT',
        ]);
    }

    public function test_sda_can_delete_a_never_submitted_draft_and_its_contents(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $this->createType());

        $this->actingAs($sda, 'sanctum')
            ->deleteJson('/api/assessments/'.$assessment->id)
            ->assertOk()
            ->assertJsonPath('message', 'Draft asesmen berhasil dihapus.');

        $this->assertDatabaseMissing('assessments', ['id' => $assessment->id]);
        $this->assertDatabaseMissing('assessment_histories', ['assessment_id' => $assessment->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'assessment.draft_deleted', 'record_id' => $assessment->id]);
    }

    public function test_assessment_that_was_ever_submitted_cannot_be_deleted(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $this->createType());

        foreach (['REVIEW_KADIV', 'PERLU_REVISI', 'REVIEW_MANAGER', 'DISETUJUI', 'DITOLAK', 'SELESAI'] as $status) {
            $assessment->forceFill(['status' => $status])->save();

            $this->actingAs($sda, 'sanctum')
                ->deleteJson('/api/assessments/'.$assessment->id)
                ->assertConflict()
                ->assertJsonMissingPath('data');

            $this->assertDatabaseHas('assessments', ['id' => $assessment->id, 'status' => $status]);
            $this->assertDatabaseHas('assessment_histories', ['assessment_id' => $assessment->id]);
        }
    }

    public function test_draft_with_submission_history_is_protected_and_resource_flags_deletability(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $this->createType());

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id)
            ->assertOk()
            ->assertJsonPath('data.is_deletable', true)
            ->assertJsonPath('data.delete_block_reason', null);

        $assessment->forceFill(['submitted_at' => now()])->save();

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id)
            ->assertJsonPath('data.is_deletable', false);
        $this->actingAs($sda, 'sanctum')
            ->deleteJson('/api/assessments/'.$assessment->id)
            ->assertConflict();
        $this->assertDatabaseHas('assessments', ['id' => $assessment->id]);
    }

    public function test_non_sda_roles_cannot_delete_assessments_or_change_their_history(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor(
            $sda,
            $this->createEmployee(),
            $this->createType(),
        );
        $historyCount = $assessment->histories()->count();

        foreach (['kadiv', 'manager'] as $role) {
            $this->actingAs($this->createActor($role), 'sanctum')
                ->deleteJson('/api/assessments/'.$assessment->id)
                ->assertForbidden();
        }

        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'status' => 'DRAFT',
        ]);
        $this->assertSame($historyCount, $assessment->histories()->count());
    }

    public function test_assessment_filter_rejects_status_outside_the_database_enum(): void
    {
        $sda = $this->createActor();

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments?status=UNKNOWN')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('status');
    }

    public function test_assessment_list_can_filter_by_a_supported_assessment_type_code(): void
    {
        $sda = $this->createActor();
        $studyType = $this->createType();
        $promotionType = $this->createType();
        DB::table('assessment_types')->where('id', $studyType->id)->update(['code' => 'STUDI_KONTRAK']);
        DB::table('assessment_types')->where('id', $promotionType->id)->update(['code' => 'PROMOSI_KADIV']);
        $studyAssessment = $this->createAssessmentFor($sda, $this->createEmployee(), $studyType);
        $this->createAssessmentFor($sda, $this->createEmployee(), $promotionType);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments?assessment_type=STUDI_KONTRAK')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.assessment_code', $studyAssessment->assessment_code)
            ->assertJsonPath('data.0.assessment_type.code', 'STUDI_KONTRAK');
    }

    public function test_assessment_type_filter_rejects_codes_not_present_in_the_schema_contract(): void
    {
        $sda = $this->createActor();

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments?assessment_type=PROMOSI_DIREKTUR')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment_type');
    }

    /**
     * @return array<string, int|null>
     */
    private function validAssessmentData(
        Employee $employee,
        AssessmentType $type,
        ?int $periodId = null,
    ): array {
        return [
            'employee_id' => $employee->id,
            'assessment_type_id' => $type->id,
            'assessment_period_id' => $periodId,
        ];
    }

    private function createAssessmentFor(
        User $actor,
        Employee $employee,
        AssessmentType $type,
        ?int $periodId = null,
    ): Assessment {
        return $this->createAssessment($actor, $type, $employee, $periodId);
    }
}
