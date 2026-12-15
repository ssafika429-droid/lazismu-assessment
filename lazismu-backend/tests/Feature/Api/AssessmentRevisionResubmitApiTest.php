<?php

namespace Tests\Feature\Api;

use App\Models\Assessment;
use App\Models\User;
use App\Services\Assessment\AssessmentAnswerService;
use App\Services\Assessment\AssessmentService;
use Illuminate\Support\Facades\DB;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

/**
 * Diagnosis Edit dan pengajuan ulang asesmen PERLU_REVISI (Rekrutmen, Question Bank).
 * Alur bisnis: SDA -> Kadiv -> Manager; revisi dari reviewer mana pun kembali ke SDA,
 * lalu pengajuan ulang selalu masuk lagi ke review Kadiv.
 */
class AssessmentRevisionResubmitApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    /**
     * @return array{0: User, 1: Assessment, 2: User, 3: User}
     */
    private function submittedQuestionBankAssessment(): array
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $this->createPublishedQuestionBankConfiguration($type, $sda);
        $employee = $this->createEmployee();
        $assessment = app(AssessmentService::class)->create($sda, [
            'employee_id' => $employee->id,
            'assessment_type_id' => $type->id,
        ]);
        $answers = DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)->orderBy('id')->get()
            ->map(fn ($snapshot): array => [
                'snapshot_id' => (int) $snapshot->id,
                ($snapshot->response_type_snapshot === 'SCORE' ? 'score' : 'text') => $snapshot->response_type_snapshot === 'SCORE' ? '8.00' : 'Jawaban valid.',
            ])->all();
        app(AssessmentAnswerService::class)->save($sda, (int) $assessment->id, $answers);
        $kadiv = $this->createActor('kadiv', divisionId: (int) $employee->division_id);
        $manager = $this->createActor('manager');

        $this->actingAs($sda, 'sanctum')->postJson('/api/assessments/'.$assessment->id.'/submit')->assertOk();

        return [$sda, $assessment->fresh(), $kadiv, $manager];
    }

    public function test_manager_revision_returns_to_sda_and_resubmission_goes_back_through_kadiv_then_manager(): void
    {
        [$sda, $assessment, $kadiv, $manager] = $this->submittedQuestionBankAssessment();

        $this->actingAs($kadiv, 'sanctum')->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', ['action' => 'APPROVE'])
            ->assertOk()->assertJsonPath('data.status', 'REVIEW_MANAGER');
        $this->actingAs($manager, 'sanctum')->postJson('/api/assessments/'.$assessment->id.'/manager-review', ['action' => 'REVISION', 'comments' => 'Perbaiki uraian.'])
            ->assertOk()->assertJsonPath('data.status', 'PERLU_REVISI');

        // Asesmen lama dilanjutkan (bukan dibuat baru): masih bisa ditemukan lewat daftar SDA berdasarkan status.
        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments?status=PERLU_REVISI&employee_id='.$assessment->employee_id.'&per_page=100')
            ->assertOk()
            ->assertJsonPath('data.0.id', $assessment->id);

        // Menyimpan jawaban saat PERLU_REVISI wajib menyertakan alasan revisi.
        $snapshotId = (int) DB::table('assessment_question_snapshots')->where('assessment_id', $assessment->id)->where('response_type_snapshot', 'TEXT')->value('id');
        $this->actingAs($sda, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/question-answers', ['answers' => [['snapshot_id' => $snapshotId, 'text' => 'Uraian diperbaiki.']]])
            ->assertUnprocessable()->assertJsonValidationErrors('revision_reason');
        $this->actingAs($sda, 'sanctum')
            ->patchJson('/api/assessments/'.$assessment->id.'/question-answers', ['answers' => [['snapshot_id' => $snapshotId, 'text' => 'Uraian diperbaiki.']], 'revision_reason' => 'Memperbaiki uraian sesuai catatan Manager.'])
            ->assertOk();

        // Pengajuan ulang: selalu kembali ke Kadiv (bukan langsung ke Manager).
        $this->actingAs($sda, 'sanctum')->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertOk()->assertJsonPath('data.status', 'REVIEW_KADIV');

        $this->actingAs($manager, 'sanctum')->postJson('/api/assessments/'.$assessment->id.'/manager-review', ['action' => 'APPROVE'])
            ->assertUnprocessable(); // Manager belum bisa memutuskan sebelum Kadiv menyetujui ulang.
        $this->actingAs($kadiv, 'sanctum')->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', ['action' => 'APPROVE'])
            ->assertOk()->assertJsonPath('data.status', 'REVIEW_MANAGER');
        $this->actingAs($manager, 'sanctum')->postJson('/api/assessments/'.$assessment->id.'/manager-review', ['action' => 'APPROVE'])
            ->assertOk()->assertJsonPath('data.status', 'DISETUJUI');
    }

    public function test_only_active_sda_can_save_and_resubmit_a_revision_other_roles_get_403(): void
    {
        [$sda, $assessment, $kadiv, $manager] = $this->submittedQuestionBankAssessment();
        $this->actingAs($kadiv, 'sanctum')->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', ['action' => 'REVISION', 'comments' => 'Revisi.'])
            ->assertOk()->assertJsonPath('data.status', 'PERLU_REVISI');

        // 403 pada pengajuan ulang / simpan jawaban / cek formulir terbit hanya terjadi bila peran bukan SDA atau akun nonaktif.
        foreach ([$kadiv, $manager] as $other) {
            $this->actingAs($other, 'sanctum')->postJson('/api/assessments/'.$assessment->id.'/submit')->assertForbidden();
            $this->actingAs($other, 'sanctum')->patchJson('/api/assessments/'.$assessment->id.'/question-answers', ['answers' => []])->assertForbidden();
            $this->actingAs($other, 'sanctum')->getJson('/api/question-bank/configurations/published?assessment_type_id='.$assessment->assessment_type_id)->assertForbidden();
        }

        DB::table('users')->where('id', $sda->id)->update(['is_active' => false]);
        $this->actingAs($sda->fresh(), 'sanctum')->postJson('/api/assessments/'.$assessment->id.'/submit')->assertForbidden();

        DB::table('users')->where('id', $sda->id)->update(['is_active' => true]);
        $this->actingAs($sda->fresh(), 'sanctum')->getJson('/api/question-bank/configurations/published?assessment_type_id='.$assessment->assessment_type_id)->assertOk();
    }

    public function test_resubmitting_without_new_changes_after_revision_is_accepted_by_status_rules(): void
    {
        [$sda, $assessment, $kadiv] = $this->submittedQuestionBankAssessment();
        $this->actingAs($kadiv, 'sanctum')->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', ['action' => 'REVISION', 'comments' => 'Revisi.'])->assertOk();

        $this->actingAs($sda, 'sanctum')->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertOk()->assertJsonPath('data.status', 'REVIEW_KADIV');
    }
}
