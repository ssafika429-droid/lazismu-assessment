<?php

namespace Tests\Feature\Services\Assessment;

use App\Exceptions\QuestionConfigurationNotPublishedException;
use App\Models\Assessment;
use App\Models\AssessmentAttendance;
use App\Models\AssessmentType;
use App\Models\AuditLog;
use App\Models\User;
use App\Services\Assessment\AssessmentService;
use App\Services\QuestionBank\QuestionBankPublicationValidator;
use App\Services\QuestionBank\QuestionBankQuestionService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class AssessmentServiceTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_sda_creates_draft_with_history_and_audit_records(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $employee = $this->createEmployee();
        $this->createPublishedQuestionBankConfiguration($type, $actor);

        $assessment = app(AssessmentService::class)->create($actor, [
            'employee_id' => $employee->id,
            'assessment_type_id' => $type->id,
        ]);

        $this->assertSame('DRAFT', $assessment->status);
        $this->assertMatchesRegularExpression('/^ASM-\d{4}-\d{4}$/', $assessment->assessment_code);
        $this->assertSame($actor->id, $assessment->created_by);
        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $assessment->id,
            'old_status' => null,
            'new_status' => 'DRAFT',
            'action' => 'CREATE',
            'performed_by' => $actor->id,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'table_name' => 'assessments',
            'record_id' => $assessment->id,
            'action' => 'CREATE',
        ]);
    }

    public function test_inactive_assessment_type_is_rejected_without_creating_records(): void
    {
        $actor = $this->createActor();
        $type = $this->createType(active: false);
        $employee = $this->createEmployee();

        try {
            app(AssessmentService::class)->create($actor, [
                'employee_id' => $employee->id,
                'assessment_type_id' => $type->id,
            ]);
            $this->fail('Expected an inactive assessment type to be rejected.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('assessment_type_id', $exception->errors());
        }

        $this->assertDatabaseCount('assessments', 0);
        $this->assertDatabaseCount('assessment_histories', 0);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_duplicate_employee_type_and_period_is_rejected_without_partial_records(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $employee = $this->createEmployee();
        $periodId = $this->createPeriod();
        $this->createPublishedQuestionBankConfiguration($type, $actor);
        $service = app(AssessmentService::class);
        $attributes = [
            'employee_id' => $employee->id,
            'assessment_type_id' => $type->id,
            'assessment_period_id' => $periodId,
        ];
        $service->create($actor, $attributes);
        $auditCountAfterFirstCreate = DB::table('audit_logs')->count();

        try {
            $service->create($actor, $attributes);
            $this->fail('Expected a duplicate employee, type, and period tuple to be rejected.');
        } catch (ValidationException $exception) {
            $this->assertSame(
                'Asesmen untuk karyawan, jenis, dan periode tersebut sudah tercatat.',
                $exception->errors()['employee_id'][0],
            );
        }

        $this->assertDatabaseCount('assessments', 1);
        $this->assertDatabaseCount('assessment_histories', 1);
        $this->assertSame($auditCountAfterFirstCreate, DB::table('audit_logs')->count());
    }

    public function test_different_employee_type_or_period_combinations_can_be_created(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $otherType = $this->createType();
        $employee = $this->createEmployee();
        $period = $this->createPeriod();
        $otherPeriod = $this->createPeriod();
        $this->createPublishedQuestionBankConfiguration($type, $actor);
        $this->createPublishedQuestionBankConfiguration($otherType, $actor);
        $service = app(AssessmentService::class);

        $first = $service->create($actor, [
            'employee_id' => $employee->id,
            'assessment_type_id' => $type->id,
            'assessment_period_id' => $period,
        ]);
        $differentPeriod = $service->create($actor, [
            'employee_id' => $employee->id,
            'assessment_type_id' => $type->id,
            'assessment_period_id' => $otherPeriod,
        ]);
        $differentType = $service->create($actor, [
            'employee_id' => $employee->id,
            'assessment_type_id' => $otherType->id,
            'assessment_period_id' => $period,
        ]);

        $this->assertNotSame($first->assessment_code, $differentPeriod->assessment_code);
        $this->assertNotSame($differentPeriod->assessment_code, $differentType->assessment_code);
        $this->assertDatabaseCount('assessments', 3);
    }

    public function test_null_period_is_part_of_duplicate_assessment_identity(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $employee = $this->createEmployee();
        $this->createPublishedQuestionBankConfiguration($type, $actor);
        $service = app(AssessmentService::class);
        $attributes = [
            'employee_id' => $employee->id,
            'assessment_type_id' => $type->id,
        ];
        $service->create($actor, $attributes);

        try {
            $service->create($actor, $attributes);
            $this->fail('Expected duplicate assessments without a period to be rejected.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('employee_id', $exception->errors());
        }

        $this->assertDatabaseCount('assessments', 1);
    }

    public function test_assessment_codes_are_generated_sequentially_and_uniquely(): void
    {
        $this->travelTo(now()->setDate(2026, 10, 5)->setTime(13, 34));
        $actor = $this->createActor();
        $type = $this->createType();
        $otherType = $this->createType();
        $this->createPublishedQuestionBankConfiguration($type, $actor);
        $this->createPublishedQuestionBankConfiguration($otherType, $actor);
        $service = new class(app(QuestionBankPublicationValidator::class)) extends AssessmentService
        {
            public array $lockedTypeIds = [];

            public int $sequenceLockCount = 0;

            protected function withAssessmentCreationLock(int $assessmentTypeId, callable $callback): mixed
            {
                $this->lockedTypeIds[] = $assessmentTypeId;

                return parent::withAssessmentCreationLock($assessmentTypeId, $callback);
            }

            protected function lockAssessmentCodeSequence(): AssessmentType
            {
                $sequenceLock = parent::lockAssessmentCodeSequence();
                $this->sequenceLockCount++;

                return $sequenceLock;
            }
        };

        $first = $service->create($actor, [
            'employee_id' => $this->createEmployee()->id,
            'assessment_type_id' => $type->id,
        ]);
        $second = $service->create($actor, [
            'employee_id' => $this->createEmployee()->id,
            'assessment_type_id' => $otherType->id,
        ]);

        $this->assertSame('ASM-2026-0001', $first->assessment_code);
        $this->assertSame('ASM-2026-0002', $second->assessment_code);
        $this->assertSame($otherType->id, $second->assessment_type_id);
        $this->assertSame([$type->id, $otherType->id], $service->lockedTypeIds);
        $this->assertSame(2, $service->sequenceLockCount);
        $this->assertSame(2, DB::table('assessments')->distinct('assessment_code')->count('assessment_code'));
    }

    public function test_create_requires_a_published_configuration_without_partial_records(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();

        try {
            app(AssessmentService::class)->create($actor, [
                'employee_id' => $this->createEmployee()->id,
                'assessment_type_id' => $type->id,
            ]);
            $this->fail('Expected a missing published configuration to return a conflict.');
        } catch (QuestionConfigurationNotPublishedException $exception) {
            $this->assertSame(409, $exception->getStatusCode());
        }

        $this->assertDatabaseCount('assessments', 0);
        $this->assertDatabaseCount('assessment_question_snapshots', 0);
        $this->assertDatabaseCount('assessment_histories', 0);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_create_snapshots_the_published_questionnaire_and_indicator_values(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $configuration = $this->createPublishedQuestionBankConfiguration($type, $actor);

        $assessment = app(AssessmentService::class)->create($actor, [
            'employee_id' => $this->createEmployee()->id,
            'assessment_type_id' => $type->id,
        ]);
        $snapshot = DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('configuration_item_id', $configuration['item_ids'][0])
            ->first();

        $this->assertNotNull($snapshot);
        $this->assertSame('Question 1', $snapshot->prompt_snapshot);
        $this->assertSame('SCORE', $snapshot->response_type_snapshot);
        $this->assertSame(1, (int) $snapshot->is_required_snapshot);
        $this->assertSame(1, (int) $snapshot->display_order_snapshot);
        $this->assertEquals(1.00, $snapshot->question_scale_min_snapshot);
        $this->assertEquals(10.00, $snapshot->question_scale_max_snapshot);
        $this->assertSame($configuration['indicator_ids'][0], (int) $snapshot->indicator_id);
        $indicator = DB::table('indicators')->where('id', $configuration['indicator_ids'][0])->first();
        $this->assertSame($indicator->indicator_code, $snapshot->indicator_code_snapshot);
        $this->assertSame($indicator->name, $snapshot->indicator_name_snapshot);
        $this->assertEquals(25.00, $snapshot->indicator_weight_snapshot);
        $textSnapshot = DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('configuration_item_id', $configuration['item_ids'][4])
            ->first();

        $this->assertNotNull($textSnapshot);
        $this->assertSame('TEXT', $textSnapshot->response_type_snapshot);
        $this->assertNull($textSnapshot->question_scale_min_snapshot);
        $this->assertNull($textSnapshot->question_scale_max_snapshot);
        $this->assertNull($textSnapshot->indicator_id);
        $this->assertNull($textSnapshot->indicator_weight_snapshot);
        $this->assertSame(5, DB::table('assessment_question_snapshots')->where('assessment_id', $assessment->id)->count());
    }

    public function test_published_configuration_remains_usable_after_a_question_is_archived(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $configuration = $this->createPublishedQuestionBankConfiguration($type, $actor);
        app(QuestionBankQuestionService::class)->archiveQuestion(
            $actor,
            $configuration['question_ids'][0],
        );

        $assessment = app(AssessmentService::class)->create($actor, [
            'employee_id' => $this->createEmployee()->id,
            'assessment_type_id' => $type->id,
        ]);

        $this->assertDatabaseCount('assessment_question_snapshots', 5);
        $this->assertDatabaseHas('assessment_question_snapshots', [
            'assessment_id' => $assessment->id,
            'question_version_id' => DB::table('question_versions')
                ->where('question_id', $configuration['question_ids'][0])
                ->value('id'),
        ]);
    }

    public function test_create_rolls_back_assessment_and_snapshots_when_later_transaction_work_fails(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $configuration = $this->createPublishedQuestionBankConfiguration($type, $actor);
        $configurationBefore = (array) DB::table('question_bank_configurations')
            ->where('id', $configuration['configuration_id'])
            ->first();
        $itemsBefore = DB::table('question_bank_configuration_items')
            ->where('configuration_id', $configuration['configuration_id'])
            ->orderBy('id')
            ->get()
            ->map(static fn ($item): array => (array) $item)
            ->all();
        $assessmentCountBefore = DB::table('assessments')->count();
        $snapshotCountBefore = DB::table('assessment_question_snapshots')->count();
        $historyCountBefore = DB::table('assessment_histories')->count();
        $auditCountBefore = DB::table('audit_logs')->count();

        $service = new class(app(QuestionBankPublicationValidator::class)) extends AssessmentService
        {
            public ?int $assessmentIdBeforeFailure = null;

            public bool $assessmentWasInsertedBeforeFailure = false;

            public int $snapshotCountBeforeFailure = 0;

            protected function storeIndicatorSnapshot(User $actor, Assessment $assessment, array $definitions): void
            {
                $this->assessmentIdBeforeFailure = (int) $assessment->id;
                $this->assessmentWasInsertedBeforeFailure = Assessment::query()
                    ->whereKey($assessment->id)
                    ->exists();
                $this->snapshotCountBeforeFailure = DB::table('assessment_question_snapshots')
                    ->where('assessment_id', $assessment->id)
                    ->count();

                throw new RuntimeException('Force rollback after assessment snapshots were written.');
            }
        };

        try {
            $service->create($actor, [
                'employee_id' => $this->createEmployee()->id,
                'assessment_type_id' => $type->id,
            ]);
            $this->fail('Expected the injected post-snapshot failure.');
        } catch (RuntimeException $exception) {
            $this->assertSame(
                'Force rollback after assessment snapshots were written.',
                $exception->getMessage(),
            );
        }

        $this->assertTrue($service->assessmentWasInsertedBeforeFailure);
        $this->assertSame(5, $service->snapshotCountBeforeFailure);
        $this->assertNotNull($service->assessmentIdBeforeFailure);
        $this->assertDatabaseMissing('assessments', ['id' => $service->assessmentIdBeforeFailure]);
        $this->assertSame($assessmentCountBefore, DB::table('assessments')->count());
        $this->assertSame($snapshotCountBefore, DB::table('assessment_question_snapshots')->count());
        $this->assertSame($historyCountBefore, DB::table('assessment_histories')->count());
        $this->assertSame($auditCountBefore, DB::table('audit_logs')->count());

        $configurationAfter = (array) DB::table('question_bank_configurations')
            ->where('id', $configuration['configuration_id'])
            ->first();
        $itemsAfter = DB::table('question_bank_configuration_items')
            ->where('configuration_id', $configuration['configuration_id'])
            ->orderBy('id')
            ->get()
            ->map(static fn ($item): array => (array) $item)
            ->all();

        $this->assertSame('PUBLISHED', $configurationAfter['status']);
        $this->assertSame($configurationBefore, $configurationAfter);
        $this->assertSame($itemsBefore, $itemsAfter);
    }

    public function test_attendance_percentage_counts_permit_as_attendance(): void
    {
        $actor = $this->createActor();
        $assessment = $this->createAssessment($actor, $this->createType());
        $attendance = app(AssessmentService::class)->recordAttendance($actor, $assessment->id, [
            'period_name' => 'Periode uji',
            'work_days' => 10,
            'present' => 8,
            'permit' => 2,
            'sick' => 0,
            'business_trip_days' => 0,
            'leave_days' => 0,
            'alpha' => 0,
            'late' => 0,
            'notes' => 'Diinput sesuai hasil rekap.',
        ]);

        $this->assertInstanceOf(AssessmentAttendance::class, $attendance);
        $this->assertSame('100.00', $attendance->attendance_percentage);
    }

    public function test_attendance_audit_records_only_created_and_changed_values(): void
    {
        $actor = $this->createActor();
        $assessment = $this->createAssessment($actor, $this->createType());
        $service = app(AssessmentService::class);
        $initial = [
            'work_days' => 10,
            'present' => 8,
            'permit' => 1,
            'sick' => 0,
            'business_trip_days' => 0,
            'leave_days' => 0,
            'alpha' => 1,
            'late' => 0,
        ];

        $attendance = $service->recordAttendance($actor, $assessment->id, $initial);
        $createdAudit = DB::table('audit_logs')
            ->where('table_name', 'assessment_attendance')
            ->where('record_id', $attendance->id)
            ->first();

        $this->assertNull($createdAudit->old_data);
        $createdData = json_decode($createdAudit->new_data, true, flags: JSON_THROW_ON_ERROR);
        $this->assertSame([...array_keys($initial), 'attendance_percentage'], $createdData['fields']);
        $this->assertSame(8, $createdData['values']['present']);
        $this->assertSame('90.00', $createdData['values']['attendance_percentage']);
        $this->assertSame($actor->id, (int) $createdAudit->user_id);
        $this->assertNotNull($createdAudit->created_at);

        $updated = $service->recordAttendance($actor, $assessment->id, [
            ...$initial,
            'present' => 7,
        ]);
        $updatedAudit = DB::table('audit_logs')
            ->where('table_name', 'assessment_attendance')
            ->where('record_id', $updated->id)
            ->where('action', 'UPDATE')
            ->first();
        $oldData = json_decode($updatedAudit->old_data, true, flags: JSON_THROW_ON_ERROR);
        $newData = json_decode($updatedAudit->new_data, true, flags: JSON_THROW_ON_ERROR);

        $this->assertSame(['present', 'attendance_percentage'], $oldData['fields']);
        $this->assertSame(['present' => 8, 'attendance_percentage' => '90.00'], $oldData['values']);
        $this->assertSame(['present', 'attendance_percentage'], $newData['fields']);
        $this->assertSame(['present' => 7, 'attendance_percentage' => '80.00'], $newData['values']);
    }

    public function test_attendance_percentage_counts_sick_days_as_attendance(): void
    {
        $actor = $this->createActor();
        $assessment = $this->createAssessment($actor, $this->createType());

        $attendance = app(AssessmentService::class)->recordAttendance($actor, $assessment->id, [
            'work_days' => 10,
            'present' => 8,
            'permit' => 0,
            'sick' => 2,
            'business_trip_days' => 0,
            'leave_days' => 0,
            'alpha' => 0,
            'late' => 0,
        ]);

        $this->assertSame('100.00', $attendance->attendance_percentage);
    }

    public function test_attendance_percentage_counts_business_trip_as_attendance(): void
    {
        $actor = $this->createActor();
        $assessment = $this->createAssessment($actor, $this->createType());

        $attendance = app(AssessmentService::class)->recordAttendance($actor, $assessment->id, [
            'work_days' => 10,
            'present' => 8,
            'permit' => 0,
            'sick' => 0,
            'business_trip_days' => 2,
            'leave_days' => 0,
            'alpha' => 0,
            'late' => 0,
        ]);

        $this->assertSame('100.00', $attendance->attendance_percentage);
    }

    public function test_attendance_percentage_uses_the_confirmed_formula(): void
    {
        $actor = $this->createActor();
        $assessment = $this->createAssessment($actor, $this->createType());

        $attendance = app(AssessmentService::class)->recordAttendance($actor, $assessment->id, [
            'work_days' => 7,
            'present' => 3,
            'permit' => 1,
            'sick' => 0,
            'business_trip_days' => 0,
            'leave_days' => 1,
            'alpha' => 2,
            'late' => 0,
        ]);

        $this->assertSame('57.14', $attendance->attendance_percentage);
    }

    public function test_attendance_rejects_zero_work_days_and_attendance_over_one_hundred_percent(): void
    {
        $actor = $this->createActor();
        $assessment = $this->createAssessment($actor, $this->createType());
        $service = app(AssessmentService::class);
        $baseData = [
            'present' => 1,
            'permit' => 0,
            'sick' => 0,
            'business_trip_days' => 0,
            'leave_days' => 0,
            'alpha' => 0,
            'late' => 0,
        ];

        foreach ([['work_days' => 0], ['work_days' => 1, 'present' => 2]] as $invalidData) {
            try {
                $service->recordAttendance($actor, $assessment->id, [
                    ...$baseData,
                    ...$invalidData,
                ]);
                $this->fail('Expected an invalid attendance calculation to be rejected.');
            } catch (ValidationException $exception) {
                $this->assertNotEmpty($exception->errors());
            }
        }

        $this->assertDatabaseCount('assessment_attendance', 0);
    }

    public function test_interview_and_test_records_are_updated_without_duplicates(): void
    {
        $actor = $this->createActor();
        $assessment = $this->createAssessment($actor, $this->createType());
        $service = app(AssessmentService::class);

        $interview = $service->saveInterview($actor, $assessment->id, [
            'commitment' => 'Initial response',
        ]);
        $updatedInterview = $service->saveInterview($actor, $assessment->id, [
            'commitment' => 'Revised response',
        ]);
        $tests = $service->saveTests($actor, $assessment->id, [
            'disc_result' => 'DISC result',
        ]);
        $updatedTests = $service->saveTests($actor, $assessment->id, [
            'disc_result' => 'Updated DISC result',
        ]);

        $this->assertSame($interview->id, $updatedInterview->id);
        $this->assertSame('Revised response', $updatedInterview->commitment);
        $this->assertSame($tests->id, $updatedTests->id);
        $this->assertSame('Updated DISC result', $updatedTests->disc_result);
        $this->assertDatabaseCount('assessment_interviews', 1);
        $this->assertDatabaseCount('assessment_tests', 1);
        $this->assertSame(6, DB::table('audit_logs')->count());

        $interviewAudits = DB::table('audit_logs')
            ->where('table_name', 'assessment_interviews')
            ->orderBy('id')
            ->get();
        $interviewCreated = json_decode($interviewAudits[0]->new_data, true, flags: JSON_THROW_ON_ERROR);
        $interviewUpdatedOld = json_decode($interviewAudits[1]->old_data, true, flags: JSON_THROW_ON_ERROR);
        $interviewUpdatedNew = json_decode($interviewAudits[1]->new_data, true, flags: JSON_THROW_ON_ERROR);

        $this->assertNull($interviewAudits[0]->old_data);
        $this->assertSame(['commitment'], $interviewCreated['fields']);
        $this->assertSame(['commitment' => 'Initial response'], $interviewCreated['values']);
        $this->assertSame(['commitment' => 'Initial response'], $interviewUpdatedOld['values']);
        $this->assertSame(['commitment' => 'Revised response'], $interviewUpdatedNew['values']);

        $testAudits = DB::table('audit_logs')
            ->where('table_name', 'assessment_tests')
            ->orderBy('id')
            ->get();
        $testCreated = json_decode($testAudits[0]->new_data, true, flags: JSON_THROW_ON_ERROR);
        $testUpdatedOld = json_decode($testAudits[1]->old_data, true, flags: JSON_THROW_ON_ERROR);
        $testUpdatedNew = json_decode($testAudits[1]->new_data, true, flags: JSON_THROW_ON_ERROR);

        $this->assertNull($testAudits[0]->old_data);
        $this->assertSame(['disc_result'], $testCreated['fields']);
        $this->assertSame(['disc_result' => 'DISC result'], $testCreated['values']);
        $this->assertSame(['disc_result' => 'DISC result'], $testUpdatedOld['values']);
        $this->assertSame(['disc_result' => 'Updated DISC result'], $testUpdatedNew['values']);
    }

    public function test_unchanged_field_updates_do_not_create_empty_audit_records(): void
    {
        $actor = $this->createActor();
        $assessment = $this->createAssessment($actor, $this->createType());
        $service = app(AssessmentService::class);

        $service->saveInterview($actor, $assessment->id, ['commitment' => 'Same response']);
        $service->saveInterview($actor, $assessment->id, ['commitment' => 'Same response']);

        $this->assertSame(
            1,
            DB::table('audit_logs')->where('table_name', 'assessment_interviews')->count(),
        );
    }

    public function test_field_audit_write_rolls_back_with_the_enclosing_transaction(): void
    {
        $actor = $this->createActor();
        $assessment = $this->createAssessment($actor, $this->createType());

        try {
            DB::transaction(function () use ($actor, $assessment): void {
                app(AssessmentService::class)->saveInterview($actor, $assessment->id, [
                    'commitment' => 'Transactional response',
                ]);

                throw new RuntimeException('Force outer transaction rollback.');
            });
        } catch (RuntimeException $exception) {
            $this->assertSame('Force outer transaction rollback.', $exception->getMessage());
        }

        $this->assertDatabaseCount('assessment_interviews', 0);
        $this->assertDatabaseCount('audit_logs', 2);
        $this->assertDatabaseMissing('audit_logs', [
            'table_name' => 'assessment_interviews',
        ]);
    }

    public function test_historical_field_audit_shape_remains_readable(): void
    {
        $actor = $this->createActor();
        $auditId = DB::table('audit_logs')->insertGetId([
            'user_id' => $actor->id,
            'action' => 'UPDATE',
            'table_name' => 'assessment_interviews',
            'record_id' => 1,
            'old_data' => json_encode(['fields' => ['commitment']], JSON_THROW_ON_ERROR),
            'new_data' => json_encode(['fields' => ['commitment']], JSON_THROW_ON_ERROR),
            'created_at' => now(),
        ]);
        $audit = AuditLog::query()->findOrFail($auditId);

        $this->assertSame(['commitment'], $audit->old_data['fields']);
        $this->assertSame(['commitment'], $audit->new_data['fields']);
    }

    public function test_only_active_sda_can_edit_assessment_details(): void
    {
        $kadiv = $this->createActor('kadiv');
        $assessment = $this->createAssessment($this->createActor(), $this->createType());

        $this->expectException(AuthorizationException::class);

        app(AssessmentService::class)->saveInterview($kadiv, $assessment->id, [
            'commitment' => 'Not authorized',
        ]);
    }
}
