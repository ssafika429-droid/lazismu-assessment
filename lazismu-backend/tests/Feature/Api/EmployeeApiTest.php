<?php

namespace Tests\Feature\Api;

use App\Models\Employee;
use Illuminate\Support\Facades\DB;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class EmployeeApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
    }

    public function test_employee_api_requires_authentication(): void
    {
        $this->getJson('/api/employees')->assertUnauthorized();
    }

    public function test_sda_can_list_and_search_paginated_employees(): void
    {
        $actor = $this->createActor();
        $divisionId = $this->createDivision();
        $campusEmployee = $this->createEmployeeRecord($divisionId, 'KRY-1001', 'Aisyah Rahma');
        $campusEmployee->education = 'Kampus Contoh';
        $campusEmployee->save();
        $this->createEmployeeRecord($divisionId, 'KRY-1002', 'Budi Santoso');

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/employees?search=Aisyah&per_page=1')
            ->assertOk()
            ->assertJsonPath('message', 'Daftar employee berhasil diambil.')
            ->assertJsonPath('data.0.id', $campusEmployee->id)
            ->assertJsonPath('data.0.employee_code', 'KRY-1001')
            ->assertJsonPath('data.0.created_at', $campusEmployee->created_at?->toISOString())
            ->assertJsonPath('data.0.updated_at', $campusEmployee->updated_at?->toISOString())
            ->assertJsonPath('meta.per_page', 1)
            ->assertJsonCount(1, 'data');

        $this->getJson('/api/employees?search=Kampus%20Contoh&per_page=1')
            ->assertOk()
            ->assertJsonPath('data.0.employee_code', 'KRY-1001')
            ->assertJsonPath('meta.total', 1);
    }

    public function test_sda_employee_count_returns_only_the_total(): void
    {
        $sda = $this->createActor();
        $divisionId = $this->createDivision();
        $this->createEmployeeRecord($divisionId, 'KRY-COUNT-1001');
        $this->createEmployeeRecord($divisionId, 'KRY-COUNT-1002');

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/employees/count')
            ->assertOk()
            ->assertExactJson(['data' => ['total' => 2]]);
    }

    public function test_sda_employee_options_returns_only_selector_fields(): void
    {
        $sda = $this->createActor();
        $employee = $this->createEmployeeRecord($this->createDivision(), 'KRY-OPTION-1001');
        $employee->fill([
            'phone' => '08123456789',
            'email' => 'private@example.test',
            'gender' => 'Perempuan',
            'notes' => 'Private note.',
            'education' => 'Universitas Contoh',
        ])->save();

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/employees/options?search=KRY-OPTION-1001')
            ->assertOk()
            ->assertJsonPath('data.0.id', $employee->id)
            ->assertJsonPath('data.0.employee_code', 'KRY-OPTION-1001')
            ->assertJsonPath('data.0.name', $employee->name)
            ->assertJsonPath('data.0.education', 'Universitas Contoh')
            ->assertJsonPath('data.0.division.id', $employee->division_id)
            ->assertJsonPath('data.0.created_at', $employee->created_at?->toISOString())
            ->assertJsonPath('data.0.updated_at', $employee->updated_at?->toISOString())
            ->assertJsonMissingPath('data.0.phone')
            ->assertJsonMissingPath('data.0.email')
            ->assertJsonMissingPath('data.0.gender')
            ->assertJsonMissingPath('data.0.notes');
    }

    public function test_non_sda_roles_cannot_use_employee_count_or_options_endpoints(): void
    {
        $kadiv = $this->createActor('kadiv', true, $this->createDivision());

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/employees/count')
            ->assertForbidden();

        $this->getJson('/api/employees/options')->assertForbidden();
    }

    public function test_sda_can_filter_employees_by_division_and_status(): void
    {
        $actor = $this->createActor();
        $divisionId = $this->createDivision();
        $otherDivisionId = $this->createDivision();
        $employee = $this->createEmployeeRecord($divisionId, 'KRY-3001');
        $this->createEmployeeRecord($otherDivisionId, 'KRY-3002');
        $employee->status = 'Karyawan Kontrak';
        $employee->save();

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/employees?division_id='.$divisionId.'&status=Karyawan%20Kontrak')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $employee->id);
    }

    public function test_sda_can_view_employee_detail_with_division_and_status_history(): void
    {
        $actor = $this->createActor();
        $divisionId = $this->createDivision();
        $employee = $this->createEmployeeRecord($divisionId);
        DB::table('employee_status_histories')->insert([
            'employee_id' => $employee->id,
            'old_status' => null,
            'new_status' => 'Calon Karyawan',
            'reason' => 'Initial status',
            'changed_by' => $actor->id,
            'changed_at' => now(),
        ]);

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/employees/'.$employee->id)
            ->assertOk()
            ->assertJsonPath('data.id', $employee->id)
            ->assertJsonPath('data.division.id', $divisionId)
            ->assertJsonPath('data.status_histories.0.new_status', 'Calon Karyawan')
            ->assertJsonPath('data.created_at', $employee->created_at?->toISOString())
            ->assertJsonPath('data.updated_at', $employee->updated_at?->toISOString())
            ->assertJsonMissingPath('data.password');
    }

    public function test_sda_can_create_employee_and_initial_status_history_is_recorded(): void
    {
        $actor = $this->createActor();
        $divisionId = $this->createDivision();

        $response = $this->actingAs($actor, 'sanctum')
            ->postJson('/api/employees', $this->validEmployeeData($divisionId))
            ->assertCreated()
            ->assertJsonPath('message', 'Employee berhasil dibuat.')
            ->assertJsonPath('data.employee_code', 'KRY-2026-9000')
            ->assertJsonMissingPath('data.created_by');

        $employee = Employee::query()->where('employee_code', 'KRY-2026-9000')->firstOrFail();
        $response
            ->assertJsonPath('data.id', $employee->id)
            ->assertJsonPath('data.created_at', $employee->created_at?->toISOString())
            ->assertJsonPath('data.updated_at', $employee->updated_at?->toISOString());

        $this->assertDatabaseHas('employees', [
            'employee_code' => 'KRY-2026-9000',
            'created_by' => $actor->id,
        ]);
        $this->assertDatabaseHas('employee_status_histories', [
            'employee_id' => DB::table('employees')->where('employee_code', 'KRY-2026-9000')->value('id'),
            'new_status' => 'Calon Karyawan',
            'changed_by' => $actor->id,
        ]);
    }

    public function test_sda_can_update_employee_and_status_change_is_audited(): void
    {
        $actor = $this->createActor();
        $divisionId = $this->createDivision();
        $employee = $this->createEmployeeRecord($divisionId);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/employees/'.$employee->id, [
                'name' => 'Updated Employee',
                'status' => 'Karyawan Kontrak',
                'status_change_reason' => 'Kontrak ditandatangani.',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Updated Employee')
            ->assertJsonPath('data.status', 'Karyawan Kontrak');

        $this->assertDatabaseHas('employee_status_histories', [
            'employee_id' => $employee->id,
            'old_status' => 'Aktif',
            'new_status' => 'Karyawan Kontrak',
            'reason' => 'Kontrak ditandatangani.',
            'changed_by' => $actor->id,
        ]);
        $this->assertDatabaseHas('employees', [
            'id' => $employee->id,
            'name' => 'Updated Employee',
            'status' => 'Karyawan Kontrak',
        ]);
    }

    public function test_status_change_requires_a_reason(): void
    {
        $actor = $this->createActor();
        $employee = $this->createEmployeeRecord($this->createDivision());

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/employees/'.$employee->id, ['status' => 'Karyawan Kontrak'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('status_change_reason');

        $this->assertSame('Aktif', $employee->fresh()->status);
    }

    public function test_kadiv_can_only_list_and_view_employees_in_their_division(): void
    {
        $divisionId = $this->createDivision();
        $otherDivisionId = $this->createDivision();
        $actor = $this->createActor('kadiv', true, $divisionId);
        $inScope = $this->createEmployeeRecord($divisionId, 'KRY-2001');
        $outOfScope = $this->createEmployeeRecord($otherDivisionId, 'KRY-2002');
        DB::table('employee_status_histories')->insert([
            'employee_id' => $inScope->id,
            'old_status' => null,
            'new_status' => 'Calon Karyawan',
            'reason' => 'Kadiv may view this history.',
            'changed_by' => $actor->id,
            'changed_at' => now(),
        ]);

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/employees')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $inScope->id)
            ->assertJsonMissingPath('data.0.created_at')
            ->assertJsonMissingPath('data.0.updated_at');

        $this->getJson('/api/employees/'.$inScope->id)
            ->assertOk()
            ->assertJsonPath('data.id', $inScope->id)
            ->assertJsonPath('data.status_histories.0.reason', 'Kadiv may view this history.')
            ->assertJsonMissingPath('data.created_at')
            ->assertJsonMissingPath('data.updated_at');

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/employees/'.$outOfScope->id)
            ->assertNotFound();
    }

    public function test_kadiv_without_division_cannot_read_employee_list_or_detail(): void
    {
        $divisionId = $this->createDivision();
        $actor = $this->createActor('kadiv', true, $divisionId);
        $actor->forceFill(['division_id' => null])->save();
        $employee = $this->createEmployeeRecord($divisionId);

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/employees')
            ->assertForbidden();

        $this->getJson('/api/employees/'.$employee->id)
            ->assertForbidden();
    }

    public function test_kadiv_cannot_request_another_division_or_modify_employees(): void
    {
        $divisionId = $this->createDivision();
        $otherDivisionId = $this->createDivision();
        $actor = $this->createActor('kadiv', true, $divisionId);
        $employee = $this->createEmployeeRecord($divisionId);

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/employees?division_id='.$otherDivisionId)
            ->assertNotFound();

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/employees/'.$employee->id, ['name' => 'Unauthorized'])
            ->assertForbidden();
    }

    public function test_manager_has_read_only_access_and_cannot_manage_employees(): void
    {
        $manager = $this->createActor('manager');
        $employee = $this->createEmployeeRecord($this->createDivision());
        $employeeCount = DB::table('employees')->count();
        DB::table('employee_status_histories')->insert([
            'employee_id' => $employee->id,
            'old_status' => 'Calon Karyawan',
            'new_status' => 'Aktif',
            'reason' => 'Manager must not see this history.',
            'changed_by' => $manager->id,
            'changed_at' => now(),
        ]);

        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/employees')
            ->assertOk()
            ->assertJsonPath('data.0.id', $employee->id)
            ->assertJsonMissingPath('data.0.created_at')
            ->assertJsonMissingPath('data.0.updated_at');

        $this->getJson('/api/employees/'.$employee->id)
            ->assertOk()
            ->assertJsonPath('data.id', $employee->id)
            ->assertJsonMissingPath('data.status_histories')
            ->assertDontSee('Manager must not see this history.')
            ->assertJsonMissingPath('data.created_at')
            ->assertJsonMissingPath('data.updated_at');

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/employees', $this->validEmployeeData($this->createDivision()))
            ->assertForbidden();

        $kadiv = $this->createActor('kadiv', divisionId: $this->createDivision());
        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/employees', $this->validEmployeeData($this->createDivision()))
            ->assertForbidden();

        $this->assertSame($employeeCount, DB::table('employees')->count());
    }

    public function test_non_sda_roles_cannot_put_or_delete_employees(): void
    {
        $divisionId = $this->createDivision();
        $otherDivisionId = $this->createDivision();
        $employee = $this->createEmployeeRecord($divisionId);

        foreach (['kadiv', 'manager'] as $role) {
            $actor = $this->createActor($role, divisionId: $divisionId);

            $this->actingAs($actor, 'sanctum')
                ->putJson('/api/employees/'.$employee->id, [
                    'name' => 'Unauthorized update',
                    'division_id' => $otherDivisionId,
                ])
                ->assertForbidden();

            $this->actingAs($actor, 'sanctum')
                ->deleteJson('/api/employees/'.$employee->id)
                ->assertForbidden();
        }

        $this->assertDatabaseHas('employees', [
            'id' => $employee->id,
            'name' => 'Employee API Test',
            'division_id' => $divisionId,
        ]);
    }

    public function test_sda_employee_writes_ignore_client_controlled_creator_and_role_ids(): void
    {
        $actor = $this->createActor();
        $otherActor = $this->createActor('manager');
        $divisionId = $this->createDivision();

        $response = $this->actingAs($actor, 'sanctum')
            ->postJson('/api/employees', [
                ...$this->validEmployeeData($divisionId),
                'created_by' => $otherActor->id,
                'role_id' => $otherActor->role_id,
            ])
            ->assertCreated();

        $employeeId = $response->json('data.id');
        $this->assertDatabaseHas('employees', [
            'id' => $employeeId,
            'created_by' => $actor->id,
            'division_id' => $divisionId,
        ]);

        $nextDivisionId = $this->createDivision();

        $this->putJson('/api/employees/'.$employeeId, [
            'division_id' => $nextDivisionId,
            'created_by' => $otherActor->id,
            'role_id' => $otherActor->role_id,
        ])->assertOk();

        $this->assertDatabaseHas('employees', [
            'id' => $employeeId,
            'created_by' => $actor->id,
            'division_id' => $nextDivisionId,
        ]);
    }

    public function test_employee_create_validation_rejects_invalid_fields_and_division(): void
    {
        $actor = $this->createActor();

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/employees', [
                'employee_code' => 'KRY-2026-9000',
                'name' => '',
                'position' => 'Staff',
                'division_id' => 99999,
                'status' => 'Calon Karyawan',
                'gender' => 'Unknown',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'division_id', 'gender']);
    }

    public function test_employee_update_validation_rejects_invalid_foreign_key_and_email(): void
    {
        $actor = $this->createActor();
        $employee = $this->createEmployeeRecord($this->createDivision());

        $this->actingAs($actor, 'sanctum')
            ->putJson('/api/employees/'.$employee->id, [
                'division_id' => 99999,
                'email' => 'not-an-email',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['division_id', 'email']);
    }

    public function test_delete_is_rejected_to_preserve_employee_history(): void
    {
        $actor = $this->createActor();
        $employee = $this->createEmployeeRecord($this->createDivision());

        $this->actingAs($actor, 'sanctum')
            ->deleteJson('/api/employees/'.$employee->id)
            ->assertStatus(409)
            ->assertJsonPath('message', 'Employee tidak dapat dihapus karena memiliki atau dapat memiliki data historis. Perbarui status employee melalui endpoint update.');

        $this->assertDatabaseHas('employees', ['id' => $employee->id]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validEmployeeData(int $divisionId): array
    {
        return [
            'employee_code' => 'KRY-2026-9000',
            'name' => 'New Employee',
            'position' => 'Staff',
            'division_id' => $divisionId,
            'status' => 'Calon Karyawan',
            'start_date' => '2026-02-01',
            'gender' => 'Laki-laki',
        ];
    }

    private function createEmployeeRecord(
        int $divisionId,
        string $code = 'KRY-TEST-'.'0001',
        string $name = 'Employee API Test',
    ): Employee {
        $employee = new Employee;
        $employee->fill([
            'employee_code' => $code,
            'name' => $name,
            'position' => 'Staff',
            'division_id' => $divisionId,
            'start_date' => '2026-01-01',
        ]);
        $employee->status = 'Aktif';
        $employee->save();

        return $employee;
    }
}
