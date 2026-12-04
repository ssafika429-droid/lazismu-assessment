<?php

namespace Tests\Feature\Services\Assessment;

use App\Models\Assessment;
use App\Models\User;
use App\Services\Assessment\AssessmentAnswerService;
use App\Services\Assessment\AssessmentScoringService;
use App\Services\Assessment\AssessmentService;
use App\Services\Assessment\AssessmentWorkflowService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class AssessmentWorkflowServiceTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_complete_assessment_is_submitted_with_history_and_audit_entries(): void
    {
        [$actor, $assessment] = $this->createCompleteAssessment();

        $submitted = app(AssessmentWorkflowService::class)->submit($actor, $assessment->id);

        $this->assertSame('REVIEW_KADIV', $submitted->status);
        $this->assertNotNull($submitted->submitted_at);
        $this->assertSame(3, $submitted->histories()->count());
        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $assessment->id,
            'old_status' => 'DIAJUKAN',
            'new_status' => 'REVIEW_KADIV',
            'action' => 'FORWARDED',
        ]);
        $this->assertSame(6, DB::table('audit_logs')->count());
    }

    public function test_incomplete_assessment_cannot_be_submitted_and_remains_unchanged(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $indicator = $this->addIndicator($type, '100.00');
        $this->addIndicator($type, '0.00');
        $assessment = $this->createAssessment($actor, $type);
        app(AssessmentScoringService::class)->recordScore($actor, $assessment->id, $indicator, '8.00');

        try {
            app(AssessmentWorkflowService::class)->submit($actor, $assessment->id);
            $this->fail('Expected submission to fail when an active indicator has no score.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('scores', $exception->errors());
        }

        $assessment->refresh();
        $this->assertSame('DRAFT', $assessment->status);
        $this->assertNull($assessment->submitted_at);
        $this->assertSame(1, $assessment->histories()->count());
        $this->assertDatabaseCount('assessment_scores', 1);
    }

    public function test_question_bank_submit_rolls_back_status_and_history_when_audit_write_fails(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $this->createPublishedQuestionBankConfiguration($type, $actor);
        $assessment = app(AssessmentService::class)->create($actor, [
            'employee_id' => $this->createEmployee()->id,
            'assessment_type_id' => $type->id,
        ]);
        $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $snapshots = DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->orderBy('id')
            ->get();

        $answers = $snapshots->map(fn ($snapshot): array => [
            'snapshot_id' => (int) $snapshot->id,
            ($snapshot->response_type_snapshot === 'SCORE' ? 'score' : 'text') => $snapshot->response_type_snapshot === 'SCORE'
                ? '8.00'
                : 'Jawaban yang valid.',
        ])->all();
        app(AssessmentAnswerService::class)->save($actor, (int) $assessment->id, $answers);

        $historyCount = $assessment->histories()->count();
        $auditCount = DB::table('audit_logs')->count();
        $workflow = new class extends AssessmentWorkflowService
        {
            protected function writeAudit(
                User $actor,
                string $action,
                ?string $tableName,
                ?int $recordId,
                ?array $oldData,
                ?array $newData,
            ): void {
                throw new \RuntimeException('Forced audit write failure.');
            }
        };

        try {
            $workflow->submit($actor, $assessment->id);
            $this->fail('Expected the audit failure to abort submission.');
        } catch (\RuntimeException $exception) {
            $this->assertSame('Forced audit write failure.', $exception->getMessage());
        }

        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'status' => 'DRAFT',
            'submitted_at' => null,
        ]);
        $this->assertSame($historyCount, $assessment->histories()->count());
        $this->assertDatabaseCount('audit_logs', $auditCount);
        $this->assertDatabaseCount('notifications', 0);
    }

    public function test_submit_rolls_back_workflow_and_first_notification_when_second_notification_insert_fails(): void
    {
        [$actor, $assessment] = $this->createCompleteAssessment();
        $divisionId = (int) $assessment->employee->division_id;
        $this->createActor('kadiv', divisionId: $divisionId);
        $this->createActor('kadiv', divisionId: $divisionId);

        $assessmentBefore = DB::table('assessments')
            ->where('id', $assessment->id)
            ->first(['status', 'submitted_at', 'total_score', 'average_score', 'score_percentage']);
        $scoreRowsBefore = DB::table('assessment_scores')
            ->where('assessment_id', $assessment->id)
            ->orderBy('id')
            ->get()
            ->map(static fn (object $score): array => (array) $score)
            ->all();
        $historyCount = $assessment->histories()->count();
        $auditCount = DB::table('audit_logs')
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->count();
        $notificationInsertAttempts = 0;

        DB::connection('sqlite')->beforeExecuting(
            function (string $query) use (&$notificationInsertAttempts): void {
                if (preg_match('/^\s*insert\s+into\s+["`]?notifications["`]?(?:\s|\()/i', $query) !== 1) {
                    return;
                }

                $notificationInsertAttempts++;

                if ($notificationInsertAttempts === 2) {
                    throw new \RuntimeException('Forced notification insert failure.');
                }
            },
        );

        try {
            app(AssessmentWorkflowService::class)->submit($actor, $assessment->id);
            $this->fail('Expected the notification insert failure to abort submission.');
        } catch (\RuntimeException $exception) {
            $this->assertSame('Forced notification insert failure.', $exception->getMessage());
        }

        $this->assertSame(2, $notificationInsertAttempts);
        $this->assertEquals(
            $assessmentBefore,
            DB::table('assessments')
                ->where('id', $assessment->id)
                ->first(['status', 'submitted_at', 'total_score', 'average_score', 'score_percentage']),
        );
        $this->assertSame('DRAFT', $assessment->fresh()->status);
        $this->assertSame($historyCount, $assessment->histories()->count());
        $this->assertSame($auditCount, DB::table('audit_logs')
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->count());
        $this->assertSame(
            $scoreRowsBefore,
            DB::table('assessment_scores')
                ->where('assessment_id', $assessment->id)
                ->orderBy('id')
                ->get()
                ->map(static fn (object $score): array => (array) $score)
                ->all(),
        );
        $this->assertDatabaseCount('notifications', 0);
    }

    public function test_manager_decision_and_close_roll_back_when_notification_insert_fails(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $manager = $this->createActor('manager');
        $workflow = app(AssessmentWorkflowService::class);
        $workflow->submit($sda, $assessment->id);
        $workflow->review($kadiv, $assessment->id, ['action' => 'APPROVE']);

        $failNextNotificationInsert = true;
        DB::connection('sqlite')->beforeExecuting(
            function (string $query) use (&$failNextNotificationInsert): void {
                if (
                    ! $failNextNotificationInsert
                    || preg_match('/^\s*insert\s+into\s+["`]?notifications["`]?(?:\s|\()/i', $query) !== 1
                ) {
                    return;
                }

                $failNextNotificationInsert = false;
                throw new \RuntimeException('Forced notification insert failure.');
            },
        );

        $historyCountBeforeDecision = $assessment->histories()->count();
        $auditCountBeforeDecision = DB::table('audit_logs')
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->count();

        try {
            $workflow->review($manager, $assessment->id, ['action' => 'APPROVE']);
            $this->fail('Expected the final-decision notification failure to abort review.');
        } catch (\RuntimeException $exception) {
            $this->assertSame('Forced notification insert failure.', $exception->getMessage());
        }

        $this->assertFalse($failNextNotificationInsert);
        $this->assertSame('REVIEW_MANAGER', $assessment->fresh()->status);
        $this->assertSame(1, $assessment->reviews()->count());
        $this->assertSame($historyCountBeforeDecision, $assessment->histories()->count());
        $this->assertSame($auditCountBeforeDecision, DB::table('audit_logs')
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->count());
        $this->assertDatabaseMissing('notifications', [
            'assessment_id' => $assessment->id,
            'type' => 'ASSESSMENT_FINAL_DECISION',
        ]);

        $workflow->review($manager, $assessment->id, ['action' => 'APPROVE']);
        $this->assertSame('DISETUJUI', $assessment->fresh()->status);

        $historyCountBeforeClose = $assessment->histories()->count();
        $auditCountBeforeClose = DB::table('audit_logs')
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->count();
        $failNextNotificationInsert = true;

        try {
            $workflow->close($manager, $assessment->id);
            $this->fail('Expected the closure notification failure to abort closing.');
        } catch (\RuntimeException $exception) {
            $this->assertSame('Forced notification insert failure.', $exception->getMessage());
        }

        $this->assertFalse($failNextNotificationInsert);
        $this->assertSame('DISETUJUI', $assessment->fresh()->status);
        $this->assertNull($assessment->fresh()->completed_at);
        $this->assertSame($historyCountBeforeClose, $assessment->histories()->count());
        $this->assertSame($auditCountBeforeClose, DB::table('audit_logs')
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->count());
        $this->assertDatabaseMissing('notifications', [
            'assessment_id' => $assessment->id,
            'type' => 'ASSESSMENT_CLOSED',
        ]);
    }

    public function test_assessment_with_active_weights_not_totaling_one_hundred_cannot_be_submitted(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $first = $this->addIndicator($type, '40.00');
        $second = $this->addIndicator($type, '50.00');
        $assessment = $this->createAssessment($actor, $type);
        $scoring = app(AssessmentScoringService::class);
        $scoring->recordScore($actor, $assessment->id, $first, '8.00');
        $scoring->recordScore($actor, $assessment->id, $second, '8.00');

        try {
            app(AssessmentWorkflowService::class)->submit($actor, $assessment->id);
            $this->fail('Expected incomplete indicator weights to prevent submission.');
        } catch (ValidationException $exception) {
            $this->assertSame(
                'Total bobot indikator snapshot harus tepat 100%.',
                $exception->errors()['scores'][0],
            );
        }

        $assessment->refresh();
        $this->assertSame('DRAFT', $assessment->status);
        $this->assertNull($assessment->submitted_at);
        $this->assertSame(1, $assessment->histories()->count());
    }

    public function test_kadiv_and_manager_reviews_follow_role_transitions_and_complete_approval(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $workflow = app(AssessmentWorkflowService::class);
        $workflow->submit($sda, $assessment->id);

        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $afterKadiv = $workflow->review($kadiv, $assessment->id, [
            'action' => 'APPROVE',
            'comments' => 'Disetujui untuk diteruskan.',
        ]);

        $this->assertSame('REVIEW_MANAGER', $afterKadiv->status);
        $this->assertDatabaseHas('assessment_reviews', [
            'assessment_id' => $assessment->id,
            'reviewer_id' => $kadiv->id,
            'reviewer_role' => 'kadiv',
            'action' => 'APPROVE',
        ]);

        $manager = $this->createActor('manager');
        $approved = $workflow->review($manager, $assessment->id, [
            'action' => 'APPROVE',
        ]);

        $this->assertSame('DISETUJUI', $approved->status);
        $this->assertNull($approved->completed_at);
        $this->assertSame(2, $approved->reviews()->count());
        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $assessment->id,
            'old_status' => 'REVIEW_MANAGER',
            'new_status' => 'DISETUJUI',
            'action' => 'APPROVE_MANAGER',
        ]);
    }

    public function test_review_role_mismatch_and_revision_transition_are_enforced(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $workflow = app(AssessmentWorkflowService::class);
        $workflow->submit($sda, $assessment->id);
        $manager = $this->createActor('manager');

        try {
            $workflow->review($manager, $assessment->id, ['action' => 'APPROVE']);
            $this->fail('Expected a manager to be refused during Kadiv review.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('assessment', $exception->errors());
        }

        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $revised = $workflow->review($kadiv, $assessment->id, [
            'action' => 'REVISION',
            'comments' => 'Mohon lengkapi dokumen.',
        ]);

        $this->assertSame('PERLU_REVISI', $revised->status);
        $this->assertDatabaseHas('assessment_reviews', [
            'assessment_id' => $assessment->id,
            'reviewer_role' => 'kadiv',
            'action' => 'REVISION',
        ]);
        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $assessment->id,
            'new_status' => 'PERLU_REVISI',
            'action' => 'REQUEST_REVISION',
        ]);
    }

    public function test_service_rejects_revision_without_a_non_whitespace_comment(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $workflow = app(AssessmentWorkflowService::class);
        $workflow->submit($sda, $assessment->id);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $historyCount = $assessment->histories()->count();
        $auditCount = DB::table('audit_logs')->count();

        foreach ([
            ['action' => 'REVISION'],
            ['action' => 'REVISION', 'comments' => " \t\n\u{00A0}"],
        ] as $attributes) {
            try {
                $workflow->review($kadiv, $assessment->id, $attributes);
                $this->fail('Expected revision without a reason to be rejected.');
            } catch (ValidationException $exception) {
                $this->assertArrayHasKey('comments', $exception->errors());
            }
        }

        $this->assertSame('REVIEW_KADIV', $assessment->fresh()->status);
        $this->assertSame(0, $assessment->reviews()->count());
        $this->assertSame($historyCount, $assessment->histories()->count());
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }

    public function test_non_reviewer_cannot_review(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $workflow = app(AssessmentWorkflowService::class);
        $workflow->submit($sda, $assessment->id);

        $this->expectException(AuthorizationException::class);
        $workflow->review($sda, $assessment->id, ['action' => 'APPROVE']);
    }

    public function test_kadiv_cannot_reject_directly_through_workflow_service_without_side_effects(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $workflow = app(AssessmentWorkflowService::class);
        $workflow->submit($sda, $assessment->id);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $initialHistoryCount = $assessment->histories()->count();
        $initialAuditCount = DB::table('audit_logs')
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->count();

        try {
            $workflow->review($kadiv, $assessment->id, ['action' => 'REJECT']);
            $this->fail('Expected Kadiv to be forbidden from rejecting an assessment.');
        } catch (AuthorizationException) {
            $this->assertSame('REVIEW_KADIV', $assessment->fresh()->status);
            $this->assertSame(0, $assessment->reviews()->count());
            $this->assertSame($initialHistoryCount, $assessment->histories()->count());
            $this->assertSame($initialAuditCount, DB::table('audit_logs')
                ->where('table_name', 'assessments')
                ->where('record_id', $assessment->id)
                ->count());
        }
    }

    public function test_manager_cannot_reject_before_manager_review_stage_without_side_effects(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $workflow = app(AssessmentWorkflowService::class);
        $workflow->submit($sda, $assessment->id);
        $manager = $this->createActor('manager');
        $initialHistoryCount = $assessment->histories()->count();
        $initialAuditCount = DB::table('audit_logs')
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->count();

        try {
            $workflow->review($manager, $assessment->id, ['action' => 'REJECT']);
            $this->fail('Expected Manager rejection to require the Manager review stage.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('assessment', $exception->errors());
            $this->assertSame('REVIEW_KADIV', $assessment->fresh()->status);
            $this->assertSame(0, $assessment->reviews()->count());
            $this->assertSame($initialHistoryCount, $assessment->histories()->count());
            $this->assertSame($initialAuditCount, DB::table('audit_logs')
                ->where('table_name', 'assessments')
                ->where('record_id', $assessment->id)
                ->count());
        }
    }

    public function test_manager_rejection_records_review_and_terminal_status(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $workflow = app(AssessmentWorkflowService::class);
        $workflow->submit($sda, $assessment->id);
        $workflow->review(
            $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id),
            $assessment->id,
            ['action' => 'APPROVE'],
        );

        $rejected = $workflow->review($this->createActor('manager'), $assessment->id, [
            'action' => 'REJECT',
            'comments' => 'Tidak memenuhi kriteria.',
        ]);

        $this->assertSame('DITOLAK', $rejected->status);
        $this->assertNull($rejected->completed_at);
        $this->assertDatabaseHas('assessment_reviews', [
            'assessment_id' => $assessment->id,
            'reviewer_role' => 'manager',
            'action' => 'REJECT',
        ]);
        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $assessment->id,
            'new_status' => 'DITOLAK',
            'action' => 'REJECT',
        ]);
    }

    public function test_sda_cannot_close_approved_assessment(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $workflow = app(AssessmentWorkflowService::class);
        $workflow->submit($sda, $assessment->id);
        $workflow->review(
            $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id),
            $assessment->id,
            ['action' => 'APPROVE'],
        );
        $approved = $workflow->review($this->createActor('manager'), $assessment->id, ['action' => 'APPROVE']);
        $this->assertSame('DISETUJUI', $approved->status);
        $this->assertNull($approved->completed_at);
        $this->assertNull($approved->completed_at);

        try {
            $workflow->close($sda, $assessment->id);
            $this->fail('Expected SDA to be forbidden from closing an approved assessment.');
        } catch (AuthorizationException) {
            $assessment->refresh();
            $this->assertSame('DISETUJUI', $assessment->status);
            $this->assertNull($assessment->completed_at);
            $this->assertDatabaseMissing('assessment_histories', [
                'assessment_id' => $assessment->id,
                'new_status' => 'SELESAI',
                'action' => 'CLOSE',
            ]);
        }
    }

    public function test_manager_can_close_approved_assessment(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $workflow = app(AssessmentWorkflowService::class);
        $workflow->submit($sda, $assessment->id);
        $workflow->review(
            $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id),
            $assessment->id,
            ['action' => 'APPROVE'],
        );
        $manager = $this->createActor('manager');
        $workflow->review($manager, $assessment->id, ['action' => 'APPROVE']);

        $closed = $workflow->close($manager, $assessment->id);

        $this->assertSame('SELESAI', $closed->status);
        $this->assertNotNull($closed->completed_at);
        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $assessment->id,
            'old_status' => 'DISETUJUI',
            'new_status' => 'SELESAI',
            'action' => 'CLOSE',
        ]);
    }

    public function test_kadiv_cannot_close_approved_assessment(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $workflow = app(AssessmentWorkflowService::class);
        $workflow->submit($sda, $assessment->id);
        $workflow->review(
            $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id),
            $assessment->id,
            ['action' => 'APPROVE'],
        );
        $workflow->review($this->createActor('manager'), $assessment->id, ['action' => 'APPROVE']);

        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);

        $this->expectException(AuthorizationException::class);
        $workflow->close($kadiv, $assessment->id);
    }

    public function test_kadiv_can_access_same_division_but_not_other_divisions(): void
    {
        $divisionId = $this->createDivision();
        $kadiv = $this->createActor('kadiv', divisionId: $divisionId);
        $sameDivisionAssessment = $this->createAssessment(
            $this->createActor(),
            $this->createType(),
            $this->createEmployee($divisionId),
        );
        $otherDivisionAssessment = $this->createAssessment(
            $this->createActor(),
            $this->createType(),
            $this->createEmployee(),
        );
        $workflow = app(AssessmentWorkflowService::class);

        $workflow->assertCanAccessAssessment($kadiv, $sameDivisionAssessment);

        $this->expectException(AuthorizationException::class);
        $workflow->assertCanAccessAssessment($kadiv, $otherDivisionAssessment);
    }

    public function test_sda_can_access_assessments_across_divisions(): void
    {
        $sda = $this->createActor('sda');
        $assessment = $this->createAssessment(
            $this->createActor(),
            $this->createType(),
            $this->createEmployee(),
        );

        app(AssessmentWorkflowService::class)->assertCanAccessAssessment($sda, $assessment);
        $this->assertSame('DRAFT', $assessment->status);
    }

    /**
     * @return array{0: User, 1: Assessment}
     */
    private function createCompleteAssessment(): array
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $first = $this->addIndicator($type, '40.00');
        $second = $this->addIndicator($type, '60.00');
        $assessment = $this->createAssessment($actor, $type);
        $scoring = app(AssessmentScoringService::class);
        $scoring->recordScore($actor, $assessment->id, $first, '8.00');
        $scoring->recordScore($actor, $assessment->id, $second, '8.00');

        return [$actor, $assessment->fresh()];
    }
}
