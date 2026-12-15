<?php

namespace Tests\Feature\Api;

use App\Models\Assessment;
use App\Models\AssessmentType;
use App\Models\Employee;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class AssessmentParticipantScopeApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_participant_endpoint_requires_authentication_and_sda_role(): void
    {
        $this->getJson('/api/assessment-participants?assessment_type=REKRUTMEN')
            ->assertUnauthorized();

        foreach (['kadiv', 'manager'] as $role) {
            $this->actingAs($this->createActor($role), 'sanctum')
                ->getJson('/api/assessment-participants?assessment_type=REKRUTMEN')
                ->assertForbidden();
        }

        $this->actingAs($this->createActor('sda', false), 'sanctum')
            ->getJson('/api/assessment-participants?assessment_type=REKRUTMEN')
            ->assertForbidden();
    }

    public function test_participant_endpoint_validates_the_assessment_type_scope(): void
    {
        $sda = $this->createActor();

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessment-participants')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment_type');

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessment-participants?assessment_type=KARYAWAN_TETAP')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment_type');

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessment-participants?assessment_type=REKRUTMEN&state=unknown')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('state');
    }

    public function test_each_employee_status_lands_only_in_its_matching_scope(): void
    {
        $sda = $this->createActor();
        $this->createTypeWithCode('REKRUTMEN');
        $this->createTypeWithCode('STUDI_KONTRAK');
        $this->createTypeWithCode('PROMOSI_KADIV');

        $candidate = $this->employeeWithStatus('Calon Karyawan', 'Calon A');
        $study = $this->employeeWithStatus('Karyawan Studi', 'Studi B');
        $contract = $this->employeeWithStatus('Karyawan Kontrak', 'Kontrak C');
        $promotion = $this->employeeWithStatus('Kandidat Promosi Kadiv', 'Promosi D');
        $permanent = $this->employeeWithStatus('Karyawan Tetap', 'Tetap E');
        $kadiv = $this->employeeWithStatus('Kadiv', 'Kadiv F');

        $this->assertSame([$candidate->id], $this->participantIds($sda, 'REKRUTMEN'));
        $this->assertEqualsCanonicalizing(
            [$study->id, $contract->id],
            $this->participantIds($sda, 'STUDI_KONTRAK'),
        );
        $this->assertSame([$promotion->id], $this->participantIds($sda, 'PROMOSI_KADIV'));

        foreach (['REKRUTMEN', 'STUDI_KONTRAK', 'PROMOSI_KADIV'] as $code) {
            $ids = $this->participantIds($sda, $code);
            $this->assertNotContains($permanent->id, $ids, 'Karyawan Tetap tidak boleh masuk scope '.$code);
            $this->assertNotContains($kadiv->id, $ids, 'Kadiv tidak boleh masuk scope '.$code);
        }

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessment-participants?assessment_type=STUDI_KONTRAK')
            ->assertOk()
            ->assertJsonPath('scope.employee_statuses', ['Karyawan Studi', 'Karyawan Kontrak'])
            ->assertJsonPath('summary.total', 2)
            ->assertJsonPath('summary.not_started', 2);
    }

    public function test_new_employee_is_listed_automatically_without_manual_participant_input(): void
    {
        $sda = $this->createActor();
        $this->createTypeWithCode('STUDI_KONTRAK');
        $this->createTypeWithCode('REKRUTMEN');
        $divisionId = $this->createDivision();
        $assessmentsBefore = Assessment::query()->count();

        $employeeId = $this->actingAs($sda, 'sanctum')
            ->postJson('/api/employees', [
                'employee_code' => 'EMP-AUTO-001',
                'name' => 'Karyawan Kontrak Baru',
                'position' => 'Staf Program',
                'division_id' => $divisionId,
                'status' => 'Karyawan Kontrak',
            ])
            ->assertCreated()
            ->json('data.id');

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessment-participants?assessment_type=STUDI_KONTRAK')
            ->assertOk()
            ->assertJsonPath('data.0.employee.id', $employeeId)
            ->assertJsonPath('data.0.state', 'not_started')
            ->assertJsonPath('data.0.current_assessment', null);

        $this->assertNotContains($employeeId, $this->participantIds($sda, 'REKRUTMEN'));
        $this->assertSame(
            $assessmentsBefore,
            Assessment::query()->count(),
            'Menampilkan peserta tidak boleh membuat assessment secara otomatis.',
        );
    }

    public function test_participant_state_reflects_assessments_without_duplicating_employees(): void
    {
        $sda = $this->createActor();
        $type = $this->createTypeWithCode('STUDI_KONTRAK');
        $notStarted = $this->employeeWithStatus('Karyawan Kontrak', 'A Belum');
        $inProgress = $this->employeeWithStatus('Karyawan Kontrak', 'B Berjalan');
        $finished = $this->employeeWithStatus('Karyawan Studi', 'C Selesai');
        $mixed = $this->employeeWithStatus('Karyawan Kontrak', 'D Campuran');

        $this->createAssessment($sda, $type, $inProgress);
        $this->assessmentWithStatus($sda, $type, $finished, 'SELESAI');
        $this->assessmentWithStatus($sda, $type, $mixed, 'DISETUJUI', $this->createPeriod());
        $active = $this->assessmentWithStatus($sda, $type, $mixed, 'REVIEW_KADIV', $this->createPeriod());

        $response = $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessment-participants?assessment_type=STUDI_KONTRAK')
            ->assertOk()
            ->assertJsonCount(4, 'data')
            ->assertJsonPath('summary.total', 4)
            ->assertJsonPath('summary.not_started', 1)
            ->assertJsonPath('summary.in_progress', 2)
            ->assertJsonPath('summary.finished', 1);

        $rows = collect($response->json('data'))->keyBy('employee.id');
        $this->assertSame('not_started', $rows[$notStarted->id]['state']);
        $this->assertSame('in_progress', $rows[$inProgress->id]['state']);
        $this->assertSame('finished', $rows[$finished->id]['state']);
        $this->assertSame('in_progress', $rows[$mixed->id]['state']);
        $this->assertSame(2, $rows[$mixed->id]['assessment_count']);
        $this->assertSame($active->id, $rows[$mixed->id]['current_assessment']['id']);
        $this->assertCount(4, $rows, 'Setiap karyawan hanya boleh muncul satu kali.');

        $this->assertSame(
            [$notStarted->id],
            $this->participantIds($sda, 'STUDI_KONTRAK', 'not_started'),
        );
        $this->assertEqualsCanonicalizing(
            [$inProgress->id, $mixed->id],
            $this->participantIds($sda, 'STUDI_KONTRAK', 'in_progress'),
        );
        $this->assertSame(
            [$finished->id],
            $this->participantIds($sda, 'STUDI_KONTRAK', 'finished'),
        );
    }

    public function test_status_change_moves_scope_without_altering_existing_assessment_history(): void
    {
        $sda = $this->createActor();
        $recruitment = $this->createTypeWithCode('REKRUTMEN');
        $this->createTypeWithCode('STUDI_KONTRAK');
        $employee = $this->employeeWithStatus('Calon Karyawan', 'Pindah Status');
        $completed = $this->assessmentWithStatus($sda, $recruitment, $employee, 'SELESAI');
        $snapshot = fn (): array => (array) DB::table('assessments')
            ->where('id', $completed->id)
            ->first(['employee_id', 'assessment_type_id', 'status', 'assessment_code', 'completed_at', 'final_result']);
        $before = $snapshot();

        $this->assertSame([$employee->id], $this->participantIds($sda, 'REKRUTMEN'));

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/employees/'.$employee->id, [
                'status' => 'Karyawan Kontrak',
                'status_change_reason' => 'Lulus rekrutmen dan dikontrak.',
            ])
            ->assertOk();

        $this->assertSame([], $this->participantIds($sda, 'REKRUTMEN'));
        $this->assertSame([$employee->id], $this->participantIds($sda, 'STUDI_KONTRAK'));
        $this->assertSame($before, $snapshot());
        $this->assertDatabaseHas('employee_status_histories', [
            'employee_id' => $employee->id,
            'old_status' => 'Calon Karyawan',
            'new_status' => 'Karyawan Kontrak',
        ]);
        $this->assertSame(1, Assessment::query()->where('employee_id', $employee->id)->count());
    }

    public function test_assessment_creation_rejects_an_employee_outside_the_type_scope(): void
    {
        $sda = $this->createActor();
        $recruitment = $this->createTypeWithCode('REKRUTMEN');
        $contract = $this->createTypeWithCode('STUDI_KONTRAK');
        $this->createPublishedQuestionBankConfiguration($recruitment, $sda);
        $this->createPublishedQuestionBankConfiguration($contract, $sda);
        $contractEmployee = $this->employeeWithStatus('Karyawan Kontrak', 'Kontrak X');
        $permanentEmployee = $this->employeeWithStatus('Karyawan Tetap', 'Tetap Y');

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments', [
                'employee_id' => $contractEmployee->id,
                'assessment_type_id' => $recruitment->id,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('employee_id');

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments', [
                'employee_id' => $permanentEmployee->id,
                'assessment_type_id' => $contract->id,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('employee_id');

        $this->assertSame(0, Assessment::query()->count());

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments', [
                'employee_id' => $contractEmployee->id,
                'assessment_type_id' => $contract->id,
            ])
            ->assertCreated()
            ->assertJsonPath('data.employee.id', $contractEmployee->id);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments', [
                'employee_id' => $contractEmployee->id,
                'assessment_type_id' => $contract->id,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('employee_id');

        $this->assertSame(1, Assessment::query()->count());
        $this->assertSame(
            [],
            $this->participantIds($sda, 'STUDI_KONTRAK', 'not_started'),
        );
    }

    public function test_employee_options_can_be_limited_to_an_assessment_scope(): void
    {
        $sda = $this->createActor();
        $candidate = $this->employeeWithStatus('Calon Karyawan', 'Opsi Calon');
        $contract = $this->employeeWithStatus('Karyawan Kontrak', 'Opsi Kontrak');
        $this->employeeWithStatus('Karyawan Tetap', 'Opsi Tetap');

        $ids = collect($this->actingAs($sda, 'sanctum')
            ->getJson('/api/employees/options?assessment_type=STUDI_KONTRAK')
            ->assertOk()
            ->json('data'))->pluck('id')->all();
        $this->assertSame([$contract->id], $ids);

        $allIds = collect($this->actingAs($sda, 'sanctum')
            ->getJson('/api/employees/options')
            ->assertOk()
            ->json('data'))->pluck('id')->all();
        $this->assertContains($candidate->id, $allIds);
        $this->assertCount(3, $allIds);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/employees/options?assessment_type=UNKNOWN')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment_type');
    }

    public function test_promotion_manager_candidates_only_land_in_the_promotion_manager_scope(): void
    {
        $sda = $this->createActor();
        $this->createTypeWithCode('REKRUTMEN');
        $this->createTypeWithCode('STUDI_KONTRAK');
        $this->createTypeWithCode('PROMOSI_KADIV');
        $managerCandidate = $this->employeeWithStatus('Kandidat Promosi Manager', 'Calon Manager');
        $kadivCandidate = $this->employeeWithStatus('Kandidat Promosi Kadiv', 'Calon Kadiv');
        $permanent = $this->employeeWithStatus('Karyawan Tetap', 'Tetap Z');
        $kadiv = $this->employeeWithStatus('Kadiv', 'Kadiv Z');

        $this->assertSame([$managerCandidate->id], $this->participantIds($sda, 'PROMOSI_MANAGER'));
        $this->assertSame([$kadivCandidate->id], $this->participantIds($sda, 'PROMOSI_KADIV'));

        foreach (['REKRUTMEN', 'STUDI_KONTRAK', 'PROMOSI_KADIV'] as $code) {
            $this->assertNotContains(
                $managerCandidate->id,
                $this->participantIds($sda, $code),
                'Kandidat Promosi Manager tidak boleh masuk scope '.$code,
            );
        }

        foreach (['REKRUTMEN', 'STUDI_KONTRAK', 'PROMOSI_KADIV', 'PROMOSI_MANAGER'] as $code) {
            $ids = $this->participantIds($sda, $code);
            $this->assertNotContains($permanent->id, $ids);
            $this->assertNotContains($kadiv->id, $ids);
        }
    }

    public function test_promotion_manager_scope_is_available_only_once_its_assessment_type_exists(): void
    {
        $sda = $this->createActor();
        $candidate = $this->employeeWithStatus('Kandidat Promosi Manager', 'Calon Manager');
        $this->createTypeWithCode('PROMOSI_KADIV');

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessment-participants?assessment_type=PROMOSI_MANAGER')
            ->assertOk()
            ->assertJsonPath('scope.employee_statuses', ['Kandidat Promosi Manager'])
            ->assertJsonPath('scope.assessment_type.id', null)
            ->assertJsonPath('scope.assessment_available', false)
            ->assertJsonPath('data.0.employee.id', $candidate->id)
            ->assertJsonPath('data.0.state', 'not_started')
            ->assertJsonPath('summary.total', 1);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessment-participants?assessment_type=PROMOSI_KADIV')
            ->assertOk()
            ->assertJsonPath('scope.assessment_available', true);

        // Setelah baris jenis asesmen Promosi Manager ada (migrasi data), jalurnya tersedia
        // sebagai objek tersendiri, bukan memakai jenis Promosi Kadiv.
        $managerType = $this->createTypeWithCode('PROMOSI_MANAGER');

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessment-participants?assessment_type=PROMOSI_MANAGER')
            ->assertOk()
            ->assertJsonPath('scope.assessment_type.id', $managerType->id)
            ->assertJsonPath('scope.assessment_type.code', 'PROMOSI_MANAGER')
            ->assertJsonPath('scope.assessment_available', true);
    }

    public function test_assessment_creation_keeps_promotion_candidates_in_their_own_track(): void
    {
        $sda = $this->createActor();
        $kadivType = $this->createTypeWithCode('PROMOSI_KADIV');
        $managerType = $this->createTypeWithCode('PROMOSI_MANAGER');
        $this->createPublishedQuestionBankConfiguration($kadivType, $sda);
        $this->createPublishedQuestionBankConfiguration($managerType, $sda);
        $managerCandidate = $this->employeeWithStatus('Kandidat Promosi Manager', 'Calon Manager');
        $kadivCandidate = $this->employeeWithStatus('Kandidat Promosi Kadiv', 'Calon Kadiv');

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments', [
                'employee_id' => $managerCandidate->id,
                'assessment_type_id' => $kadivType->id,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('employee_id');

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments', [
                'employee_id' => $kadivCandidate->id,
                'assessment_type_id' => $managerType->id,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('employee_id');

        $this->assertSame(0, Assessment::query()->count());

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments', [
                'employee_id' => $kadivCandidate->id,
                'assessment_type_id' => $kadivType->id,
            ])
            ->assertCreated();
    }

    public function test_employee_options_for_promotion_manager_return_only_its_candidates(): void
    {
        $sda = $this->createActor();
        $managerCandidate = $this->employeeWithStatus('Kandidat Promosi Manager', 'Opsi Manager');
        $this->employeeWithStatus('Kandidat Promosi Kadiv', 'Opsi Kadiv');

        $ids = collect($this->actingAs($sda, 'sanctum')
            ->getJson('/api/employees/options?assessment_type=PROMOSI_MANAGER')
            ->assertOk()
            ->json('data'))->pluck('id')->all();

        $this->assertSame([$managerCandidate->id], $ids);
    }

    /**
     * @return array<int, int>
     */
    private function participantIds(User $actor, string $typeCode, ?string $state = null): array
    {
        $query = 'assessment_type='.$typeCode.($state === null ? '' : '&state='.$state).'&per_page=100';

        return collect($this->actingAs($actor, 'sanctum')
            ->getJson('/api/assessment-participants?'.$query)
            ->assertOk()
            ->json('data'))
            ->pluck('employee.id')
            ->all();
    }

    private function createTypeWithCode(string $code): AssessmentType
    {
        $id = DB::table('assessment_types')->insertGetId([
            'code' => $code,
            'name' => 'Jenis '.$code,
            'is_active' => true,
            'created_at' => now(),
        ]);

        return AssessmentType::query()->findOrFail($id);
    }

    private function employeeWithStatus(string $status, string $name): Employee
    {
        $employee = $this->createEmployee();
        DB::table('employees')->where('id', $employee->id)->update([
            'status' => $status,
            'name' => $name,
        ]);

        return $employee->fresh();
    }

    private function assessmentWithStatus(
        User $actor,
        AssessmentType $type,
        Employee $employee,
        string $status,
        ?int $periodId = null,
    ): Assessment {
        $assessment = $this->createAssessment($actor, $type, $employee, $periodId);
        DB::table('assessments')->where('id', $assessment->id)->update([
            'status' => $status,
            'completed_at' => in_array($status, ['SELESAI', 'DISETUJUI', 'DITOLAK'], true) ? now() : null,
        ]);

        return $assessment->fresh();
    }
}
