<?php

namespace Tests\Feature\Api;

use App\Models\Assessment;
use App\Models\AssessmentQuestionSnapshot;
use App\Models\AssessmentScore;
use App\Models\User;
use App\Services\Assessment\AssessmentAnswerService;
use App\Services\Assessment\AssessmentScoringService;
use App\Services\Assessment\AssessmentService;
use App\Services\Assessment\AssessmentWorkflowService;
use Illuminate\Support\Facades\DB;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class AssessmentQuestionBankAggregationApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_submit_averages_score_answers_and_uses_indicator_snapshot_metadata(): void
    {
        [$actor, $assessment, $configuration, $extraItemId] = $this->createQuestionBankAssessment(
            extraScoreRequired: true,
            linkTextToFirstIndicator: true,
        );
        $firstSnapshotId = $this->snapshotId($assessment, $configuration['item_ids'][0]);
        $extraSnapshotId = $this->snapshotId($assessment, $extraItemId);
        $textSnapshotId = $this->snapshotId($assessment, $configuration['item_ids'][4]);
        $indicatorId = $configuration['indicator_ids'][0];
        $snapshot = DB::table('assessment_question_snapshots')
            ->where('id', $firstSnapshotId)
            ->first();
        $expectedScaleMin = number_format((float) $snapshot->indicator_scale_min_snapshot, 2, '.', '');
        $expectedScaleMax = number_format((float) $snapshot->indicator_scale_max_snapshot, 2, '.', '');
        $expectedWeight = number_format((float) $snapshot->indicator_weight_snapshot, 2, '.', '');

        DB::table('indicators')->where('id', $indicatorId)->update([
            'indicator_code' => 'CHANGED',
            'name' => 'Renamed indicator',
            'weight' => '80.00',
            'scale_min' => '2.00',
            'scale_max' => '20.00',
        ]);
        $this->answerQuestionBank($actor, $assessment, [
            $firstSnapshotId => '7.00',
            $extraSnapshotId => '7.01',
            $textSnapshotId => '100.00',
        ]);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_KADIV');

        $scoreRows = DB::table('assessment_scores')
            ->where('assessment_id', $assessment->id)
            ->get();
        $this->assertCount(4, $scoreRows);
        foreach ($configuration['indicator_ids'] as $id) {
            $this->assertSame(
                1,
                DB::table('assessment_scores')
                    ->where('assessment_id', $assessment->id)
                    ->where('indicator_id', $id)
                    ->count(),
            );
        }

        $this->assertDatabaseHas('assessment_scores', [
            'assessment_id' => $assessment->id,
            'indicator_id' => $indicatorId,
            'score' => '7.01',
            'weight_snapshot' => $snapshot->indicator_weight_snapshot,
            'scale_min_snapshot' => $snapshot->indicator_scale_min_snapshot,
            'scale_max_snapshot' => $snapshot->indicator_scale_max_snapshot,
            'weighted_score' => '17.5250',
        ]);
        $snapshotAfter = DB::table('assessment_question_snapshots')
            ->where('id', $snapshot->id)
            ->first();
        $this->assertEquals((array) $snapshot, (array) $snapshotAfter);

        $storedScore = DB::table('assessment_scores')
            ->where('assessment_id', $assessment->id)
            ->where('indicator_id', $indicatorId)
            ->first();
        $audit = DB::table('audit_logs')
            ->where('table_name', 'assessment_scores')
            ->where('record_id', $storedScore->id)
            ->first();
        $this->assertNotNull($audit);
        $this->assertSame('SCORE', $audit->action);
        $this->assertSame((int) $actor->id, (int) $audit->user_id);
        $auditData = json_decode($audit->new_data, true);
        $this->assertSame((int) $assessment->id, $auditData['assessment_id']);
        $this->assertSame($indicatorId, $auditData['indicator_id']);
        $this->assertSame('7.01', $auditData['score']);

        $scoresResponse = $this->actingAs($actor, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/scores')
            ->assertOk();
        $scoresResponse->assertJsonPath('data.indicators.0.indicator.id', $indicatorId);
        $scoresResponse->assertJsonPath('data.indicators.0.indicator.code', $snapshot->indicator_code_snapshot);
        $scoresResponse->assertJsonPath('data.indicators.0.indicator.name', $snapshot->indicator_name_snapshot);
        $scoresResponse->assertJsonPath('data.indicators.0.scale_min', $expectedScaleMin);
        $scoresResponse->assertJsonPath('data.indicators.0.scale_max', $expectedScaleMax);
        $scoresResponse->assertJsonPath('data.indicators.0.weight', $expectedWeight);
        $scoresResponse->assertJsonPath('data.indicators.0.score', '7.01');
        $scoresResponse->assertJsonPath('data.indicators.0.weighted_score', '17.5250');

        $this->getJson('/api/assessments/'.$assessment->id)
            ->assertOk()
            ->assertJsonPath('data.scores.0.indicator.id', $indicatorId)
            ->assertJsonPath('data.scores.0.indicator.code', $snapshot->indicator_code_snapshot)
            ->assertJsonPath('data.scores.0.indicator.name', $snapshot->indicator_name_snapshot)
            ->assertJsonPath('data.scores.0.scale_min_snapshot', $expectedScaleMin)
            ->assertJsonPath('data.scores.0.scale_max_snapshot', $expectedScaleMax)
            ->assertJsonPath('data.scores.0.weight_snapshot', $expectedWeight)
            ->assertJsonPath('data.scores.0.weighted_score', '17.5250')
            ->assertJsonPath('data.questionnaire.questions.0.indicator.id', $indicatorId)
            ->assertJsonPath('data.questionnaire.questions.0.indicator.code', $snapshot->indicator_code_snapshot)
            ->assertJsonPath('data.questionnaire.questions.0.indicator.name', $snapshot->indicator_name_snapshot)
            ->assertJsonPath('data.questionnaire.questions.0.indicator.scale_min', $expectedScaleMin)
            ->assertJsonPath('data.questionnaire.questions.0.indicator.scale_max', $expectedScaleMax)
            ->assertJsonPath('data.questionnaire.questions.0.indicator.weight', $expectedWeight);
    }

    public function test_manager_can_read_only_the_authorized_assessment_questionnaire(): void
    {
        [$firstSda, $firstAssessment, $firstConfiguration] = $this->createQuestionBankAssessment();
        $firstTextSnapshotId = $this->snapshotId($firstAssessment, $firstConfiguration['item_ids'][4]);
        $firstAnswer = 'Manager-visible answer for the first assessment.';
        $this->answerQuestionBank($firstSda, $firstAssessment, [
            $firstTextSnapshotId => $firstAnswer,
        ]);

        [$secondSda, $secondAssessment, $secondConfiguration] = $this->createQuestionBankAssessment();
        $secondTextSnapshotId = $this->snapshotId($secondAssessment, $secondConfiguration['item_ids'][4]);
        $secondAnswer = 'Separate answer for another assessment.';
        $this->answerQuestionBank($secondSda, $secondAssessment, [
            $secondTextSnapshotId => $secondAnswer,
        ]);

        DB::table('assessment_interviews')->insert([
            'assessment_id' => $firstAssessment->id,
            'family_relations' => 'Restricted family relation marker.',
        ]);
        DB::table('assessment_tests')->insert([
            'assessment_id' => $firstAssessment->id,
            'disc_result' => 'Restricted test result marker.',
        ]);

        $manager = $this->createActor('manager');
        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/assessments/'.$firstAssessment->id.'/questionnaire')
            ->assertOk()
            ->assertJsonPath('data.questionnaire.mode', 'QUESTION_BANK')
            ->assertJsonPath('data.questionnaire.assessment_id', $firstAssessment->id)
            ->assertJsonPath('data.questionnaire.questions.4.answer.text', $firstAnswer)
            ->assertJsonPath('data.questionnaire.items.4.answer.text', $firstAnswer)
            ->assertJsonMissingPath('data.employee')
            ->assertJsonMissingPath('data.interview.family_relations')
            ->assertJsonMissingPath('data.tests')
            ->assertJsonMissingPath('data.histories')
            ->assertDontSee($secondAnswer)
            ->assertDontSee('Restricted family relation marker.')
            ->assertDontSee('Restricted test result marker.');

        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/assessments/'.$secondAssessment->id.'/questionnaire')
            ->assertOk()
            ->assertJsonPath('data.questionnaire.assessment_id', $secondAssessment->id)
            ->assertJsonPath('data.questionnaire.questions.4.answer.text', $secondAnswer)
            ->assertDontSee($firstAnswer);

        $firstDivisionId = (int) DB::table('employees')
            ->where('id', $firstAssessment->employee_id)
            ->value('division_id');
        $otherDivisionKadiv = $this->createActor('kadiv', divisionId: $this->createDivision());
        $this->assertNotSame($firstDivisionId, (int) $otherDivisionKadiv->division_id);

        $this->actingAs($otherDivisionKadiv, 'sanctum')
            ->getJson('/api/assessments/'.$firstAssessment->id.'/questionnaire')
            ->assertNotFound()
            ->assertDontSee($firstAnswer);
    }

    public function test_question_bank_weighted_score_rounds_to_four_decimal_places(): void
    {
        [$actor, $assessment, $configuration, $extraItemId] = $this->createQuestionBankAssessment(
            indicatorWeights: ['33.33', '16.67', '25.00', '25.00'],
        );
        $firstSnapshotId = $this->snapshotId($assessment, $configuration['item_ids'][0]);
        $extraSnapshotId = $this->snapshotId($assessment, $extraItemId);
        $this->answerQuestionBank($actor, $assessment, [
            $firstSnapshotId => '1.03',
            $extraSnapshotId => '1.03',
        ]);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertOk();

        $this->assertDatabaseHas('assessment_scores', [
            'assessment_id' => $assessment->id,
            'indicator_id' => $configuration['indicator_ids'][0],
            'score' => '1.03',
            'weight_snapshot' => '33.33',
            'scale_max_snapshot' => '10.00',
            'weighted_score' => '3.4330',
        ]);
        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'score_percentage' => '56.77',
        ]);
    }

    public function test_submit_rejects_a_negative_score_that_bypassed_the_answer_request(): void
    {
        [$actor, $assessment, $configuration] = $this->createQuestionBankAssessment();
        $this->answerQuestionBank($actor, $assessment);
        $snapshotId = $this->snapshotId($assessment, $configuration['item_ids'][0]);
        $snapshotBefore = DB::table('assessment_question_snapshots')
            ->where('id', $snapshotId)
            ->first();
        $answerId = (int) DB::table('assessment_answers')
            ->where('snapshot_id', $snapshotId)
            ->value('id');
        $scoresBeforeSubmit = DB::table('assessment_scores')
            ->where('assessment_id', $assessment->id)
            ->orderBy('indicator_id')
            ->get(['indicator_id', 'score', 'weighted_score'])
            ->toArray();
        DB::table('assessment_answers')
            ->where('id', $answerId)
            ->update(['score_value' => '-1.00']);
        $auditCount = DB::table('audit_logs')->count();

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertUnprocessable();

        $this->assertDatabaseHas('assessment_answers', [
            'id' => $answerId,
            'score_value' => '-1.00',
        ]);
        $this->assertEquals(
            $scoresBeforeSubmit,
            DB::table('assessment_scores')
                ->where('assessment_id', $assessment->id)
                ->orderBy('indicator_id')
                ->get(['indicator_id', 'score', 'weighted_score'])
                ->toArray(),
        );
        $assessment->refresh();
        $this->assertSame('DRAFT', $assessment->status);
        $this->assertSame('80.00', $assessment->score_percentage);
        $snapshotAfter = DB::table('assessment_question_snapshots')
            ->where('id', $snapshotId)
            ->first();
        $this->assertEquals((array) $snapshotBefore, (array) $snapshotAfter);
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }

    public function test_unanswered_optional_score_is_excluded_and_creates_no_empty_indicator_score(): void
    {
        [$actor, $assessment, $configuration, $extraItemId] = $this->createQuestionBankAssessment(
            extraScoreRequired: false,
        );
        $firstSnapshotId = $this->snapshotId($assessment, $configuration['item_ids'][0]);
        $extraSnapshotId = $this->snapshotId($assessment, $extraItemId);

        $this->answerQuestionBank($actor, $assessment, [
            $firstSnapshotId => '8.00',
            $extraSnapshotId => null,
        ]);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertOk();

        $this->assertDatabaseHas('assessment_scores', [
            'assessment_id' => $assessment->id,
            'indicator_id' => $configuration['indicator_ids'][0],
            'score' => '8.00',
        ]);
        $this->assertDatabaseCount('assessment_scores', 4);
    }

    public function test_answer_patch_recalculates_averages_and_summary_from_answered_score_snapshots(): void
    {
        [$actor, $assessment, $configuration, $extraItemId] = $this->createQuestionBankAssessment(
            extraScoreRequired: false,
        );
        $firstSnapshotId = $this->snapshotId($assessment, $configuration['item_ids'][0]);
        $extraSnapshotId = $this->snapshotId($assessment, $extraItemId);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/question-answers', [
                'answers' => [
                    ['snapshot_id' => $firstSnapshotId, 'score' => 8],
                    ['snapshot_id' => $extraSnapshotId, 'score' => null],
                ],
            ])
            ->assertOk();

        $scoreBeforeSecondAnswer = AssessmentScore::query()
            ->where('assessment_id', $assessment->id)
            ->where('indicator_id', $configuration['indicator_ids'][0])
            ->firstOrFail();
        $this->assertSame('8.00', $scoreBeforeSecondAnswer->score);
        $this->assertSame('20.0000', $scoreBeforeSecondAnswer->weighted_score);
        $this->assertSame(1, DB::table('assessment_scores')->where('assessment_id', $assessment->id)->count());
        $assessment->refresh();
        $this->assertSame('8.00', $assessment->total_score);
        $this->assertSame('8.00', $assessment->average_score);
        $this->assertSame('20.00', $assessment->score_percentage);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/question-answers', [
                'answers' => [['snapshot_id' => $extraSnapshotId, 'score' => 10]],
            ])
            ->assertOk();

        $scoreAfterSecondAnswer = AssessmentScore::query()
            ->where('assessment_id', $assessment->id)
            ->where('indicator_id', $configuration['indicator_ids'][0])
            ->firstOrFail();
        $this->assertSame((int) $scoreBeforeSecondAnswer->id, (int) $scoreAfterSecondAnswer->id);
        $this->assertSame('9.00', $scoreAfterSecondAnswer->score);
        $this->assertSame('22.5000', $scoreAfterSecondAnswer->weighted_score);
        $this->assertSame(1, DB::table('assessment_scores')->where('assessment_id', $assessment->id)->count());
        $assessment->refresh();
        $this->assertSame('9.00', $assessment->total_score);
        $this->assertSame('9.00', $assessment->average_score);
        $this->assertSame('22.50', $assessment->score_percentage);
    }

    public function test_question_bank_resubmit_after_revision_updates_aggregate_and_audits_correction(): void
    {
        [$actor, $assessment, $configuration] = $this->createQuestionBankAssessment();
        $this->answerQuestionBank($actor, $assessment);
        $firstSnapshotId = $this->snapshotId($assessment, $configuration['item_ids'][0]);
        $indicatorId = $configuration['indicator_ids'][0];

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_KADIV');

        $scoreBeforeRevision = AssessmentScore::query()
            ->where('assessment_id', $assessment->id)
            ->where('indicator_id', $indicatorId)
            ->firstOrFail();
        $snapshot = AssessmentQuestionSnapshot::query()->findOrFail($firstSnapshotId);
        $this->assertSame('8.00', $scoreBeforeRevision->score);
        $this->assertSame('20.0000', $scoreBeforeRevision->weighted_score);

        $divisionId = (int) DB::table('employees')
            ->where('id', $assessment->employee_id)
            ->value('division_id');
        $kadiv = $this->createActor('kadiv', divisionId: $divisionId);
        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/request-revision', [
                'comments' => 'Mohon koreksi jawaban SCORE.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'PERLU_REVISI');

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/question-answers', [
                'answers' => [
                    ['snapshot_id' => $firstSnapshotId, 'score' => 10],
                ],
                'revision_reason' => 'Koreksi berdasarkan catatan reviewer.',
            ])
            ->assertOk();

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_KADIV');

        $scoreAfterRevision = AssessmentScore::query()
            ->where('assessment_id', $assessment->id)
            ->where('indicator_id', $indicatorId)
            ->firstOrFail();
        $this->assertSame((int) $scoreBeforeRevision->id, (int) $scoreAfterRevision->id);
        $this->assertSame('9.00', $scoreAfterRevision->score);
        $this->assertSame('22.5000', $scoreAfterRevision->weighted_score);
        $this->assertSame($snapshot->indicator_weight_snapshot, $scoreAfterRevision->weight_snapshot);
        $this->assertSame($snapshot->indicator_scale_min_snapshot, $scoreAfterRevision->scale_min_snapshot);
        $this->assertSame($snapshot->indicator_scale_max_snapshot, $scoreAfterRevision->scale_max_snapshot);

        foreach ($configuration['indicator_ids'] as $id) {
            $this->assertSame(
                1,
                DB::table('assessment_scores')
                    ->where('assessment_id', $assessment->id)
                    ->where('indicator_id', $id)
                    ->count(),
            );
        }

        $audit = DB::table('audit_logs')
            ->where('action', 'SCORE_CORRECTION')
            ->where('table_name', 'assessment_scores')
            ->where('record_id', $scoreAfterRevision->id)
            ->first();
        $this->assertNotNull($audit);
        $this->assertSame((int) $actor->id, (int) $audit->user_id);
        $this->assertSame((int) $scoreAfterRevision->id, (int) $audit->record_id);
        $oldData = json_decode($audit->old_data, true);
        $newData = json_decode($audit->new_data, true);
        $this->assertSame((int) $assessment->id, $oldData['assessment_id']);
        $this->assertSame((int) $assessment->id, $newData['assessment_id']);
        $this->assertSame($indicatorId, $oldData['indicator_id']);
        $this->assertSame($indicatorId, $newData['indicator_id']);
        $this->assertSame('8.00', $oldData['score']);
        $this->assertSame('9.00', $newData['score']);
        $this->assertSame('20.0000', $oldData['weighted_score']);
        $this->assertSame('22.5000', $newData['weighted_score']);
        $this->assertSame($snapshot->indicator_weight_snapshot, $oldData['weight_snapshot']);
        $this->assertSame($snapshot->indicator_weight_snapshot, $newData['weight_snapshot']);
        $this->assertSame($snapshot->indicator_scale_min_snapshot, $oldData['scale_min_snapshot']);
        $this->assertSame($snapshot->indicator_scale_min_snapshot, $newData['scale_min_snapshot']);
        $this->assertSame($snapshot->indicator_scale_max_snapshot, $oldData['scale_max_snapshot']);
        $this->assertSame($snapshot->indicator_scale_max_snapshot, $newData['scale_max_snapshot']);
    }

    public function test_legacy_submit_keeps_existing_score_rows_unchanged(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $indicatorIds = [];

        for ($index = 0; $index < 4; $index++) {
            $indicatorIds[] = $this->addIndicator($type, '25.00');
        }

        $assessment = $this->createAssessment($actor, $type);
        $scoring = app(AssessmentScoringService::class);
        foreach ($indicatorIds as $indicatorId) {
            $scoring->recordScore($actor, $assessment->id, $indicatorId, '8.00');
        }
        $scoresBeforeSubmit = DB::table('assessment_scores')
            ->where('assessment_id', $assessment->id)
            ->orderBy('indicator_id')
            ->get(['indicator_id', 'score', 'weighted_score'])
            ->toArray();

        app(AssessmentWorkflowService::class)->submit($actor, $assessment->id);

        $scoresAfterSubmit = DB::table('assessment_scores')
            ->where('assessment_id', $assessment->id)
            ->orderBy('indicator_id')
            ->get(['indicator_id', 'score', 'weighted_score'])
            ->toArray();
        $this->assertEquals($scoresBeforeSubmit, $scoresAfterSubmit);
        $this->assertDatabaseCount('assessment_scores', 4);
    }

    public function test_failure_during_aggregation_rolls_back_scores_and_audits(): void
    {
        [$actor, $assessment] = $this->createQuestionBankAssessment();
        $snapshots = DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->orderBy('id')
            ->get();
        DB::table('assessment_answers')->insert($snapshots->map(static fn ($snapshot): array => [
            'snapshot_id' => (int) $snapshot->id,
            'response_type' => $snapshot->response_type_snapshot,
            'score_value' => $snapshot->response_type_snapshot === 'SCORE' ? '8.00' : null,
            'text_value' => $snapshot->response_type_snapshot === 'TEXT' ? 'Jawaban yang valid.' : null,
            'created_at' => now(),
            'updated_at' => now(),
        ])->all());
        $historyCount = $assessment->histories()->count();
        $auditCount = DB::table('audit_logs')->count();
        $workflow = new class extends AssessmentWorkflowService
        {
            private int $scoreAuditCount = 0;

            protected function writeAudit(
                User $actor,
                string $action,
                ?string $tableName,
                ?int $recordId,
                ?array $oldData,
                ?array $newData,
            ): void {
                if ($tableName === 'assessment_scores' && ++$this->scoreAuditCount === 2) {
                    throw new \RuntimeException('Forced aggregation audit failure.');
                }

                parent::writeAudit($actor, $action, $tableName, $recordId, $oldData, $newData);
            }
        };

        try {
            $workflow->submit($actor, $assessment->id);
            $this->fail('Expected the aggregation failure to abort submission.');
        } catch (\RuntimeException $exception) {
            $this->assertSame('Forced aggregation audit failure.', $exception->getMessage());
        }

        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'status' => 'DRAFT',
            'submitted_at' => null,
        ]);
        $this->assertDatabaseCount('assessment_scores', 0);
        $this->assertSame($historyCount, $assessment->histories()->count());
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }

    public function test_answer_patch_aggregation_failure_rolls_back_answers_scores_and_audits(): void
    {
        [$actor, $assessment] = $this->createQuestionBankAssessment();
        $snapshots = DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->orderBy('id')
            ->get();
        $answers = $snapshots->map(static fn ($snapshot): array => [
            'snapshot_id' => (int) $snapshot->id,
            ($snapshot->response_type_snapshot === 'SCORE' ? 'score' : 'text') => $snapshot->response_type_snapshot === 'SCORE'
                ? '8.00'
                : 'Jawaban yang valid.',
        ])->all();
        $auditCount = DB::table('audit_logs')->count();
        $answerService = new class extends AssessmentAnswerService
        {
            private int $scoreAuditCount = 0;

            protected function writeAudit(
                User $actor,
                string $action,
                ?string $tableName,
                ?int $recordId,
                ?array $oldData,
                ?array $newData,
            ): void {
                if ($tableName === 'assessment_scores' && ++$this->scoreAuditCount === 2) {
                    throw new \RuntimeException('Forced answer aggregation audit failure.');
                }

                parent::writeAudit($actor, $action, $tableName, $recordId, $oldData, $newData);
            }
        };

        try {
            $answerService->save($actor, (int) $assessment->id, $answers);
            $this->fail('Expected the answer aggregation failure to abort the batch.');
        } catch (\RuntimeException $exception) {
            $this->assertSame('Forced answer aggregation audit failure.', $exception->getMessage());
        }

        $this->assertDatabaseCount('assessment_answers', 0);
        $this->assertDatabaseCount('assessment_scores', 0);
        $this->assertDatabaseCount('audit_logs', $auditCount);
        $assessment->refresh();
        $this->assertSame('0.00', $assessment->total_score);
        $this->assertSame('0.00', $assessment->average_score);
        $this->assertSame('0.00', $assessment->score_percentage);
    }

    /**
     * @param  array<int, string>  $indicatorWeights
     * @return array{0: User, 1: Assessment, 2: array<string, mixed>, 3: int}
     */
    private function createQuestionBankAssessment(
        bool $extraScoreRequired = true,
        bool $linkTextToFirstIndicator = false,
        array $indicatorWeights = ['25.00', '25.00', '25.00', '25.00'],
    ): array {
        $actor = $this->createActor();
        $type = $this->createType();
        $configuration = $this->createPublishedQuestionBankConfiguration(
            $type,
            $actor,
            indicatorWeights: $indicatorWeights,
            includeExtraScore: true,
            extraScoreRequired: $extraScoreRequired,
            linkTextToFirstIndicator: $linkTextToFirstIndicator,
        );

        $assessment = app(AssessmentService::class)->create($actor, [
            'employee_id' => $this->createEmployee()->id,
            'assessment_type_id' => $type->id,
        ]);

        return [$actor, $assessment, $configuration, (int) $configuration['extra_item_id']];
    }

    /**
     * @param  array<int, string|null>  $overrides
     */
    private function answerQuestionBank(User $actor, Assessment $assessment, array $overrides = []): void
    {
        $snapshots = DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->orderBy('id')
            ->get();
        $answers = [];

        foreach ($snapshots as $snapshot) {
            $snapshotId = (int) $snapshot->id;
            $value = array_key_exists($snapshotId, $overrides)
                ? $overrides[$snapshotId]
                : ($snapshot->response_type_snapshot === 'SCORE' ? '8.00' : 'Jawaban yang valid.');
            $isScore = $snapshot->response_type_snapshot === 'SCORE';
            $answers[] = [
                'snapshot_id' => $snapshotId,
                ($isScore ? 'score' : 'text') => $value,
            ];
        }

        app(AssessmentAnswerService::class)->save($actor, (int) $assessment->id, $answers);
    }

    private function snapshotId(Assessment $assessment, int $configurationItemId): int
    {
        return (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('configuration_item_id', $configurationItemId)
            ->value('id');
    }

}
