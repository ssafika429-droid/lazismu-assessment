<?php

namespace Tests\Feature\Api;

use App\Models\Assessment;
use App\Models\User;
use App\Services\Assessment\AssessmentAnswerService;
use App\Services\Assessment\AssessmentScoringService;
use App\Services\Assessment\AssessmentService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Testing\TestResponse;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class AssessmentWorkflowApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_unauthenticated_user_receives_401_for_workflow_actions(): void
    {
        $this->postJson('/api/assessments/1/submit')->assertUnauthorized();
        $this->postJson('/api/assessments/1/kadiv-review', ['action' => 'APPROVE'])->assertUnauthorized();
        $this->postJson('/api/assessments/1/complete')->assertUnauthorized();
    }

    public function test_sda_can_submit_a_complete_assessment_and_audit_history_are_recorded(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertOk()
            ->assertJsonPath('message', 'Asesmen berhasil diajukan.')
            ->assertJsonPath('data.status', 'REVIEW_KADIV')
            ->assertJsonPath('data.assessment_code', $assessment->assessment_code)
            ->assertJsonPath('data.submitted_at', fn ($value) => is_string($value));

        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'status' => 'REVIEW_KADIV',
        ]);
        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $assessment->id,
            'old_status' => 'DRAFT',
            'new_status' => 'DIAJUKAN',
            'action' => 'SUBMIT',
            'performed_by' => $sda->id,
        ]);
        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $assessment->id,
            'old_status' => 'DIAJUKAN',
            'new_status' => 'REVIEW_KADIV',
            'action' => 'FORWARDED',
            'performed_by' => $sda->id,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'table_name' => 'assessments',
            'record_id' => $assessment->id,
            'action' => 'SUBMIT',
        ]);
    }

    public function test_submit_does_not_require_attendance_and_detail_stays_null_safe(): void
    {
        // Regresi bug B: Rekrutmen (dan jenis lain) tidak diblokir backend karena absensi kosong;
        // aturan wajib-absensi per jenis hanya ada di formulir, dan data kosong tidak membuat galat.
        [$sda, $assessment] = $this->createCompleteAssessment();

        $this->assertDatabaseCount('assessment_attendance', 0);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_KADIV');

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/attendance')
            ->assertSuccessful();

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id)
            ->assertOk();
    }

    public function test_submission_notifies_only_active_kadiv_in_the_employee_division_and_rejects_duplicate_submit(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $divisionId = (int) $assessment->employee->division_id;
        $recipient = $this->createActor('kadiv', divisionId: $divisionId);
        $inactiveKadiv = $this->createActor('kadiv', active: false, divisionId: $divisionId);
        $otherDivisionKadiv = $this->createActor('kadiv');
        $manager = $this->createActor('manager');

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertOk();

        $this->assertDatabaseHas('notifications', [
            'user_id' => $recipient->id,
            'assessment_id' => $assessment->id,
            'type' => 'ASSESSMENT_SUBMITTED',
            'title' => 'Asesmen menunggu review',
            'message' => "Asesmen {$assessment->assessment_code} menunggu review Kadiv.",
            'is_read' => false,
            'read_at' => null,
        ]);
        $this->assertDatabaseMissing('notifications', ['user_id' => $inactiveKadiv->id]);
        $this->assertDatabaseMissing('notifications', ['user_id' => $otherDivisionKadiv->id]);
        $this->assertDatabaseMissing('notifications', ['user_id' => $manager->id]);
        $this->assertDatabaseCount('notifications', 1);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertUnprocessable();

        $this->assertDatabaseCount('notifications', 1);

        $this->actingAs($otherDivisionKadiv, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id)
            ->assertNotFound();
    }

    public function test_kadiv_approval_notifies_all_active_managers_only(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $divisionId = (int) $assessment->employee->division_id;
        $kadiv = $this->createActor('kadiv', divisionId: $divisionId);
        $firstManager = $this->createActor('manager');
        $secondManager = $this->createActor('manager');
        $inactiveManager = $this->createActor('manager', active: false);

        $this->submitAssessment($sda, $assessment);
        $this->reviewAssessment($kadiv, $assessment, 'APPROVE');

        foreach ([$firstManager, $secondManager] as $manager) {
            $this->assertDatabaseHas('notifications', [
                'user_id' => $manager->id,
                'assessment_id' => $assessment->id,
                'type' => 'ASSESSMENT_FORWARDED',
                'title' => 'Asesmen menunggu review Manager',
            ]);
        }

        $this->assertDatabaseMissing('notifications', ['user_id' => $inactiveManager->id]);
        $this->assertDatabaseCount('notifications', 3);
    }

    public function test_kadiv_and_manager_revision_requests_notify_only_the_active_sda_creator(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $otherSda = $this->createActor('sda');
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $manager = $this->createActor('manager');

        $this->submitAssessment($sda, $assessment);
        $this->reviewAssessment($kadiv, $assessment, 'REVISION');

        $this->assertDatabaseHas('notifications', [
            'user_id' => $sda->id,
            'assessment_id' => $assessment->id,
            'type' => 'ASSESSMENT_REVISION_REQUESTED',
            'message' => "Kadiv meminta revisi untuk asesmen {$assessment->assessment_code}.",
        ]);
        $this->assertDatabaseMissing('notifications', ['user_id' => $otherSda->id]);

        $this->submitAssessment($sda, $assessment);
        $this->reviewAssessment($kadiv, $assessment, 'APPROVE');
        $this->reviewAssessment($manager, $assessment, 'REVISION');

        $this->assertDatabaseHas('notifications', [
            'user_id' => $sda->id,
            'assessment_id' => $assessment->id,
            'type' => 'ASSESSMENT_REVISION_REQUESTED',
            'message' => "Manager meminta revisi untuk asesmen {$assessment->assessment_code}.",
        ]);
        $this->assertSame(
            2,
            DB::table('notifications')
                ->where('user_id', $sda->id)
                ->where('assessment_id', $assessment->id)
                ->where('type', 'ASSESSMENT_REVISION_REQUESTED')
                ->count(),
        );
        $this->assertDatabaseMissing('notifications', ['user_id' => $otherSda->id]);
    }

    public function test_sda_cannot_review_or_complete_and_manager_cannot_submit(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $auditCount = DB::table('audit_logs')
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->count();

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', ['action' => 'APPROVE'])
            ->assertForbidden();

        $this->postJson('/api/assessments/'.$assessment->id.'/complete')->assertForbidden();

        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertForbidden();

        $manager = $this->createActor('manager');

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertForbidden();

        $this->assertSame('DRAFT', $assessment->fresh()->status);
        $this->assertDatabaseCount('assessment_reviews', 0);
        $this->assertDatabaseCount('assessment_histories', 1);
        $this->assertSame(
            $auditCount,
            DB::table('audit_logs')
                ->where('table_name', 'assessments')
                ->where('record_id', $assessment->id)
                ->count(),
        );
    }

    public function test_kadiv_review_is_scoped_to_their_division(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $this->submitAssessment($sda, $assessment);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $otherKadiv = $this->createActor('kadiv');

        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', [
                'action' => 'APPROVE',
                'comments' => 'Layak diteruskan.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_MANAGER');

        $this->actingAs($otherKadiv, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', ['action' => 'APPROVE'])
            ->assertForbidden();
    }

    public function test_kadiv_cannot_reject_through_either_workflow_endpoint(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $this->submitAssessment($sda, $assessment);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $initialHistoryCount = $assessment->histories()->count();
        $initialAuditCount = DB::table('audit_logs')
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->count();

        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', ['action' => 'REJECT'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('action');

        $this->assertSame('REVIEW_KADIV', $assessment->fresh()->status);
        $this->assertSame(0, $assessment->reviews()->count());
        $this->assertSame($initialHistoryCount, $assessment->histories()->count());
        $this->assertSame($initialAuditCount, DB::table('audit_logs')
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->count());

        $this->postJson('/api/assessments/'.$assessment->id.'/reject', [
            'comments' => 'Penolakan tidak berwenang.',
        ])->assertForbidden();

        $this->assertSame('REVIEW_KADIV', $assessment->fresh()->status);
        $this->assertSame(0, $assessment->reviews()->count());
        $this->assertSame($initialHistoryCount, $assessment->histories()->count());
        $this->assertSame($initialAuditCount, DB::table('audit_logs')
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->count());
    }

    public function test_kadiv_review_route_rejects_manager_and_manager_review_route_rejects_kadiv(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $this->submitAssessment($sda, $assessment);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $manager = $this->createActor('manager');

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', ['action' => 'APPROVE'])
            ->assertForbidden();

        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/manager-review', ['action' => 'APPROVE'])
            ->assertForbidden();

        $this->assertDatabaseCount('assessment_reviews', 0);
    }

    public function test_sda_cannot_manager_review_or_reject_at_manager_stage(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $this->submitAssessment($sda, $assessment);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $this->reviewAssessment($kadiv, $assessment, 'APPROVE');

        $reviewCount = $assessment->reviews()->count();
        $historyCount = $assessment->histories()->count();
        $auditCount = DB::table('audit_logs')
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->count();

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/manager-review', ['action' => 'APPROVE'])
            ->assertForbidden();

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/reject', [
                'comments' => 'SDA tidak berwenang mengambil keputusan akhir.',
            ])
            ->assertForbidden();

        $this->assertSame('REVIEW_MANAGER', $assessment->fresh()->status);
        $this->assertSame($reviewCount, $assessment->reviews()->count());
        $this->assertSame($historyCount, $assessment->histories()->count());
        $this->assertSame(
            $auditCount,
            DB::table('audit_logs')
                ->where('table_name', 'assessments')
                ->where('record_id', $assessment->id)
                ->count(),
        );
    }

    public function test_review_validation_rejects_missing_invalid_and_system_controlled_fields(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $this->submitAssessment($sda, $assessment);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $historyCount = $assessment->histories()->count();
        $auditCount = DB::table('audit_logs')->count();

        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('action');

        $this->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', ['action' => 'CLOSE'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('action');

        $this->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', [
            'action' => 'APPROVE',
            'status' => 'DISETUJUI',
        ])->assertUnprocessable()->assertJsonValidationErrors('status');

        $this->assertDatabaseCount('assessment_reviews', 0);
        $this->assertSame('REVIEW_KADIV', $assessment->fresh()->status);
        $this->assertSame($historyCount, $assessment->histories()->count());
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }

    public function test_manager_can_approve_after_kadiv_and_completed_at_is_only_set_on_close(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $this->submitAssessment($sda, $assessment);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $manager = $this->createActor('manager');

        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/approve', [
                'comments' => 'Disetujui Kadiv.',
                'notes' => 'Diteruskan ke Manager.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_MANAGER');

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/manager-review', [
                'action' => 'APPROVE',
                'notes' => 'Persetujuan final.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'DISETUJUI')
            ->assertJsonPath('data.completed_at', null);

        $this->assertDatabaseHas('assessment_reviews', [
            'assessment_id' => $assessment->id,
            'reviewer_id' => $kadiv->id,
            'reviewer_role' => 'kadiv',
            'action' => 'APPROVE',
        ]);
        $this->assertDatabaseHas('assessment_reviews', [
            'assessment_id' => $assessment->id,
            'reviewer_id' => $manager->id,
            'reviewer_role' => 'manager',
            'action' => 'APPROVE',
        ]);
        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $assessment->id,
            'old_status' => 'REVIEW_MANAGER',
            'new_status' => 'DISETUJUI',
            'action' => 'APPROVE_MANAGER',
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'table_name' => 'assessments',
            'record_id' => $assessment->id,
            'action' => 'APPROVE',
        ]);
        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'status' => 'DISETUJUI',
            'completed_at' => null,
        ]);
    }

    public function test_manager_final_decisions_notify_only_the_creator_with_the_actual_status(): void
    {
        $otherSda = $this->createActor('sda');
        $manager = $this->createActor('manager');

        foreach ([
            ['action' => 'APPROVE', 'status' => 'DISETUJUI'],
            ['action' => 'REJECT', 'status' => 'DITOLAK'],
        ] as $decision) {
            [$sda, $assessment] = $this->createCompleteAssessment();
            $this->submitAssessment($sda, $assessment);
            $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
            $this->reviewAssessment($kadiv, $assessment, 'APPROVE');

            $this->actingAs($manager, 'sanctum')
                ->postJson('/api/assessments/'.$assessment->id.'/manager-review', [
                    'action' => $decision['action'],
                    'comments' => 'Private review note must not appear in the notification.',
                ])
                ->assertOk()
                ->assertJsonPath('data.status', $decision['status']);

            $this->assertDatabaseHas('notifications', [
                'user_id' => $sda->id,
                'assessment_id' => $assessment->id,
                'type' => 'ASSESSMENT_FINAL_DECISION',
                'title' => 'Keputusan akhir asesmen',
                'message' => "Keputusan akhir asesmen {$assessment->assessment_code}: {$decision['status']}.",
            ]);

            foreach ([$otherSda, $kadiv, $manager] as $unauthorizedRecipient) {
                $this->assertDatabaseMissing('notifications', [
                    'user_id' => $unauthorizedRecipient->id,
                    'assessment_id' => $assessment->id,
                    'type' => 'ASSESSMENT_FINAL_DECISION',
                ]);
            }

            $this->actingAs($manager, 'sanctum')
                ->postJson('/api/assessments/'.$assessment->id.'/manager-review', [
                    'action' => $decision['action'],
                ])
                ->assertUnprocessable();

            $this->assertSame(
                1,
                DB::table('notifications')
                    ->where('assessment_id', $assessment->id)
                    ->where('type', 'ASSESSMENT_FINAL_DECISION')
                    ->count(),
            );
        }
    }

    public function test_manager_can_request_revision_during_manager_review(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $this->submitAssessment($sda, $assessment);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $this->reviewAssessment($kadiv, $assessment, 'APPROVE');
        $manager = $this->createActor('manager');

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/manager-review', [
                'action' => 'REVISION',
                'comments' => 'Mohon dilengkapi.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'PERLU_REVISI');

        $this->assertDatabaseHas('assessment_reviews', [
            'assessment_id' => $assessment->id,
            'reviewer_id' => $manager->id,
            'reviewer_role' => 'manager',
            'action' => 'REVISION',
            'comments' => 'Mohon dilengkapi.',
        ]);
        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $assessment->id,
            'old_status' => 'REVIEW_MANAGER',
            'new_status' => 'PERLU_REVISI',
            'action' => 'REQUEST_REVISION',
            'performed_by' => $manager->id,
        ]);
    }

    public function test_revision_requests_require_non_whitespace_comments_on_all_review_routes(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $this->submitAssessment($sda, $assessment);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $historyCount = $assessment->histories()->count();
        $auditCount = DB::table('audit_logs')->count();
        $invalidComments = [
            [],
            ['comments' => " \t\n\u{00A0}"],
        ];

        foreach ($invalidComments as $payload) {
            $this->actingAs($kadiv, 'sanctum')
                ->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', [
                    'action' => 'REVISION',
                    ...$payload,
                ])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('comments');

            $this->actingAs($kadiv, 'sanctum')
                ->postJson('/api/assessments/'.$assessment->id.'/request-revision', $payload)
                ->assertUnprocessable()
                ->assertJsonValidationErrors('comments');
        }

        $this->assertSame('REVIEW_KADIV', $assessment->fresh()->status);
        $this->assertSame(0, $assessment->reviews()->count());
        $this->assertSame($historyCount, $assessment->histories()->count());
        $this->assertDatabaseCount('audit_logs', $auditCount);

        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/request-revision', [
                'comments' => 'Mohon lengkapi bukti pendukung.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'PERLU_REVISI');

        $this->assertDatabaseHas('assessment_reviews', [
            'assessment_id' => $assessment->id,
            'reviewer_id' => $kadiv->id,
            'action' => 'REVISION',
            'comments' => 'Mohon lengkapi bukti pendukung.',
        ]);

        [$secondSda, $secondAssessment] = $this->createCompleteAssessment();
        $this->submitAssessment($secondSda, $secondAssessment);
        $secondKadiv = $this->createActor('kadiv', divisionId: (int) $secondAssessment->employee->division_id);
        $this->reviewAssessment($secondKadiv, $secondAssessment, 'APPROVE');
        $manager = $this->createActor('manager');
        $managerHistoryCount = $secondAssessment->histories()->count();
        $managerAuditCount = DB::table('audit_logs')->count();

        foreach ($invalidComments as $payload) {
            $this->actingAs($manager, 'sanctum')
                ->postJson('/api/assessments/'.$secondAssessment->id.'/manager-review', [
                    'action' => 'REVISION',
                    ...$payload,
                ])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('comments');
        }

        $this->assertSame('REVIEW_MANAGER', $secondAssessment->fresh()->status);
        $this->assertSame(1, $secondAssessment->reviews()->count());
        $this->assertSame($managerHistoryCount, $secondAssessment->histories()->count());
        $this->assertDatabaseCount('audit_logs', $managerAuditCount);
    }

    public function test_approval_actions_still_allow_missing_comments(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $this->submitAssessment($sda, $assessment);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);

        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', ['action' => 'APPROVE'])
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_MANAGER');

        $manager = $this->createActor('manager');
        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/approve')
            ->assertOk()
            ->assertJsonPath('data.status', 'DISETUJUI');
    }

    public function test_revision_and_approval_routes_enforce_role_and_workflow_stage(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $this->submitAssessment($sda, $assessment);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $manager = $this->createActor('manager');
        $historyCount = $assessment->histories()->count();
        $auditCount = DB::table('audit_logs')->count();

        foreach (['request-revision', 'approve'] as $action) {
            $this->actingAs($sda, 'sanctum')
                ->postJson('/api/assessments/'.$assessment->id.'/'.$action, [
                    'comments' => 'SDA cannot review.',
                ])
                ->assertForbidden();
        }

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/request-revision', [
                'comments' => 'Belum berada pada tahap review Manager.',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment');

        $this->assertSame('REVIEW_KADIV', $assessment->fresh()->status);
        $this->assertSame(0, $assessment->reviews()->count());
        $this->assertSame($historyCount, $assessment->histories()->count());
        $this->assertDatabaseCount('audit_logs', $auditCount);

        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/approve', [
                'comments' => 'Diteruskan ke Manager.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_MANAGER');

        $reviewCount = $assessment->reviews()->count();
        $managerHistoryCount = $assessment->histories()->count();

        $this->postJson('/api/assessments/'.$assessment->id.'/request-revision', [
            'comments' => 'Kadiv tidak lagi berada pada tahap review-nya.',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment');

        $this->assertSame('REVIEW_MANAGER', $assessment->fresh()->status);
        $this->assertSame($reviewCount, $assessment->reviews()->count());
        $this->assertSame($managerHistoryCount, $assessment->histories()->count());

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/approve')
            ->assertOk()
            ->assertJsonPath('data.status', 'DISETUJUI');

        [$secondSda, $secondAssessment] = $this->createCompleteAssessment();
        $this->submitAssessment($secondSda, $secondAssessment);
        $secondKadiv = $this->createActor(
            'kadiv',
            divisionId: (int) $secondAssessment->employee->division_id,
        );
        $this->actingAs($secondKadiv, 'sanctum')
            ->postJson('/api/assessments/'.$secondAssessment->id.'/approve')
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_MANAGER');

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$secondAssessment->id.'/request-revision', [
                'comments' => 'Mohon dilengkapi pada tahap review Manager.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'PERLU_REVISI');

        $this->assertDatabaseHas('assessment_reviews', [
            'assessment_id' => $secondAssessment->id,
            'reviewer_id' => $manager->id,
            'reviewer_role' => 'manager',
            'action' => 'REVISION',
        ]);
    }

    public function test_review_revision_and_rejection_actions_follow_the_service_transitions(): void
    {
        [$sda, $revisionAssessment] = $this->createCompleteAssessment();
        $this->submitAssessment($sda, $revisionAssessment);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $revisionAssessment->employee->division_id);

        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/assessments/'.$revisionAssessment->id.'/request-revision', [
                'comments' => 'Mohon perbaiki data.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'PERLU_REVISI');

        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $revisionAssessment->id,
            'new_status' => 'PERLU_REVISI',
            'action' => 'REQUEST_REVISION',
        ]);

        [$secondSda, $rejectAssessment] = $this->createCompleteAssessment();
        $this->submitAssessment($secondSda, $rejectAssessment);
        $secondKadiv = $this->createActor('kadiv', divisionId: (int) $rejectAssessment->employee->division_id);
        $this->reviewAssessment($secondKadiv, $rejectAssessment, 'APPROVE');
        $manager = $this->createActor('manager');

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$rejectAssessment->id.'/reject', [
                'comments' => 'Tidak memenuhi kriteria.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'DITOLAK');

        $this->assertDatabaseHas('assessment_reviews', [
            'assessment_id' => $rejectAssessment->id,
            'reviewer_id' => $manager->id,
            'action' => 'REJECT',
            'comments' => 'Tidak memenuhi kriteria.',
        ]);
        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $rejectAssessment->id,
            'new_status' => 'DITOLAK',
            'action' => 'REJECT',
        ]);
    }

    public function test_sda_can_resubmit_after_revision_and_score_correction(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $this->submitAssessment($sda, $assessment);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $this->reviewAssessment($kadiv, $assessment, 'REVISION');

        $score = $assessment->scores()->firstOrFail();
        app(AssessmentScoringService::class)->recordScore(
            $sda,
            $assessment->id,
            (int) $score->indicator_id,
            '7.00',
            'Koreksi setelah revisi.',
        );

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_KADIV');

        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $assessment->id,
            'old_status' => 'PERLU_REVISI',
            'new_status' => 'DIAJUKAN',
            'action' => 'SUBMIT',
        ]);
    }

    public function test_invalid_status_transitions_are_rejected_without_side_effects(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessment($sda, $this->createType());
        $manager = $this->createActor('manager');

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/complete')
            ->assertForbidden();

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/complete')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment');

        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'status' => 'DRAFT',
            'completed_at' => null,
        ]);
        $this->assertDatabaseCount('assessment_histories', 1);
        $this->assertDatabaseCount('audit_logs', 2);
    }

    public function test_incomplete_assessment_cannot_be_submitted_through_api(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $this->addIndicator($type, '100.00');
        $employee = $this->createEmployee();
        $this->createActor('kadiv', divisionId: (int) $employee->division_id);
        $assessment = $this->createAssessment($sda, $type, $employee);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('scores');

        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'status' => 'DRAFT',
            'submitted_at' => null,
        ]);
        $this->assertDatabaseCount('assessment_histories', 1);
        $this->assertDatabaseCount('notifications', 0);
    }

    public function test_question_bank_submit_requires_a_required_score_answer(): void
    {
        [$sda, $assessment] = $this->createQuestionBankAssessment();
        $snapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('response_type_snapshot', 'SCORE')
            ->orderBy('id')
            ->value('id');

        $this->assertQuestionBankSubmitRejected($sda, $assessment, 'answers.'.$snapshotId);
    }

    public function test_question_bank_submit_rejects_score_outside_snapshot_scale(): void
    {
        [$sda, $assessment] = $this->createQuestionBankAssessment();
        $snapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('response_type_snapshot', 'SCORE')
            ->orderBy('id')
            ->value('id');
        $this->fillQuestionBankAnswers($sda, $assessment);
        DB::table('assessment_answers')
            ->where('snapshot_id', $snapshotId)
            ->update(['score_value' => '10.01']);

        $this->assertQuestionBankSubmitRejected($sda, $assessment, 'answers.'.$snapshotId);
    }

    public function test_question_bank_submit_rejects_non_numeric_score_answers(): void
    {
        [$sda, $assessment] = $this->createQuestionBankAssessment();
        $snapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('response_type_snapshot', 'SCORE')
            ->orderBy('id')
            ->value('id');
        $this->fillQuestionBankAnswers($sda, $assessment);
        DB::table('assessment_answers')
            ->where('snapshot_id', $snapshotId)
            ->update(['score_value' => 'not-a-number']);

        $this->assertQuestionBankSubmitRejected($sda, $assessment, 'answers.'.$snapshotId);
    }

    public function test_question_bank_submit_rejects_malformed_decimal_score_answers(): void
    {
        [$sda, $assessment] = $this->createQuestionBankAssessment();
        $snapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('response_type_snapshot', 'SCORE')
            ->orderBy('id')
            ->value('id');
        $this->fillQuestionBankAnswers($sda, $assessment);
        DB::table('assessment_answers')
            ->where('snapshot_id', $snapshotId)
            ->update(['score_value' => '8.001']);

        $this->assertQuestionBankSubmitRejected($sda, $assessment, 'answers.'.$snapshotId);
    }

    public function test_question_bank_submit_rejects_answer_with_wrong_response_type(): void
    {
        [$sda, $assessment] = $this->createQuestionBankAssessment();
        $this->fillQuestionBankAnswers($sda, $assessment);
        $snapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('response_type_snapshot', 'SCORE')
            ->orderBy('id')
            ->value('id');
        DB::table('assessment_answers')
            ->where('snapshot_id', $snapshotId)
            ->update(['response_type' => 'TEXT']);

        $this->assertQuestionBankSubmitRejected($sda, $assessment, 'answers.'.$snapshotId);
    }

    public function test_question_bank_submit_requires_a_required_text_answer(): void
    {
        [$sda, $assessment] = $this->createQuestionBankAssessment();
        $textSnapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('response_type_snapshot', 'TEXT')
            ->value('id');
        $this->fillQuestionBankAnswers($sda, $assessment, omittedSnapshotId: $textSnapshotId);

        $this->assertQuestionBankSubmitRejected($sda, $assessment, 'answers.'.$textSnapshotId);
    }

    public function test_question_bank_submit_rejects_text_answer_containing_only_whitespace(): void
    {
        [$sda, $assessment] = $this->createQuestionBankAssessment();
        $textSnapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('response_type_snapshot', 'TEXT')
            ->value('id');
        $this->fillQuestionBankAnswers($sda, $assessment, values: [$textSnapshotId => " \t\n "]);

        $this->assertQuestionBankSubmitRejected($sda, $assessment, 'answers.'.$textSnapshotId);
    }

    public function test_question_bank_submit_rejects_non_breaking_space_only_text(): void
    {
        [$sda, $assessment] = $this->createQuestionBankAssessment();
        $textSnapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('response_type_snapshot', 'TEXT')
            ->value('id');
        $this->fillQuestionBankAnswers($sda, $assessment, values: [$textSnapshotId => "\u{00A0}"]);

        $this->assertQuestionBankSubmitRejected($sda, $assessment, 'answers.'.$textSnapshotId);
    }

    public function test_question_bank_submit_rejects_mixed_unicode_whitespace_only_text(): void
    {
        [$sda, $assessment] = $this->createQuestionBankAssessment();
        $textSnapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('response_type_snapshot', 'TEXT')
            ->value('id');
        $this->fillQuestionBankAnswers(
            $sda,
            $assessment,
            values: [$textSnapshotId => " \t\n\u{0085}\u{00A0}\u{2003}"],
        );

        $this->assertQuestionBankSubmitRejected($sda, $assessment, 'answers.'.$textSnapshotId);
    }

    public function test_question_bank_submit_preserves_valid_text_with_surrounding_whitespace(): void
    {
        [$sda, $assessment] = $this->createQuestionBankAssessment();
        $textSnapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('response_type_snapshot', 'TEXT')
            ->value('id');
        $text = " \tJawaban yang valid.\n\u{00A0}";
        $this->fillQuestionBankAnswers($sda, $assessment, values: [$textSnapshotId => $text]);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_KADIV');

        $this->assertDatabaseHas('assessment_answers', [
            'snapshot_id' => $textSnapshotId,
            'text_value' => $text,
        ]);
    }

    public function test_question_bank_submit_allows_an_unanswered_optional_question(): void
    {
        [$sda, $assessment] = $this->createQuestionBankAssessment(optionalDisplayOrders: [5]);
        $optionalSnapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('response_type_snapshot', 'TEXT')
            ->value('id');
        $this->fillQuestionBankAnswers($sda, $assessment, omittedSnapshotId: $optionalSnapshotId);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_KADIV');

        $this->assertDatabaseMissing('assessment_answers', ['snapshot_id' => $optionalSnapshotId]);
        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'status' => 'REVIEW_KADIV',
        ]);
    }

    public function test_question_bank_submit_still_validates_an_answer_to_an_optional_question(): void
    {
        [$sda, $assessment] = $this->createQuestionBankAssessment(optionalDisplayOrders: [1]);
        $optionalSnapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('response_type_snapshot', 'SCORE')
            ->orderBy('id')
            ->value('id');
        $this->fillQuestionBankAnswers($sda, $assessment);
        DB::table('assessment_answers')
            ->where('snapshot_id', $optionalSnapshotId)
            ->update(['score_value' => '10.01']);

        $this->assertQuestionBankSubmitRejected($sda, $assessment, 'answers.'.$optionalSnapshotId);
    }

    public function test_question_bank_submit_rejects_whitespace_for_an_answered_optional_text_question(): void
    {
        [$sda, $assessment] = $this->createQuestionBankAssessment(optionalDisplayOrders: [5]);
        $optionalSnapshotId = (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('response_type_snapshot', 'TEXT')
            ->value('id');
        $this->fillQuestionBankAnswers($sda, $assessment, values: [$optionalSnapshotId => " \t\n "]);

        $this->assertQuestionBankSubmitRejected($sda, $assessment, 'answers.'.$optionalSnapshotId);
    }

    public function test_question_bank_submit_records_one_score_aggregate_per_indicator_and_history(): void
    {
        [$sda, $assessment] = $this->createQuestionBankAssessment();
        $this->fillQuestionBankAnswers($sda, $assessment);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_KADIV');

        $indicatorIds = DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('response_type_snapshot', 'SCORE')
            ->pluck('indicator_id')
            ->map(fn ($indicatorId): int => (int) $indicatorId)
            ->unique()
            ->values();
        $scoreRows = DB::table('assessment_scores')
            ->where('assessment_id', $assessment->id)
            ->get(['indicator_id']);

        $this->assertCount(4, $indicatorIds);
        $this->assertCount($indicatorIds->count(), $scoreRows);
        $this->assertEqualsCanonicalizing(
            $indicatorIds->all(),
            $scoreRows->pluck('indicator_id')->map(fn ($indicatorId): int => (int) $indicatorId)->all(),
        );
        foreach ($indicatorIds as $indicatorId) {
            $this->assertSame(
                1,
                DB::table('assessment_scores')
                    ->where('assessment_id', $assessment->id)
                    ->where('indicator_id', $indicatorId)
                    ->count(),
            );
        }

        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $assessment->id,
            'old_status' => 'DRAFT',
            'new_status' => 'DIAJUKAN',
            'action' => 'SUBMIT',
            'performed_by' => $sda->id,
        ]);
        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $assessment->id,
            'old_status' => 'DIAJUKAN',
            'new_status' => 'REVIEW_KADIV',
            'action' => 'FORWARDED',
            'performed_by' => $sda->id,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'table_name' => 'assessments',
            'record_id' => $assessment->id,
            'action' => 'SUBMIT',
            'user_id' => $sda->id,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'table_name' => 'assessments',
            'record_id' => $assessment->id,
            'action' => 'FORWARDED',
            'user_id' => $sda->id,
        ]);
    }

    public function test_complete_is_manager_only_and_closes_only_an_approved_assessment(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $this->submitAssessment($sda, $assessment);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $this->reviewAssessment($kadiv, $assessment, 'APPROVE');
        $manager = $this->createActor('manager');
        $this->reviewAssessment($manager, $assessment, 'APPROVE');

        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/complete')
            ->assertForbidden();

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/complete')
            ->assertForbidden();

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/complete')
            ->assertOk()
            ->assertJsonPath('message', 'Asesmen berhasil ditutup.')
            ->assertJsonPath('data.status', 'SELESAI')
            ->assertJsonPath('data.completed_at', fn ($value) => is_string($value));

        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'status' => 'SELESAI',
        ]);
        $this->assertNotNull($assessment->fresh()->completed_at);
        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $assessment->id,
            'old_status' => 'DISETUJUI',
            'new_status' => 'SELESAI',
            'action' => 'CLOSE',
            'performed_by' => $manager->id,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'table_name' => 'assessments',
            'record_id' => $assessment->id,
            'action' => 'CLOSE',
        ]);
    }

    public function test_successful_closure_notifies_only_the_creator_and_failed_or_repeated_close_does_not(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $otherSda = $this->createActor('sda');
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $manager = $this->createActor('manager');

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/complete')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment');

        $this->assertDatabaseMissing('notifications', [
            'assessment_id' => $assessment->id,
            'type' => 'ASSESSMENT_CLOSED',
        ]);

        $this->submitAssessment($sda, $assessment);
        $this->reviewAssessment($kadiv, $assessment, 'APPROVE');
        $this->reviewAssessment($manager, $assessment, 'APPROVE');

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/complete')
            ->assertOk()
            ->assertJsonPath('data.status', 'SELESAI');

        $this->assertDatabaseHas('notifications', [
            'user_id' => $sda->id,
            'assessment_id' => $assessment->id,
            'type' => 'ASSESSMENT_CLOSED',
            'title' => 'Asesmen ditutup',
            'message' => "Asesmen {$assessment->assessment_code} telah ditutup.",
        ]);

        foreach ([$otherSda, $kadiv, $manager] as $unauthorizedRecipient) {
            $this->assertDatabaseMissing('notifications', [
                'user_id' => $unauthorizedRecipient->id,
                'assessment_id' => $assessment->id,
                'type' => 'ASSESSMENT_CLOSED',
            ]);
        }

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/complete')
            ->assertUnprocessable();

        $this->assertSame(
            1,
            DB::table('notifications')
                ->where('assessment_id', $assessment->id)
                ->where('type', 'ASSESSMENT_CLOSED')
                ->count(),
        );
    }

    public function test_completed_assessment_cannot_be_transitioned_again(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $this->submitAssessment($sda, $assessment);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $this->reviewAssessment($kadiv, $assessment, 'APPROVE');
        $manager = $this->createActor('manager');
        $this->reviewAssessment($manager, $assessment, 'APPROVE');
        $this->closeAssessment($manager, $assessment);

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/manager-review', ['action' => 'APPROVE'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment');

        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'status' => 'SELESAI',
        ]);
    }

    public function test_sda_can_complete_the_assessment_lifecycle_through_api_after_revision(): void
    {
        Schema::connection('sqlite')->create('personal_access_tokens', function (Blueprint $table): void {
            $table->id();
            $table->morphs('tokenable');
            $table->text('name');
            $table->string('token', 64)->unique();
            $table->text('abilities')->nullable();
            $table->timestamp('last_used_at')->nullable();
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamps();
        });

        $sda = $this->createActor();
        DB::table('users')->where('id', $sda->id)->update([
            'password' => Hash::make('correct-password'),
        ]);
        $employee = $this->createEmployee();
        $type = $this->createType();
        $periodId = $this->createPeriod();
        $configuration = $this->createPublishedQuestionBankConfiguration(
            $type,
            $sda,
            indicatorWeights: ['40.00', '60.00'],
        );
        $firstIndicatorId = $configuration['indicator_ids'][0];

        $loginResponse = $this->postJson('/api/login', [
            'login' => $sda->username,
            'password' => 'correct-password',
        ])->assertOk()
            ->assertJsonPath('user.username', $sda->username)
            ->assertJsonMissingPath('user.password');
        $sdaToken = $loginResponse->json('token');

        $this->getJsonWithToken('/api/employees', $sdaToken)
            ->assertOk()
            ->assertJsonPath('data.0.id', $employee->id);

        $assessmentResponse = $this->postJsonWithToken('/api/assessments', $sdaToken, [
            'employee_id' => $employee->id,
            'assessment_type_id' => $type->id,
            'assessment_period_id' => $periodId,
        ])
            ->assertCreated()
            ->assertJsonPath('data.status', 'DRAFT');
        $assessmentId = (int) $assessmentResponse->json('data.id');
        $assessmentCode = $assessmentResponse->json('data.assessment_code');

        $this->getJsonWithToken('/api/assessments/'.$assessmentId, $sdaToken)
            ->assertOk()
            ->assertJsonPath('data.assessment_code', $assessmentCode)
            ->assertJsonPath('data.employee.id', $employee->id);

        $questionSnapshots = DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessmentId)
            ->orderBy('id')
            ->get();
        $firstScoreSnapshotId = (int) $questionSnapshots
            ->firstWhere('response_type_snapshot', 'SCORE')
            ->id;
        $answerPayload = $questionSnapshots->map(static function (object $snapshot): array {
            $answer = ['snapshot_id' => (int) $snapshot->id];
            $answer[$snapshot->response_type_snapshot === 'SCORE' ? 'score' : 'text'] =
                $snapshot->response_type_snapshot === 'SCORE' ? 8 : 'Deskripsi tekstual.';

            return $answer;
        })->all();

        $this->patchJsonWithToken(
            '/api/assessments/'.$assessmentId.'/question-answers',
            $sdaToken,
            ['answers' => $answerPayload],
        )->assertOk();
        $firstScoreId = (int) DB::table('assessment_scores')
            ->where('assessment_id', $assessmentId)
            ->where('indicator_id', $firstIndicatorId)
            ->value('id');

        $this->putJsonWithToken('/api/assessments/'.$assessmentId.'/attendance', $sdaToken, [
            'work_days' => 20,
            'present_days' => 16,
            'permit_days' => 2,
            'sick_days' => 1,
            'business_trip_days' => 1,
        ])
            ->assertOk()
            ->assertJsonPath('data.attendance_percentage', '100.00');

        $this->putJsonWithToken('/api/assessments/'.$assessmentId.'/test', $sdaToken, [
            'disc_result' => 'DISC.',
            'kreaplin_result' => 'Kreaplin.',
            'aik_result' => 'AIK.',
            'cognitive_result' => 'Kognitif.',
        ])
            ->assertOk()
            ->assertJsonPath('data.disc_result', 'DISC.');

        $this->postJsonWithToken('/api/assessments/'.$assessmentId.'/submit', $sdaToken)
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_KADIV');

        $kadiv = $this->createActor('kadiv', divisionId: (int) $employee->division_id);
        $kadivToken = $kadiv->createToken('integration-test')->plainTextToken;
        $this->postJsonWithToken('/api/assessments/'.$assessmentId.'/request-revision', $kadivToken, [
            'comments' => 'Mohon koreksi skor.',
        ])
            ->assertOk()
            ->assertJsonPath('data.status', 'PERLU_REVISI');

        $auditCountBeforeRejectedPatch = DB::table('audit_logs')->count();
        $this->patchJsonWithToken(
            '/api/assessments/'.$assessmentId.'/question-answers',
            $sdaToken,
            ['answers' => [['snapshot_id' => $firstScoreSnapshotId, 'score' => 7]]],
        )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('revision_reason');
        $this->assertDatabaseCount('audit_logs', $auditCountBeforeRejectedPatch);
        $this->assertDatabaseHas('assessment_answers', [
            'snapshot_id' => $firstScoreSnapshotId,
            'score_value' => '8.00',
        ]);

        $this->patchJsonWithToken(
            '/api/assessments/'.$assessmentId.'/question-answers',
            $sdaToken,
            [
                'answers' => [['snapshot_id' => $firstScoreSnapshotId, 'score' => 7]],
                'revision_reason' => 'Koreksi berdasarkan catatan reviewer.',
            ],
        )
            ->assertOk()
            ->assertJsonPath('data.status', 'PERLU_REVISI');

        $this->postJsonWithToken('/api/assessments/'.$assessmentId.'/submit', $sdaToken)
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_KADIV');

        $this->postJsonWithToken('/api/assessments/'.$assessmentId.'/approve', $kadivToken)
            ->assertOk()
            ->assertJsonPath('data.status', 'REVIEW_MANAGER');

        $manager = $this->createActor('manager');
        $managerToken = $manager->createToken('integration-test')->plainTextToken;
        $this->postJsonWithToken('/api/assessments/'.$assessmentId.'/manager-review', $managerToken, [
            'action' => 'APPROVE',
        ])
            ->assertOk()
            ->assertJsonPath('data.status', 'DISETUJUI')
            ->assertJsonPath('data.completed_at', null);

        $this->postJsonWithToken('/api/assessments/'.$assessmentId.'/complete', $managerToken)
            ->assertOk()
            ->assertJsonPath('data.status', 'SELESAI')
            ->assertJsonPath('data.completed_at', fn ($value) => is_string($value));

        $this->assertDatabaseHas('assessments', [
            'id' => $assessmentId,
            'assessment_code' => $assessmentCode,
            'status' => 'SELESAI',
        ]);
        $this->assertDatabaseHas('assessment_scores', [
            'id' => $firstScoreId,
            'assessment_id' => $assessmentId,
            'score' => '7.00',
            'weight_snapshot' => '40.00',
            'scale_max_snapshot' => '10.00',
        ]);
        $firstAnswerId = (int) DB::table('assessment_answers')
            ->where('snapshot_id', $firstScoreSnapshotId)
            ->value('id');
        $answerAudit = DB::table('audit_logs')
            ->where('action', 'ANSWER_UPDATE')
            ->where('table_name', 'assessment_answers')
            ->where('record_id', $firstAnswerId)
            ->first();
        $this->assertNotNull($answerAudit);
        $this->assertSame(
            'Koreksi berdasarkan catatan reviewer.',
            json_decode($answerAudit->old_data, true)['revision_reason'],
        );
        $this->assertSame(
            'Koreksi berdasarkan catatan reviewer.',
            json_decode($answerAudit->new_data, true)['revision_reason'],
        );
        $this->assertDatabaseHas('assessment_reviews', [
            'assessment_id' => $assessmentId,
            'reviewer_id' => $kadiv->id,
            'action' => 'REVISION',
            'reviewer_role' => 'kadiv',
        ]);
        $this->assertDatabaseHas('assessment_histories', [
            'assessment_id' => $assessmentId,
            'old_status' => 'DISETUJUI',
            'new_status' => 'SELESAI',
            'action' => 'CLOSE',
            'performed_by' => $manager->id,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'table_name' => 'assessment_scores',
            'record_id' => $firstScoreId,
            'action' => 'SCORE_CORRECTION',
        ]);
        $this->assertSame(
            1,
            DB::table('assessments')
                ->where('employee_id', $employee->id)
                ->where('assessment_type_id', $type->id)
                ->count(),
        );
    }

    private function getJsonWithToken(string $uri, string $token): TestResponse
    {
        Auth::forgetGuards();

        return $this->getJson($uri, ['Authorization' => 'Bearer '.$token]);
    }

    private function postJsonWithToken(string $uri, string $token, array $payload = []): TestResponse
    {
        Auth::forgetGuards();

        return $this->postJson($uri, $payload, ['Authorization' => 'Bearer '.$token]);
    }

    private function putJsonWithToken(string $uri, string $token, array $payload): TestResponse
    {
        Auth::forgetGuards();

        return $this->putJson($uri, $payload, ['Authorization' => 'Bearer '.$token]);
    }

    private function patchJsonWithToken(string $uri, string $token, array $payload): TestResponse
    {
        Auth::forgetGuards();

        return $this->patchJson($uri, $payload, ['Authorization' => 'Bearer '.$token]);
    }

    public function test_workflow_routes_return_404_for_a_missing_assessment(): void
    {
        $sda = $this->createActor();

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/999/submit')
            ->assertNotFound();
    }

    private function submitAssessment(User $sda, Assessment $assessment): void
    {
        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertOk();
    }

    private function reviewAssessment(User $reviewer, Assessment $assessment, string $action): void
    {
        $endpoint = $reviewer->role()->value('name') === 'kadiv' ? 'kadiv-review' : 'manager-review';
        $payload = ['action' => $action];

        if ($action === 'REVISION') {
            $payload['comments'] = 'Mohon lakukan koreksi.';
        }

        $this->actingAs($reviewer, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/'.$endpoint, $payload)
            ->assertOk();
    }

    private function closeAssessment(User $manager, Assessment $assessment): void
    {
        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/complete')
            ->assertOk();
    }

    /**
     * @return array{0: User, 1: Assessment}
     */
    private function createCompleteAssessment(): array
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $firstIndicator = $this->addIndicator($type, '40.00');
        $secondIndicator = $this->addIndicator($type, '60.00');
        $assessment = $this->createAssessment($sda, $type);
        $scoring = app(AssessmentScoringService::class);
        $scoring->recordScore($sda, $assessment->id, $firstIndicator, '8.00');
        $scoring->recordScore($sda, $assessment->id, $secondIndicator, '8.00');

        return [$sda, $assessment->fresh()];
    }

    /**
     * @return array{0: User, 1: Assessment}
     */
    private function createQuestionBankAssessment(array $optionalDisplayOrders = []): array
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $this->createPublishedQuestionBankConfiguration(
            $type,
            $sda,
            optionalDisplayOrders: $optionalDisplayOrders,
        );
        $assessment = app(AssessmentService::class)->create($sda, [
            'employee_id' => $this->createEmployee()->id,
            'assessment_type_id' => $type->id,
        ]);

        return [$sda, $assessment];
    }

    /**
     * @param  array<int, string>  $values
     */
    private function fillQuestionBankAnswers(
        User $sda,
        Assessment $assessment,
        ?int $omittedSnapshotId = null,
        array $values = [],
    ): void {
        $snapshots = DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->orderBy('id')
            ->get();

        $answers = [];

        foreach ($snapshots as $snapshot) {
            if ((int) $snapshot->id === $omittedSnapshotId) {
                continue;
            }

            $responseType = $snapshot->response_type_snapshot;
            $value = $values[$snapshot->id] ?? ($responseType === 'SCORE' ? '8.00' : 'Jawaban yang valid.');
            $answers[] = [
                'snapshot_id' => (int) $snapshot->id,
                ($responseType === 'SCORE' ? 'score' : 'text') => $value,
            ];
        }

        app(AssessmentAnswerService::class)->save($sda, (int) $assessment->id, $answers);
    }

    private function assertQuestionBankSubmitRejected(
        User $sda,
        Assessment $assessment,
        string $validationKey,
    ): void {
        $historyCount = $assessment->histories()->count();
        $auditCount = DB::table('audit_logs')->count();

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertUnprocessable()
            ->assertJsonValidationErrors($validationKey);

        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'status' => 'DRAFT',
            'submitted_at' => null,
        ]);
        $this->assertSame($historyCount, $assessment->histories()->count());
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }
}
