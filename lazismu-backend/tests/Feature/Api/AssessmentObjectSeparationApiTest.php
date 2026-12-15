<?php

namespace Tests\Feature\Api;

use App\Models\Assessment;
use App\Models\AssessmentType;
use App\Models\Employee;
use App\Services\QuestionBank\QuestionBankConfigurationService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use LogicException;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

/**
 * Kelola Asesmen per objek: Rekrutmen, Karyawan Kontrak, Promosi Kadiv, Promosi Manager.
 * Memastikan pemisahan data benar-benar terjadi di backend (bukan hanya di tampilan).
 * SQLite in-memory; tidak menyentuh database nyata.
 */
class AssessmentObjectSeparationApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        Schema::connection('sqlite')->table('indicators', function (Blueprint $table): void {
            $table->text('description')->nullable();
            $table->unsignedInteger('display_order')->default(1);
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();
        });
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_promosi_manager_is_listed_as_its_own_assessment_type_once_its_row_exists(): void
    {
        $sda = $this->createActor();
        foreach (['REKRUTMEN', 'STUDI_KONTRAK', 'PROMOSI_KADIV'] as $code) {
            $this->typeWithCode($code);
        }

        $codes = fn () => collect($this->actingAs($sda, 'sanctum')->getJson('/api/assessment-types')->assertOk()->json('data'))->pluck('code')->all();
        $this->assertSame(['REKRUTMEN', 'STUDI_KONTRAK', 'PROMOSI_KADIV'], $codes());

        $manager = $this->typeWithCode('PROMOSI_MANAGER');
        $this->assertSame(['REKRUTMEN', 'STUDI_KONTRAK', 'PROMOSI_KADIV', 'PROMOSI_MANAGER'], $codes());
        $this->assertNotSame($manager->id, AssessmentType::query()->where('code', 'PROMOSI_KADIV')->value('id'));
    }

    public function test_indicators_of_one_object_do_not_change_another_object(): void
    {
        $sda = $this->createActor();
        $kadiv = $this->typeWithCode('PROMOSI_KADIV');
        $manager = $this->typeWithCode('PROMOSI_MANAGER');

        $kadivId = $this->actingAs($sda, 'sanctum')->postJson('/api/indicators', [
            'indicator_code' => 'KDV-001', 'assessment_type' => 'PROMOSI_KADIV', 'name' => 'Kepemimpinan', 'weight' => '100',
        ])->assertCreated()->json('data.id');
        $managerId = $this->postJson('/api/indicators', [
            'indicator_code' => 'MGR-001', 'assessment_type' => 'PROMOSI_MANAGER', 'name' => 'Kepemimpinan Strategis', 'weight' => '100',
        ])->assertCreated()->json('data.id');

        $this->getJson('/api/indicators?assessment_type=PROMOSI_MANAGER')
            ->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $managerId)
            ->assertJsonPath('data.0.assessment_type.code', 'PROMOSI_MANAGER');

        $this->putJson('/api/indicators/'.$kadivId, ['name' => 'Kepemimpinan Divisi', 'description' => null, 'weight' => '60'])->assertOk();
        $this->deleteJson('/api/indicators/'.$kadivId)->assertOk();

        $managerRow = DB::table('indicators')->where('id', $managerId)->first();
        $this->assertSame('Kepemimpinan Strategis', $managerRow->name);
        $this->assertEquals(100, (float) $managerRow->weight);
        $this->assertEquals(1, (int) $managerRow->is_active);
        $this->assertSame((int) $manager->id, (int) $managerRow->assessment_type_id);
        $this->assertNotSame((int) $kadiv->id, (int) $managerRow->assessment_type_id);
    }

    public function test_indicator_order_can_be_changed_within_one_object(): void
    {
        $sda = $this->createActor();
        $this->typeWithCode('REKRUTMEN');
        $first = $this->actingAs($sda, 'sanctum')->postJson('/api/indicators', [
            'indicator_code' => 'REK-001', 'assessment_type' => 'REKRUTMEN', 'name' => 'Komitmen', 'weight' => '50', 'display_order' => 1,
        ])->assertCreated()->json('data.id');
        $second = $this->postJson('/api/indicators', [
            'indicator_code' => 'REK-002', 'assessment_type' => 'REKRUTMEN', 'name' => 'Empati', 'weight' => '50', 'display_order' => 2,
        ])->assertCreated()->json('data.id');

        $this->putJson('/api/indicators/'.$first, ['name' => 'Komitmen', 'description' => null, 'weight' => '50', 'display_order' => 2])
            ->assertOk()->assertJsonPath('data.display_order', 2);
        $this->putJson('/api/indicators/'.$second, ['name' => 'Empati', 'description' => null, 'weight' => '50', 'display_order' => 1])
            ->assertOk();

        $this->assertSame([$second, $first], collect($this->getJson('/api/indicators?assessment_type=REKRUTMEN')->json('data'))->pluck('id')->all());

        $this->putJson('/api/indicators/'.$first, ['name' => 'Komitmen', 'description' => null, 'weight' => '50', 'display_order' => 0])
            ->assertUnprocessable()->assertJsonValidationErrors('display_order');
    }

    public function test_each_object_publishes_its_own_form_and_running_assessments_keep_their_snapshot(): void
    {
        $sda = $this->createActor();
        $kadivType = $this->typeWithCode('PROMOSI_KADIV');
        $managerType = $this->typeWithCode('PROMOSI_MANAGER');
        $kadiv = $this->createPublishedQuestionBankConfiguration($kadivType, $sda);
        $manager = $this->createPublishedQuestionBankConfiguration($managerType, $sda);
        $candidate = $this->employeeWithStatus('Kandidat Promosi Manager');

        // Penilaian Promosi Manager memakai formulir terbit Promosi Manager, bukan Promosi Kadiv.
        $this->actingAs($sda, 'sanctum')->getJson('/api/question-bank/configurations/published?assessment_type_id='.$managerType->id)
            ->assertOk()->assertJsonPath('data.id', $manager['configuration_id']);
        $assessmentId = $this->actingAs($sda, 'sanctum')->postJson('/api/assessments', [
            'employee_id' => $candidate->id,
            'assessment_type_id' => $managerType->id,
        ])->assertCreated()->json('data.id');

        $snapshotConfigs = DB::table('assessment_question_snapshots')->where('assessment_id', $assessmentId)->pluck('configuration_id')->unique()->values()->all();
        $this->assertSame([$manager['configuration_id']], array_map('intval', $snapshotConfigs));
        $before = DB::table('assessment_question_snapshots')->where('assessment_id', $assessmentId)->orderBy('id')->get()->toArray();

        // Draf baru Promosi Manager diubah lalu diterbitkan sebagai versi berikutnya.
        $service = app(QuestionBankConfigurationService::class);
        $draftId = (int) $service->create($sda, (int) $managerType->id)->id;
        foreach ($manager['indicator_ids'] as $index => $indicatorId) {
            $this->createQuestionBankItem($sda, $draftId, $indicatorId, $index + 1, 'Pertanyaan baru '.$index, 'SCORE', '1.00', '10.00', true);
        }
        $this->createQuestionBankItem($sda, $draftId, null, 99, 'Uraian baru', 'TEXT', null, null, true);
        $service->publish($sda, $draftId);

        $this->getJson('/api/question-bank/configurations/published?assessment_type_id='.$managerType->id)
            ->assertOk()->assertJsonPath('data.id', $draftId);
        // Formulir terbit Promosi Kadiv tidak ikut berubah.
        $this->getJson('/api/question-bank/configurations/published?assessment_type_id='.$kadivType->id)
            ->assertOk()->assertJsonPath('data.id', $kadiv['configuration_id']);
        // Asesmen yang sudah berjalan tetap memakai snapshot saat dimulai.
        $after = DB::table('assessment_question_snapshots')->where('assessment_id', $assessmentId)->orderBy('id')->get()->toArray();
        $this->assertEquals($before, $after);
        $this->assertSame('SUPERSEDED', DB::table('question_bank_configurations')->where('id', $manager['configuration_id'])->value('status'));

        // Asesmen baru memakai versi terbaru.
        $nextCandidate = $this->employeeWithStatus('Kandidat Promosi Manager');
        $nextId = $this->postJson('/api/assessments', ['employee_id' => $nextCandidate->id, 'assessment_type_id' => $managerType->id])
            ->assertCreated()->json('data.id');
        $this->assertSame([$draftId], array_map('intval', DB::table('assessment_question_snapshots')->where('assessment_id', $nextId)->pluck('configuration_id')->unique()->values()->all()));
    }

    public function test_configuration_list_reports_content_counts_for_the_publication_history(): void
    {
        $sda = $this->createActor();
        $kadivType = $this->typeWithCode('PROMOSI_KADIV');
        $managerType = $this->typeWithCode('PROMOSI_MANAGER');
        $kadiv = $this->createPublishedQuestionBankConfiguration($kadivType, $sda);
        $this->createPublishedQuestionBankConfiguration($managerType, $sda, ['50.00', '50.00']);

        $this->actingAs($sda);
        $rows = $this->getJson('/api/question-bank/configurations?assessment_type_id='.$kadivType->id)
            ->assertOk()
            ->json('data');

        $this->assertCount(1, $rows);
        $this->assertSame($kadiv['configuration_id'], $rows[0]['id']);
        $this->assertSame(5, $rows[0]['items_count']);
        $this->assertSame(4, $rows[0]['score_items_count']);
        $this->assertSame(1, $rows[0]['text_items_count']);
        $this->assertSame(4, $rows[0]['indicators_count']);

        $managerRows = $this->getJson('/api/question-bank/configurations?assessment_type_id='.$managerType->id)
            ->assertOk()
            ->json('data');
        $this->assertSame(2, $managerRows[0]['indicators_count']);
        $this->assertSame(3, $managerRows[0]['items_count']);
    }

    public function test_object_without_a_published_form_has_no_fallback_to_another_object(): void
    {
        $sda = $this->createActor();
        $kadivType = $this->typeWithCode('PROMOSI_KADIV');
        $managerType = $this->typeWithCode('PROMOSI_MANAGER');
        $this->createPublishedQuestionBankConfiguration($kadivType, $sda);
        $candidate = $this->employeeWithStatus('Kandidat Promosi Manager');

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/question-bank/configurations/published?assessment_type_id='.$managerType->id)
            ->assertNotFound();
        $this->postJson('/api/assessments', ['employee_id' => $candidate->id, 'assessment_type_id' => $managerType->id])
            ->assertStatus(409);
        $this->assertSame(0, Assessment::query()->count());
    }

    public function test_question_list_reports_where_each_question_is_used(): void
    {
        $sda = $this->createActor();
        $kadivType = $this->typeWithCode('PROMOSI_KADIV');
        $managerType = $this->typeWithCode('PROMOSI_MANAGER');
        $kadiv = $this->createPublishedQuestionBankConfiguration($kadivType, $sda);
        $manager = $this->createPublishedQuestionBankConfiguration($managerType, $sda);

        $questions = collect($this->actingAs($sda, 'sanctum')->getJson('/api/question-bank/questions?per_page=100')->assertOk()->json('data'))->keyBy('id');

        $kadivUsage = $questions[$kadiv['question_ids'][0]]['usage'];
        $this->assertSame([['configuration_id' => $kadiv['configuration_id'], 'status' => 'PUBLISHED', 'version_number' => 1, 'assessment_type' => ['id' => $kadivType->id, 'code' => 'PROMOSI_KADIV', 'name' => 'Jenis PROMOSI_KADIV']]], $kadivUsage);
        $this->assertSame('PROMOSI_MANAGER', $questions[$manager['question_ids'][0]]['usage'][0]['assessment_type']['code']);

        // Versi yang sudah digantikan tidak dihitung sebagai pemakaian.
        DB::table('question_bank_configurations')->where('id', $kadiv['configuration_id'])->update(['status' => 'SUPERSEDED']);
        $this->assertSame([], collect($this->getJson('/api/question-bank/questions?per_page=100')->json('data'))->keyBy('id')[$kadiv['question_ids'][0]]['usage']);
    }

    public function test_promosi_manager_migration_adds_one_row_and_never_drops_a_used_type(): void
    {
        $migration = require base_path('database/migrations/2026_12_10_000002_add_promosi_manager_assessment_type.php');

        $migration->up();
        $migration->up();
        $this->assertSame(1, DB::table('assessment_types')->where('code', 'PROMOSI_MANAGER')->count());
        $row = DB::table('assessment_types')->where('code', 'PROMOSI_MANAGER')->first();
        $this->assertSame('Promosi Manager', $row->name);
        $this->assertEquals(1, (int) $row->is_active);

        $typeId = (int) $row->id;
        $type = AssessmentType::query()->findOrFail($typeId);
        $indicatorId = $this->addIndicator($type, '100.00');
        try {
            $migration->down();
            $this->fail('Rollback seharusnya ditolak karena jenis asesmen sudah dipakai.');
        } catch (LogicException $exception) {
            $this->assertStringContainsString('indicators', $exception->getMessage());
        }
        $this->assertSame(1, DB::table('assessment_types')->where('id', $typeId)->count());

        DB::table('indicators')->where('id', $indicatorId)->delete();
        $migration->down();
        $this->assertSame(0, DB::table('assessment_types')->where('code', 'PROMOSI_MANAGER')->count());
    }

    private function typeWithCode(string $code): AssessmentType
    {
        $id = DB::table('assessment_types')->insertGetId([
            'code' => $code,
            'name' => 'Jenis '.$code,
            'is_active' => true,
            'created_at' => now(),
        ]);

        return AssessmentType::query()->findOrFail($id);
    }

    private function employeeWithStatus(string $status): Employee
    {
        $employee = $this->createEmployee();
        DB::table('employees')->where('id', $employee->id)->update(['status' => $status]);

        return $employee->fresh();
    }
}
