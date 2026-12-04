<?php

namespace Tests\Feature\Api;

use App\Models\Assessment;
use App\Models\AssessmentType;
use App\Models\Employee;
use App\Models\User;
use App\Services\Assessment\AssessmentScoringService;
use App\Services\Assessment\AssessmentService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class AssessmentScoringApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_unauthenticated_user_receives_401_for_score_reads(): void
    {
        $this->getJson('/api/assessments/1/scores')->assertUnauthorized();
    }

    public function test_unauthenticated_user_receives_401_for_score_writes(): void
    {
        $this->postJson('/api/assessments/1/scores', [])->assertUnauthorized();
    }

    public function test_sda_reads_all_indicators_from_assessment_snapshot_and_stored_scores(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $employee = $this->createEmployee($this->createDivision());
        $indicatorId = $this->addIndicator($type, '40.00');
        $unscoredIndicatorId = $this->addIndicator($type, '60.00');
        $assessment = $this->createAssessmentFor($sda, $employee, $type);
        $score = app(AssessmentScoringService::class)->recordScore($sda, $assessment->id, $indicatorId, '8.00');

        DB::table('indicators')->where('id', $indicatorId)->update([
            'weight' => '99.00',
            'scale_max' => '20.00',
            'is_active' => false,
        ]);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/scores')
            ->assertOk()
            ->assertJsonPath('message', 'Skor asesmen berhasil diambil.')
            ->assertJsonPath('data.assessment.id', $assessment->id)
            ->assertJsonPath('data.assessment.summary.score_percentage', '32.00')
            ->assertJsonPath('data.indicators.0.indicator.id', $indicatorId)
            ->assertJsonPath('data.indicators.0.score', '8.00')
            ->assertJsonPath('data.indicators.0.scale_max', '10.00')
            ->assertJsonPath('data.indicators.0.weight', '40.00')
            ->assertJsonPath('data.indicators.0.weighted_score', '32.0000')
            ->assertJsonPath('data.indicators.1.indicator.id', $unscoredIndicatorId)
            ->assertJsonPath('data.indicators.1.score', null)
            ->assertJsonPath('data.indicators.1.scale_max', fn ($value) => is_numeric($value) && (float) $value === 10.0)
            ->assertJsonPath('data.indicators.1.weight', fn ($value) => is_numeric($value) && (float) $value === 60.0)
            ->assertJsonMissingPath('data.indicators.0.scored_by');

        $this->assertSame('40.00', $score->fresh()->weight_snapshot);
    }

    public function test_kadiv_can_read_scores_for_assessment_in_their_division(): void
    {
        $divisionId = $this->createDivision();
        $kadiv = $this->createActor('kadiv', true, $divisionId);
        $sda = $this->createActor();
        $type = $this->createType();
        $employee = $this->createEmployee($divisionId);
        $indicatorId = $this->addIndicator($type, '100.00');
        $assessment = $this->createAssessmentFor($sda, $employee, $type);
        app(AssessmentScoringService::class)->recordScore($sda, $assessment->id, $indicatorId, '8.00');

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/scores')
            ->assertOk()
            ->assertJsonPath('data.indicators.0.score', '8.00');
    }

    public function test_kadiv_receives_404_when_reading_scores_for_another_division(): void
    {
        $kadiv = $this->createActor('kadiv', true, $this->createDivision());
        $sda = $this->createActor();
        $type = $this->createType();
        $employee = $this->createEmployee($this->createDivision());
        $assessment = $this->createAssessmentFor($sda, $employee, $type);

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/scores')
            ->assertNotFound();
    }

    public function test_manager_can_read_scores_but_cannot_write_them(): void
    {
        $manager = $this->createActor('manager');
        $sda = $this->createActor();
        $type = $this->createType();
        $employee = $this->createEmployee();
        $indicatorId = $this->addIndicator($type, '100.00');
        $assessment = $this->createAssessmentFor($sda, $employee, $type);

        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/scores')
            ->assertOk();

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/scores', [
                'indicator_id' => $indicatorId,
                'score' => 8,
            ])
            ->assertForbidden();
    }

    public function test_sda_records_score_and_service_persists_snapshot_and_calculated_weighted_score(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $employee = $this->createEmployee();
        $indicatorId = $this->addIndicator($type, '40.00', '2.00', '10.00');
        $assessment = $this->createAssessmentFor($sda, $employee, $type);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/scores', [
                'indicator_id' => $indicatorId,
                'score' => 8,
                'notes' => 'Skor valid.',
            ])
            ->assertCreated()
            ->assertJsonPath('message', 'Skor berhasil disimpan.')
            ->assertJsonPath('data.score.indicator.id', $indicatorId)
            ->assertJsonPath('data.score.score', '8.00')
            ->assertJsonPath('data.score.scale_max', '10.00')
            ->assertJsonPath('data.score.weight', '40.00')
            ->assertJsonPath('data.score.weighted_score', '32.0000')
            ->assertJsonPath('data.summary.score_percentage', '32.00');

        $this->assertDatabaseHas('assessment_scores', [
            'assessment_id' => $assessment->id,
            'indicator_id' => $indicatorId,
            'score' => '8.00',
            'weight_snapshot' => '40.00',
            'scale_min_snapshot' => '2.00',
            'scale_max_snapshot' => '10.00',
            'weighted_score' => '32.0000',
            'scored_by' => $sda->id,
        ]);
    }

    public function test_question_bank_rejects_legacy_score_create_and_correction_endpoints(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $configuration = $this->createPublishedQuestionBankConfiguration($type, $sda);
        $assessment = app(AssessmentService::class)->create($sda, [
            'employee_id' => $this->createEmployee()->id,
            'assessment_type_id' => $type->id,
        ]);
        $indicatorId = $configuration['indicator_ids'][0];

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/scores', [
                'indicator_id' => $indicatorId,
                'score' => 8,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment');

        $this->requestAssessmentRevision($sda, $assessment);
        $scoreId = (int) DB::table('assessment_scores')
            ->where('assessment_id', $assessment->id)
            ->where('indicator_id', $indicatorId)
            ->value('id');
        $scoreBefore = DB::table('assessment_scores')->where('id', $scoreId)->first();
        $auditCount = DB::table('audit_logs')->count();

        $this->actingAs($sda, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/scores/'.$scoreId, [
                'score' => 7,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment');

        $this->assertDatabaseHas('assessment_scores', [
            'id' => $scoreId,
            'assessment_id' => $assessment->id,
            'indicator_id' => $indicatorId,
            'score' => $scoreBefore->score,
        ]);
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }

    public function test_score_below_indicator_minimum_is_rejected_without_writes(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00', '2.00', '10.00');
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $type);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/scores', [
                'indicator_id' => $indicatorId,
                'score' => 1,
            ])
            ->assertUnprocessable()
            ->assertJsonPath('errors.score.0', 'Nilai harus berada dalam rentang skala indikator.');

        $this->assertDatabaseCount('assessment_scores', 0);
    }

    public function test_score_above_indicator_maximum_is_rejected_without_writes(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00', '1.00', '10.00');
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $type);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/scores', [
                'indicator_id' => $indicatorId,
                'score' => 10.01,
            ])
            ->assertUnprocessable()
            ->assertJsonPath('errors.score.0', 'Nilai harus berada dalam rentang skala indikator.');

        $this->assertDatabaseCount('assessment_scores', 0);
    }

    public function test_negative_legacy_score_is_rejected_without_writes(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00', '1.00', '10.00');
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $type);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/scores', [
                'indicator_id' => $indicatorId,
                'score' => -0.01,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('score');

        $this->assertDatabaseCount('assessment_scores', 0);
    }

    public function test_negative_legacy_score_correction_is_rejected_without_writes(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00', '1.00', '10.00');
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $type);
        $score = app(AssessmentScoringService::class)
            ->recordScore($sda, $assessment->id, $indicatorId, '8.00');
        $this->requestAssessmentRevision($sda, $assessment);
        $auditCount = DB::table('audit_logs')->count();

        $this->actingAs($sda, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/scores/'.$score->id, [
                'score' => -0.01,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('score');

        $this->assertDatabaseHas('assessment_scores', [
            'id' => $score->id,
            'score' => '8.00',
        ]);
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }

    public function test_legacy_scoring_service_rejects_a_negative_minimum_scale(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00', '-1.00', '10.00');
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $type);

        try {
            app(AssessmentScoringService::class)
                ->recordScore($sda, $assessment->id, $indicatorId, '5.00');
            $this->fail('A negative scale minimum must be rejected by the service.');
        } catch (ValidationException) {
        }

        $this->assertDatabaseCount('assessment_scores', 0);
    }

    public function test_summary_rejects_negative_historical_score_without_mutating_it(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $negativeIndicatorId = $this->addIndicator($type, '50.00');
        $newIndicatorId = $this->addIndicator($type, '50.00');
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $type);
        $existingScoreId = DB::table('assessment_scores')->insertGetId([
            'assessment_id' => $assessment->id,
            'indicator_id' => $negativeIndicatorId,
            'score' => '-1.00',
            'weight_snapshot' => '50.00',
            'scale_min_snapshot' => '0.00',
            'scale_max_snapshot' => '10.00',
            'weighted_score' => '-5.0000',
            'notes' => null,
            'scored_by' => $sda->id,
            'scored_at' => now(),
        ]);
        $auditCount = DB::table('audit_logs')->count();

        try {
            app(AssessmentScoringService::class)
                ->recordScore($sda, $assessment->id, $newIndicatorId, '8.00');
            $this->fail('The summary must reject an existing negative score.');
        } catch (ValidationException) {
        }

        $this->assertDatabaseCount('assessment_scores', 1);
        $this->assertDatabaseHas('assessment_scores', [
            'id' => $existingScoreId,
            'score' => '-1.00',
            'weighted_score' => '-5.0000',
        ]);
        $this->assertDatabaseMissing('assessment_scores', [
            'assessment_id' => $assessment->id,
            'indicator_id' => $newIndicatorId,
        ]);
        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'total_score' => '0.00',
            'score_percentage' => '0.00',
        ]);
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }

    public function test_summary_rejects_negative_historical_weighted_score_without_mutating_it(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $negativeWeightedIndicatorId = $this->addIndicator($type, '50.00');
        $newIndicatorId = $this->addIndicator($type, '50.00');
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $type);
        $existingScoreId = DB::table('assessment_scores')->insertGetId([
            'assessment_id' => $assessment->id,
            'indicator_id' => $negativeWeightedIndicatorId,
            'score' => '8.00',
            'weight_snapshot' => '50.00',
            'scale_min_snapshot' => '0.00',
            'scale_max_snapshot' => '10.00',
            'weighted_score' => '-5.0000',
            'notes' => null,
            'scored_by' => $sda->id,
            'scored_at' => now(),
        ]);
        $auditCount = DB::table('audit_logs')->count();

        try {
            app(AssessmentScoringService::class)
                ->recordScore($sda, $assessment->id, $newIndicatorId, '8.00');
            $this->fail('The summary must reject an existing negative weighted score.');
        } catch (ValidationException) {
        }

        $this->assertDatabaseHas('assessment_scores', [
            'id' => $existingScoreId,
            'score' => '8.00',
            'weighted_score' => '-5.0000',
        ]);
        $this->assertDatabaseMissing('assessment_scores', [
            'assessment_id' => $assessment->id,
            'indicator_id' => $newIndicatorId,
        ]);
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }

    public function test_score_rejects_indicator_from_another_assessment_type(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $otherType = $this->createType();
        $indicatorId = $this->addIndicator($otherType, '100.00');
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $type);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/scores', [
                'indicator_id' => $indicatorId,
                'score' => 8,
            ])
            ->assertUnprocessable()
            ->assertJsonPath('errors.indicator_id.0', 'Indikator tidak termasuk dalam jenis asesmen ini.');
    }

    public function test_duplicate_score_is_rejected_by_the_scoring_service(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00');
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $type);
        app(AssessmentScoringService::class)->recordScore($sda, $assessment->id, $indicatorId, '8.00');

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/scores', [
                'indicator_id' => $indicatorId,
                'score' => 9,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('indicator_id');

        $this->assertDatabaseCount('assessment_scores', 1);
    }

    public function test_score_post_cannot_correct_an_existing_score_even_during_revision(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00');
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $type);
        $originalScore = app(AssessmentScoringService::class)->recordScore(
            $sda,
            $assessment->id,
            $indicatorId,
            '6.00',
        );
        $this->requestAssessmentRevision($sda, $assessment);
        $auditCount = DB::table('audit_logs')->count();

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/scores', [
                'indicator_id' => $indicatorId,
                'score' => 9,
            ])
            ->assertUnprocessable()
            ->assertJsonPath(
                'errors.indicator_id.0',
                'Skor indikator sudah tercatat. Gunakan endpoint koreksi saat asesmen berstatus PERLU_REVISI.',
            );

        $this->assertSame('6.00', $originalScore->fresh()->score);
        $this->assertDatabaseCount('assessment_scores', 1);
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }

    public function test_non_sda_roles_cannot_create_or_correct_scores(): void
    {
        $sda = $this->createActor();
        $kadiv = $this->createActor('kadiv');
        $manager = $this->createActor('manager');
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00');
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $type);
        $score = app(AssessmentScoringService::class)->recordScore($sda, $assessment->id, $indicatorId, '8.00');
        $this->requestAssessmentRevision($sda, $assessment);

        foreach ([$kadiv, $manager] as $actor) {
            $this->actingAs($actor, 'sanctum')
                ->postJson('/api/assessments/'.$assessment->id.'/scores', [
                    'indicator_id' => $indicatorId,
                    'score' => 9,
                ])
                ->assertForbidden();

            $this->actingAs($actor, 'sanctum')
                ->patchJson('/api/assessments/'.$assessment->id.'/scores/'.$score->id, ['score' => 9])
                ->assertForbidden();
        }

        $this->assertSame('8.00', $score->fresh()->score);
        $this->assertDatabaseCount('assessment_scores', 1);
    }

    public function test_score_correction_is_rejected_when_assessment_is_not_in_revision(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00');
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $type);
        $score = app(AssessmentScoringService::class)->recordScore($sda, $assessment->id, $indicatorId, '6.00');

        $this->actingAs($sda, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/scores/'.$score->id, ['score' => 8])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('indicator_id');

        $this->assertSame('6.00', $score->fresh()->score);
        $this->assertDatabaseCount('assessment_scores', 1);
    }

    public function test_score_correction_in_revision_preserves_snapshot_and_audits_old_value(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00');
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $type);
        $originalScore = app(AssessmentScoringService::class)->recordScore(
            $sda,
            $assessment->id,
            $indicatorId,
            '6.00',
            'Skor awal.',
        );
        $this->requestAssessmentRevision($sda, $assessment);
        DB::table('indicators')->where('id', $indicatorId)->update([
            'weight' => '50.00',
            'scale_max' => '20.00',
            'is_active' => false,
        ]);

        $this->actingAs($sda, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/scores/'.$originalScore->id, [
                'score' => 8,
                'notes' => 'Koreksi sesuai revisi.',
            ])
            ->assertOk()
            ->assertJsonPath('message', 'Koreksi skor berhasil disimpan.')
            ->assertJsonPath('data.score.id', $originalScore->id)
            ->assertJsonPath('data.score.score', '8.00')
            ->assertJsonPath('data.score.weight', '100.00')
            ->assertJsonPath('data.score.scale_max', '10.00')
            ->assertJsonPath('data.score.weighted_score', '80.0000')
            ->assertJsonPath('data.summary.score_percentage', '80.00');

        $this->assertDatabaseCount('assessment_scores', 1);
        $this->assertDatabaseHas('assessment_scores', [
            'id' => $originalScore->id,
            'score' => '8.00',
            'weight_snapshot' => '100.00',
            'scale_max_snapshot' => '10.00',
            'weighted_score' => '80.0000',
            'notes' => 'Koreksi sesuai revisi.',
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'SCORE_CORRECTION',
            'table_name' => 'assessment_scores',
            'record_id' => $originalScore->id,
            'user_id' => $sda->id,
        ]);

        $audit = DB::table('audit_logs')
            ->where('action', 'SCORE_CORRECTION')
            ->where('record_id', $originalScore->id)
            ->first();
        $this->assertSame('6.00', json_decode($audit->old_data, true)['score']);
        $this->assertSame('8.00', json_decode($audit->new_data, true)['score']);
    }

    public function test_score_cannot_be_corrected_using_another_assessments_score_id(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00');
        $firstAssessment = $this->createAssessmentFor($sda, $this->createEmployee(), $type);
        $secondAssessment = $this->createAssessmentFor($sda, $this->createEmployee(), $type);
        $score = app(AssessmentScoringService::class)->recordScore(
            $sda,
            $firstAssessment->id,
            $indicatorId,
            '6.00',
        );

        $this->actingAs($sda, 'sanctum')
            ->patchJson('/api/assessments/'.$secondAssessment->id.'/scores/'.$score->id, ['score' => 8])
            ->assertNotFound();

        $this->assertSame('6.00', $score->fresh()->score);
    }

    public function test_score_create_validation_rejects_invalid_indicator_and_missing_score(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee(), $this->createType());

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/scores', [
                'indicator_id' => 99999,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['indicator_id', 'score']);
    }

    /**
     * @return array<string, int|null>
     */
    private function validAssessmentData(
        Employee $employee,
        AssessmentType $type,
    ): array {
        return [
            'employee_id' => $employee->id,
            'assessment_type_id' => $type->id,
        ];
    }

    private function createAssessmentFor(
        User $actor,
        Employee $employee,
        AssessmentType $type,
    ): Assessment {
        return $this->createAssessment($actor, $type, $employee);
    }
}
