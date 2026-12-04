<?php

namespace Tests\Feature\Api;

use App\Models\Assessment;
use App\Models\Employee;
use App\Models\User;
use App\Services\Assessment\AssessmentScoringService;
use Illuminate\Support\Facades\DB;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class AssessmentAttendanceApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_unauthenticated_user_receives_401_from_attendance_read(): void
    {
        $this->getJson('/api/assessments/1/attendance')->assertUnauthorized();
    }

    public function test_unauthenticated_user_receives_401_from_attendance_write(): void
    {
        $this->patchJson('/api/assessments/1/attendance', [])->assertUnauthorized();
    }

    public function test_sda_can_read_attendance_for_an_assessment(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $this->createAttendance($assessment, [
            'work_days' => 22,
            'present' => 18,
            'permit' => 1,
            'sick' => 1,
            'business_trip_days' => 2,
            'attendance_percentage' => '100.00',
        ]);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/attendance')
            ->assertOk()
            ->assertJsonPath('message', 'Data attendance asesmen berhasil diambil.')
            ->assertJsonPath('data.work_days', 22)
            ->assertJsonPath('data.present_days', 18)
            ->assertJsonPath('data.permit_days', 1)
            ->assertJsonPath('data.sick_days', 1)
            ->assertJsonPath('data.business_trip_days', 2)
            ->assertJsonPath('data.attendance_percentage', '100.00');
    }

    public function test_get_returns_null_attendance_when_no_record_exists(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/attendance')
            ->assertOk()
            ->assertJsonPath('data', null);
    }

    public function test_kadiv_can_read_attendance_for_an_assessment_in_their_division(): void
    {
        $divisionId = $this->createDivision();
        $kadiv = $this->createActor('kadiv', true, $divisionId);
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee($divisionId));
        $this->createAttendance($assessment);

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/attendance')
            ->assertOk()
            ->assertJsonPath('data.work_days', 10);
    }

    public function test_kadiv_receives_404_for_attendance_outside_their_division(): void
    {
        $kadiv = $this->createActor('kadiv', true, $this->createDivision());
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee($this->createDivision()));
        $this->createAttendance($assessment);

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/attendance')
            ->assertNotFound();
    }

    public function test_manager_receives_403_when_attempting_to_write_attendance(): void
    {
        $manager = $this->createActor('manager');
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $this->createAttendance($assessment);

        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id.'/attendance')
            ->assertOk();

        $this->actingAs($manager, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/attendance', $this->validPayload())
            ->assertForbidden();
    }

    public function test_non_sda_roles_cannot_put_attendance(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $kadiv = $this->createActor(
            'kadiv',
            divisionId: (int) $assessment->employee->division_id,
        );

        foreach ([$kadiv, $this->createActor('manager')] as $actor) {
            $this->actingAs($actor, 'sanctum')
                ->putJson(
                    '/api/assessments/'.$assessment->id.'/attendance',
                    $this->validPayload(),
                )
                ->assertForbidden();
        }

        $this->assertDatabaseCount('assessment_attendance', 0);
        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'status' => 'DRAFT',
        ]);
    }

    public function test_sda_creates_attendance_and_calculates_percentage(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/attendance', [
                ...$this->validPayload(),
                'attendance_percentage' => 1,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('attendance_percentage');

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/attendance', $this->validPayload())
            ->assertOk()
            ->assertJsonPath('message', 'Data attendance asesmen berhasil disimpan.')
            ->assertJsonPath('data.work_days', 20)
            ->assertJsonPath('data.present_days', 10)
            ->assertJsonPath('data.permit_days', 2)
            ->assertJsonPath('data.sick_days', 3)
            ->assertJsonPath('data.business_trip_days', 1)
            ->assertJsonPath('data.attendance_percentage', '80.00');

        $this->assertDatabaseHas('assessment_attendance', [
            'assessment_id' => $assessment->id,
            'work_days' => 20,
            'present' => 10,
            'permit' => 2,
            'sick' => 3,
            'business_trip_days' => 1,
            'attendance_percentage' => '80.00',
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'table_name' => 'assessment_attendance',
            'action' => 'CREATE',
        ]);
    }

    public function test_sda_patches_existing_attendance_without_creating_a_duplicate(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $attendanceId = $this->createAttendance($assessment, [
            'period_name' => 'Periode evaluasi',
            'work_days' => 10,
            'present' => 6,
            'permit' => 1,
            'sick' => 0,
            'business_trip_days' => 0,
            'leave_days' => 1,
            'alpha' => 2,
            'late' => 0,
            'attendance_percentage' => '70.00',
        ]);

        $this->actingAs($sda, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/attendance', [
                'present_days' => 7,
            ])
            ->assertOk()
            ->assertJsonPath('data.present_days', 7)
            ->assertJsonPath('data.permit_days', 1)
            ->assertJsonPath('data.attendance_percentage', '80.00')
            ->assertJsonPath('data.period_name', 'Periode evaluasi')
            ->assertJsonPath('data.leave_days', 1)
            ->assertJsonPath('data.alpha', 2);

        $this->assertDatabaseCount('assessment_attendance', 1);
        $this->assertDatabaseHas('assessment_attendance', [
            'id' => $attendanceId,
            'assessment_id' => $assessment->id,
            'present' => 7,
            'attendance_percentage' => '80.00',
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'table_name' => 'assessment_attendance',
            'record_id' => $attendanceId,
            'action' => 'UPDATE',
        ]);
    }

    public function test_attendance_percentage_counts_each_attendance_category_as_present(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $payload = [
            'work_days' => 10,
            'present_days' => 5,
            'permit_days' => 0,
            'sick_days' => 0,
            'business_trip_days' => 0,
        ];

        foreach ([
            'present_days' => 50,
            'permit_days' => 50,
            'sick_days' => 50,
            'business_trip_days' => 50,
        ] as $field => $expectedPercentage) {
            $categoryPayload = array_fill_keys(
                ['present_days', 'permit_days', 'sick_days', 'business_trip_days'],
                0,
            );
            $categoryPayload['work_days'] = 10;
            $categoryPayload[$field] = 5;

            $this->actingAs($sda, 'sanctum')
                ->putJson('/api/assessments/'.$assessment->id.'/attendance', $categoryPayload)
                ->assertOk()
                ->assertJsonPath('data.attendance_percentage', number_format($expectedPercentage, 2, '.', ''));
        }

        $this->assertDatabaseCount('assessment_attendance', 1);
    }

    public function test_attendance_percentage_counts_present_permit_sick_and_business_trip_together(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/attendance', [
                'work_days' => 14,
                'present_days' => 5,
                'permit_days' => 1,
                'sick_days' => 1,
                'business_trip_days' => 1,
            ])
            ->assertOk()
            ->assertJsonPath('data.attendance_percentage', '57.14');
    }

    public function test_one_hundred_percent_attendance_is_accepted(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/attendance', [
                'work_days' => 10,
                'present_days' => 7,
                'permit_days' => 1,
                'sick_days' => 1,
                'business_trip_days' => 1,
            ])
            ->assertOk()
            ->assertJsonPath('data.attendance_percentage', '100.00');
    }

    public function test_attendance_over_one_hundred_percent_returns_422(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/attendance', [
                'work_days' => 10,
                'present_days' => 8,
                'permit_days' => 1,
                'sick_days' => 1,
                'business_trip_days' => 1,
            ])
            ->assertUnprocessable()
            ->assertJsonPath(
                'errors.attendance_percentage.0',
                'Jumlah hari hadir tidak boleh melebihi jumlah hari kerja.',
            );

        $this->assertDatabaseCount('assessment_attendance', 0);
    }

    public function test_zero_work_days_returns_422(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/attendance', [
                ...$this->validPayload(),
                'work_days' => 0,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('work_days');

        $this->assertDatabaseCount('assessment_attendance', 0);
    }

    public function test_negative_attendance_values_return_422(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/attendance', [
                ...$this->validPayload(),
                'permit_days' => -1,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('permit_days');
    }

    public function test_non_integer_attendance_values_return_422(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/attendance', [
                ...$this->validPayload(),
                'sick_days' => 'one',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('sick_days');
    }

    public function test_effective_attendance_days_over_work_days_return_422(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/attendance', [
                'work_days' => 5,
                'present_days' => 4,
                'permit_days' => 1,
                'sick_days' => 1,
                'business_trip_days' => 0,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('attendance_percentage');

        $this->assertDatabaseCount('assessment_attendance', 0);
    }

    public function test_sda_receives_422_when_assessment_is_not_editable(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00');
        $assessment = $this->createAssessment($sda, $type);
        app(AssessmentScoringService::class)->recordScore($sda, $assessment->id, $indicatorId, '8.00');
        $this->submitAssessmentThroughWorkflow($sda, $assessment);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/attendance', $this->validPayload())
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment');

        $this->assertDatabaseCount('assessment_attendance', 0);
    }

    public function test_kadiv_receives_403_when_writing_attendance(): void
    {
        $kadiv = $this->createActor('kadiv');
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($kadiv, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/attendance', $this->validPayload())
            ->assertForbidden();
    }

    /**
     * @return array<string, int>
     */
    private function validPayload(): array
    {
        return [
            'work_days' => 20,
            'present_days' => 10,
            'permit_days' => 2,
            'sick_days' => 3,
            'business_trip_days' => 1,
        ];
    }

    private function createAssessmentFor(
        User $actor,
        ?Employee $employee = null,
    ): Assessment {
        return $this->createAssessment($actor, $this->createType(), $employee);
    }

    /**
     * @param  array<string, int|string|null>  $attributes
     */
    private function createAttendance(Assessment $assessment, array $attributes = []): int
    {
        return (int) DB::table('assessment_attendance')->insertGetId([
            'assessment_id' => $assessment->id,
            'work_days' => 10,
            'present' => 8,
            'permit' => 1,
            'sick' => 1,
            'business_trip_days' => 0,
            'leave_days' => 0,
            'alpha' => 0,
            'late' => 0,
            'attendance_percentage' => '100.00',
            ...$attributes,
        ]);
    }
}
