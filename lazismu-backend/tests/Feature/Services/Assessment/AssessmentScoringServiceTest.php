<?php

namespace Tests\Feature\Services\Assessment;

use App\Services\Assessment\AssessmentScoringService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class AssessmentScoringServiceTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_scores_use_indicator_snapshots_and_update_summary_atomically(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $firstIndicator = $this->addIndicator($type, '40.00');
        $secondIndicator = $this->addIndicator($type, '60.00');
        $assessment = $this->createAssessment($actor, $type);
        $service = app(AssessmentScoringService::class);

        $firstScore = $service->recordScore($actor, $assessment->id, $firstIndicator, '8.00');
        DB::table('indicators')->where('id', $firstIndicator)->update([
            'weight' => '25.00',
            'scale_max' => '20.00',
        ]);
        $secondScore = $service->recordScore($actor, $assessment->id, $secondIndicator, '5.00');

        $assessment->refresh();
        $this->assertSame('40.00', $firstScore->weight_snapshot);
        $this->assertSame('10.00', $firstScore->scale_max_snapshot);
        $this->assertSame('32.0000', $firstScore->weighted_score);
        $this->assertSame('60.00', $secondScore->weight_snapshot);
        $this->assertSame('10.00', $secondScore->scale_max_snapshot);
        $this->assertSame('30.0000', $secondScore->weighted_score);
        $this->assertSame('13.00', $assessment->total_score);
        $this->assertSame('6.50', $assessment->average_score);
        $this->assertSame('62.00', $assessment->score_percentage);
        $this->assertDatabaseCount('assessment_scores', 2);
        $this->assertDatabaseCount('audit_logs', 4);
    }

    public function test_duplicate_or_out_of_range_scores_are_rejected_without_partial_writes(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00');
        $assessment = $this->createAssessment($actor, $type);
        $service = app(AssessmentScoringService::class);

        $service->recordScore($actor, $assessment->id, $indicatorId, '8.00');

        try {
            $service->recordScore($actor, $assessment->id, $indicatorId, '8.00');
            $this->fail('Expected a duplicate score to be rejected.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('indicator_id', $exception->errors());
        }

        try {
            $service->recordScore($actor, $assessment->id, $indicatorId, '10.01');
            $this->fail('Expected a score above the indicator scale to be rejected.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('score', $exception->errors());
        }

        $this->assertDatabaseCount('assessment_scores', 1);
        $this->assertDatabaseCount('audit_logs', 3);
        $this->assertSame('80.00', $assessment->fresh()->score_percentage);
    }

    public function test_score_can_be_corrected_during_revision_with_snapshots_and_audit_preserved(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00');
        $assessment = $this->createAssessment($actor, $type);
        $service = app(AssessmentScoringService::class);
        $original = $service->recordScore($actor, $assessment->id, $indicatorId, '6.00', 'Original score');
        $this->requestAssessmentRevision($actor, $assessment);
        DB::table('indicators')->where('id', $indicatorId)->update([
            'weight' => '50.00',
            'scale_max' => '20.00',
            'is_active' => false,
        ]);

        $corrected = $service->recordScore($actor, $assessment->id, $indicatorId, '8.00', 'Corrected score');

        $this->assertSame($original->id, $corrected->id);
        $this->assertSame('8.00', $corrected->score);
        $this->assertSame('100.00', $corrected->weight_snapshot);
        $this->assertSame('10.00', $corrected->scale_max_snapshot);
        $this->assertSame('80.0000', $corrected->weighted_score);
        $this->assertDatabaseCount('assessment_scores', 1);

        $correction = DB::table('audit_logs')
            ->where('table_name', 'assessment_scores')
            ->where('action', 'SCORE_CORRECTION')
            ->first();
        $this->assertNotNull($correction);
        $this->assertSame('6.00', json_decode($correction->old_data, true)['score']);
        $this->assertSame('8.00', json_decode($correction->new_data, true)['score']);
        $this->assertSame($actor->id, (int) $correction->user_id);
    }

    public function test_score_cannot_be_recorded_for_another_type_or_by_non_sda(): void
    {
        $actor = $this->createActor();
        $kadiv = $this->createActor('kadiv');
        $type = $this->createType();
        $otherType = $this->createType();
        $indicatorId = $this->addIndicator($otherType, '100.00');
        $localIndicator = $this->addIndicator($type, '100.00');
        $assessment = $this->createAssessment($actor, $type);
        $service = app(AssessmentScoringService::class);

        try {
            $service->recordScore($actor, $assessment->id, $indicatorId, '8.00');
            $this->fail('Expected an indicator of another assessment type to be rejected.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('indicator_id', $exception->errors());
        }

        try {
            $service->recordScore($kadiv, $assessment->id, $localIndicator, '8.00');
            $this->fail('Expected a non-SDA actor to be rejected.');
        } catch (AuthorizationException) {
            $this->assertDatabaseCount('assessment_scores', 0);
        }

        $inactiveSda = $this->createActor();
        DB::table('users')->where('id', $inactiveSda->id)->update(['is_active' => false]);

        $this->expectException(AuthorizationException::class);
        $service->recordScore($inactiveSda, $assessment->id, $localIndicator, '8.00');
    }
}
