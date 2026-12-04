<?php

namespace Tests\Feature\Api;

use App\Services\Assessment\AssessmentScoringService;
use App\Services\Assessment\AssessmentWorkflowService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class DivisionsReportsDashboardApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();

        Schema::connection('sqlite')->table('divisions', function (Blueprint $table): void {
            $table->boolean('is_active')->default(true);
        });

        Schema::connection('sqlite')->create('promotion_details', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('assessment_id')->unique();
            $table->string('current_position');
            $table->string('proposed_position');
            $table->unsignedBigInteger('current_division_id')->nullable();
            $table->unsignedBigInteger('proposed_division_id')->nullable();
            $table->text('recommendation')->nullable();
        });
    }

    public function test_division_list_requires_authentication_and_returns_active_divisions(): void
    {
        $this->getJson('/api/divisions')->assertUnauthorized();

        $activeDivisionId = $this->createDivision();
        $inactiveDivisionId = DB::table('divisions')->insertGetId([
            'code' => 'INACTIVE-'.uniqid(),
            'name' => 'Inactive division',
            'is_active' => false,
        ]);

        $this->actingAs($this->createActor('sda'), 'sanctum')
            ->getJson('/api/divisions')
            ->assertOk()
            ->assertJsonPath('data.0.id', $activeDivisionId)
            ->assertJsonPath('data.0.name', 'Division Test')
            ->assertJsonMissing(['id' => $inactiveDivisionId]);
    }

    public function test_kadiv_division_list_is_limited_to_their_assigned_division(): void
    {
        $ownDivisionId = $this->createDivision();
        $otherDivisionId = $this->createDivision();
        $kadiv = $this->createActor('kadiv', true, $ownDivisionId);

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/divisions')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $ownDivisionId)
            ->assertJsonMissing(['id' => $otherDivisionId]);
    }

    public function test_kadiv_without_assigned_division_cannot_list_divisions(): void
    {
        $this->createDivision();
        $kadiv = $this->createActor('kadiv');
        DB::table('users')->where('id', $kadiv->id)->update(['division_id' => null]);

        $this->actingAs($kadiv->refresh(), 'sanctum')
            ->getJson('/api/divisions')
            ->assertForbidden();
    }

    public function test_sda_and_manager_can_list_all_active_divisions(): void
    {
        $firstDivisionId = $this->createDivision();
        $secondDivisionId = $this->createDivision();

        foreach (['sda', 'manager'] as $role) {
            $this->actingAs($this->createActor($role), 'sanctum')
                ->getJson('/api/divisions')
                ->assertOk()
                ->assertJsonCount(2, 'data')
                ->assertJsonFragment(['id' => $firstDivisionId])
                ->assertJsonFragment(['id' => $secondDivisionId]);
        }
    }

    public function test_kadiv_reports_are_scoped_to_the_authenticated_users_division(): void
    {
        $divisionId = $this->createDivision();
        $otherDivisionId = $this->createDivision();
        $kadiv = $this->createActor('kadiv', true, $divisionId);
        $creator = $this->createActor('sda');
        $assessmentType = $this->createType();
        $ownEmployee = $this->createEmployee($divisionId);
        $otherEmployee = $this->createEmployee($otherDivisionId);
        $ownAssessment = $this->createAssessment($creator, $assessmentType, $ownEmployee);
        DB::table('assessment_attendance')->insert([
            'assessment_id' => $ownAssessment->id,
            'attendance_percentage' => '95.00',
        ]);
        DB::table('assessment_reviews')->insert([
            'assessment_id' => $ownAssessment->id,
            'reviewer_id' => $kadiv->id,
            'reviewer_role' => 'kadiv',
            'action' => 'APPROVE',
            'comments' => 'Review aktual.',
            'reviewed_at' => now(),
        ]);
        $this->createAssessment($creator, $assessmentType, $otherEmployee);

        $this->getJson('/api/reports')->assertUnauthorized();

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/reports?division_id='.$otherDivisionId.'&per_page=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('meta.per_page', 1)
            ->assertJsonPath('data.0.id', $ownAssessment->id)
            ->assertJsonPath('data.0.employee.id', $ownEmployee->id)
            ->assertJsonPath('data.0.employee.division.id', $divisionId)
            ->assertJsonMissingPath('data.0.employee.created_at')
            ->assertJsonMissingPath('data.0.employee.updated_at')
            ->assertJsonPath('data.0.attendance_percentage', '95.00')
            ->assertJsonPath('data.0.kadiv_review.action', 'APPROVE')
            ->assertJsonPath('data.0.kadiv_review.comments', 'Review aktual.');
    }

    public function test_sda_and_manager_reports_include_assessments_across_divisions(): void
    {
        $firstDivisionId = $this->createDivision();
        $secondDivisionId = $this->createDivision();
        $creator = $this->createActor('sda');
        $assessmentType = $this->createType();
        $firstEmployee = $this->createEmployee($firstDivisionId);
        $secondEmployee = $this->createEmployee($secondDivisionId);
        $firstAssessment = $this->createAssessment(
            $creator,
            $assessmentType,
            $firstEmployee,
        );
        $secondAssessment = $this->createAssessment(
            $creator,
            $assessmentType,
            $secondEmployee,
        );

        foreach (['sda', 'manager'] as $role) {
            $response = $this->actingAs($this->createActor($role), 'sanctum')
                ->getJson('/api/reports')
                ->assertOk()
                ->assertJsonCount(2, 'data')
                ->assertJsonFragment(['id' => $firstAssessment->id])
                ->assertJsonFragment(['id' => $secondAssessment->id]);

            if ($role === 'sda') {
                $response
                    ->assertJsonPath('data.0.employee.id', $secondEmployee->id)
                    ->assertJsonPath('data.0.employee.created_at', $secondEmployee->created_at?->toISOString())
                    ->assertJsonPath('data.0.employee.updated_at', $secondEmployee->updated_at?->toISOString());
            } else {
                $response
                    ->assertJsonPath('data.0.employee.id', $secondEmployee->id)
                    ->assertJsonMissingPath('data.0.employee.created_at')
                    ->assertJsonMissingPath('data.0.employee.updated_at');
            }
        }
    }

    public function test_reports_are_paginated_and_reject_invalid_page_size(): void
    {
        $firstDivisionId = $this->createDivision();
        $secondDivisionId = $this->createDivision();
        $creator = $this->createActor('sda');
        $assessmentType = $this->createType();
        $firstAssessment = $this->createAssessment(
            $creator,
            $assessmentType,
            $this->createEmployee($firstDivisionId),
        );
        $this->createAssessment(
            $creator,
            $assessmentType,
            $this->createEmployee($secondDivisionId),
        );
        DB::table('assessment_attendance')->insert([
            'assessment_id' => $firstAssessment->id,
            'attendance_percentage' => '90.00',
        ]);

        $this->actingAs($this->createActor('manager'), 'sanctum')
            ->getJson('/api/reports?per_page=1&page=2')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.per_page', 1)
            ->assertJsonPath('data.0.id', $firstAssessment->id)
            ->assertJsonPath('data.0.employee.division.id', $firstDivisionId)
            ->assertJsonPath('data.0.attendance_percentage', '90.00');

        $this->getJson('/api/reports?per_page=101')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('per_page');
    }

    public function test_reports_filter_before_pagination_and_validate_filter_values(): void
    {
        $creator = $this->createActor('sda');
        $matchingType = $this->createType();
        $otherType = $this->createType();
        DB::table('assessment_types')->where('id', $matchingType->id)->update(['code' => 'REPORT_MATCH']);
        DB::table('assessment_types')->where('id', $otherType->id)->update(['code' => 'REPORT_OTHER']);

        $matchingEmployee = $this->createEmployee();
        DB::table('employees')->where('id', $matchingEmployee->id)->update([
            'name' => 'Target Report Employee',
            'employee_code' => 'TARGET-REPORT',
        ]);
        $matchingAssessment = $this->createAssessment($creator, $matchingType, $matchingEmployee);
        DB::table('assessments')->where('id', $matchingAssessment->id)->update([
            'status' => 'REVIEW_MANAGER',
        ]);
        DB::table('promotion_details')->insert([
            'assessment_id' => $matchingAssessment->id,
            'current_position' => 'Koordinator',
            'proposed_position' => 'Kepala Divisi',
        ]);

        $wrongStatusEmployee = $this->createEmployee();
        DB::table('employees')->where('id', $wrongStatusEmployee->id)->update([
            'employee_code' => 'TARGET-STATUS',
        ]);
        $this->createAssessment($creator, $matchingType, $wrongStatusEmployee);
        $wrongTypeEmployee = $this->createEmployee();
        DB::table('employees')->where('id', $wrongTypeEmployee->id)->update([
            'employee_code' => 'TARGET-TYPE',
        ]);
        $wrongTypeAssessment = $this->createAssessment(
            $creator,
            $otherType,
            $wrongTypeEmployee,
        );
        DB::table('assessments')->where('id', $wrongTypeAssessment->id)
            ->update(['status' => 'REVIEW_MANAGER']);

        $this->actingAs($this->createActor('manager'), 'sanctum')
            ->getJson('/api/reports?search=TARGET&assessment_type_code=REPORT_MATCH&status=REVIEW_MANAGER&per_page=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $matchingAssessment->id);

        $this->getJson('/api/reports?search=Kepala%20Divisi&assessment_type_code=REPORT_MATCH')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $matchingAssessment->id);

        $this->getJson('/api/reports?status=INVALID')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('status');

        $this->getJson('/api/reports?assessment_type_code=MISSING_TYPE')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment_type_code');
    }

    public function test_other_roles_are_denied_and_kadiv_without_division_fails_closed(): void
    {
        $this->actingAs($this->createActor('other'), 'sanctum')
            ->getJson('/api/reports')
            ->assertForbidden();

        $kadivWithoutDivision = $this->createActor('kadiv', true, null);
        $kadivWithoutDivision->forceFill(['division_id' => null])->save();

        $this->actingAs($kadivWithoutDivision, 'sanctum')
            ->getJson('/api/reports')
            ->assertForbidden();
    }

    public function test_manager_dashboard_summary_uses_actual_assessment_statuses_and_types(): void
    {
        $manager = $this->createActor('manager');
        $creator = $this->createActor('sda');
        $recruitmentType = $this->createType();
        $promotionType = $this->createType();
        DB::table('assessment_types')->where('id', $recruitmentType->id)->update(['code' => 'REKRUTMEN']);
        DB::table('assessment_types')->where('id', $promotionType->id)->update(['code' => 'PROMOSI_KADIV']);

        $assessments = [
            [$recruitmentType, 'REVIEW_MANAGER'],
            [$promotionType, 'REVIEW_KADIV'],
            [$recruitmentType, 'DISETUJUI'],
            [$recruitmentType, 'DITOLAK'],
        ];
        $indicatorIds = [
            $recruitmentType->id => $this->addIndicator($recruitmentType, '100.00'),
            $promotionType->id => $this->addIndicator($promotionType, '100.00'),
        ];

        foreach ($assessments as [$type, $status]) {
            $employee = $this->createEmployee();
            $assessment = $this->createAssessment($creator, $type, $employee);
            app(AssessmentScoringService::class)->recordScore(
                $creator,
                (int) $assessment->id,
                $indicatorIds[$type->id],
                '8.00',
            );
            $workflow = app(AssessmentWorkflowService::class);
            $workflow->submit($creator, (int) $assessment->id);

            if ($status === 'REVIEW_KADIV') {
                continue;
            }

            $kadiv = $this->createActor('kadiv', divisionId: (int) $employee->division_id);
            $workflow->review($kadiv, (int) $assessment->id, ['action' => 'APPROVE']);

            if ($status === 'REVIEW_MANAGER') {
                continue;
            }

            $workflow->review($manager, (int) $assessment->id, [
                'action' => $status === 'DITOLAK' ? 'REJECT' : 'APPROVE',
            ]);
        }

        $this->getJson('/api/manager/dashboard-summary')->assertUnauthorized();

        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/manager/dashboard-summary')
            ->assertOk()
            ->assertExactJson([
                'data' => [
                    'total_assessments' => 4,
                    'waiting_manager_approval' => 1,
                    'promotion_assessments' => 1,
                    'completed_decisions' => 2,
                ],
            ]);

        $this->actingAs($creator, 'sanctum')
            ->getJson('/api/manager/dashboard-summary')
            ->assertForbidden();

        $kadiv = $this->createActor('kadiv', divisionId: $this->createDivision());
        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/manager/dashboard-summary')
            ->assertForbidden();
    }
}
