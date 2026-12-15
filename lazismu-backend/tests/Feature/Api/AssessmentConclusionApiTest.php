<?php

namespace Tests\Feature\Api;

use App\Models\Assessment;
use App\Models\Employee;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

/**
 * Tahap 2 — Bagian G: Catatan Kesimpulan & Rekomendasi SDA.
 */
class AssessmentConclusionApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    private const CONCLUSION = "Calon amil menunjukkan komitmen tinggi dan disiplin.\n\nRekomendasi: diterima sebagai amil kontrak, dengan pendampingan pada administrasi zakat.";

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_unauthenticated_request_receives_401(): void
    {
        $this->putJson('/api/assessments/1/conclusion', ['sda_conclusion' => 'x'])->assertUnauthorized();
    }

    public function test_sda_saves_and_edits_the_conclusion_on_a_draft(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/conclusion', ['sda_conclusion' => self::CONCLUSION])
            ->assertOk()
            ->assertJsonPath('message', 'Catatan kesimpulan SDA berhasil disimpan.')
            ->assertJsonPath('data.id', $assessment->id)
            ->assertJsonPath('data.sda_conclusion', self::CONCLUSION);

        $this->assertSame(self::CONCLUSION, $assessment->fresh()->sda_conclusion);

        $this->putJson('/api/assessments/'.$assessment->id.'/conclusion', ['sda_conclusion' => 'Revisi: diterima.'])
            ->assertOk();

        $this->assertSame('Revisi: diterima.', $assessment->fresh()->sda_conclusion);
        $this->assertDatabaseCount('assessments', 1);
    }

    public function test_sda_can_edit_while_assessment_needs_revision(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $this->setStatus($assessment, 'PERLU_REVISI');

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/conclusion', ['sda_conclusion' => 'Setelah revisi.'])
            ->assertOk();

        $this->assertSame('Setelah revisi.', $assessment->fresh()->sda_conclusion);
    }

    public function test_conclusion_cannot_change_after_submission_or_decision(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        DB::table('assessments')->where('id', $assessment->id)->update(['sda_conclusion' => 'Versi terkirim.']);

        foreach (['DIAJUKAN', 'REVIEW_KADIV', 'REVIEW_MANAGER', 'DISETUJUI', 'DITOLAK', 'SELESAI'] as $status) {
            $this->setStatus($assessment, $status);

            $this->actingAs($sda, 'sanctum')
                ->putJson('/api/assessments/'.$assessment->id.'/conclusion', ['sda_conclusion' => 'Diubah diam-diam.'])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('assessment');
        }

        $this->assertSame('Versi terkirim.', $assessment->fresh()->sda_conclusion);
    }

    public function test_empty_text_is_stored_as_null_and_outer_whitespace_is_trimmed(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/conclusion', ['sda_conclusion' => "  Baris satu.\nBaris dua.  \n"])
            ->assertOk()
            ->assertJsonPath('data.sda_conclusion', "Baris satu.\nBaris dua.");

        $this->putJson('/api/assessments/'.$assessment->id.'/conclusion', ['sda_conclusion' => "   \n "])
            ->assertOk()
            ->assertJsonPath('data.sda_conclusion', null);

        $this->assertNull($assessment->fresh()->sda_conclusion);
    }

    public function test_validation_rejects_missing_non_text_too_long_and_forbidden_fields(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $url = '/api/assessments/'.$assessment->id.'/conclusion';

        $this->actingAs($sda, 'sanctum')->putJson($url, [])
            ->assertUnprocessable()->assertJsonValidationErrors('sda_conclusion');
        $this->putJson($url, ['sda_conclusion' => ['bukan', 'teks']])
            ->assertUnprocessable()->assertJsonValidationErrors('sda_conclusion');
        $this->putJson($url, ['sda_conclusion' => str_repeat('a', 16001)])
            ->assertUnprocessable()->assertJsonValidationErrors('sda_conclusion');
        $this->putJson($url, ['sda_conclusion' => 'ok', 'final_result' => 'LULUS'])
            ->assertUnprocessable()->assertJsonValidationErrors('final_result');
        $this->putJson($url, ['sda_conclusion' => 'ok', 'status' => 'DISETUJUI'])
            ->assertUnprocessable()->assertJsonValidationErrors('status');

        $this->putJson($url, ['sda_conclusion' => str_repeat('ü', 16000)])->assertOk();

        $fresh = $assessment->fresh();
        $this->assertSame('DRAFT', $fresh->status);
        $this->assertNull($fresh->final_result);
    }

    public function test_kadiv_and_manager_cannot_write_the_conclusion(): void
    {
        $assessment = $this->createAssessmentFor($this->createActor());

        foreach (['kadiv', 'manager'] as $role) {
            $this->actingAs($this->createActor($role), 'sanctum')
                ->putJson('/api/assessments/'.$assessment->id.'/conclusion', ['sda_conclusion' => 'Dari '.$role])
                ->assertForbidden();
        }

        $this->assertNull($assessment->fresh()->sda_conclusion);
    }

    public function test_inactive_sda_cannot_write_the_conclusion(): void
    {
        $assessment = $this->createAssessmentFor($this->createActor());

        $this->actingAs($this->createActor('sda', false), 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/conclusion', ['sda_conclusion' => 'x'])
            ->assertForbidden();

        $this->assertNull($assessment->fresh()->sda_conclusion);
    }

    public function test_sda_kadiv_and_manager_read_the_conclusion_in_assessment_detail(): void
    {
        $divisionId = $this->createDivision();
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda, $this->createEmployee($divisionId));
        DB::table('assessments')->where('id', $assessment->id)->update(['sda_conclusion' => self::CONCLUSION]);

        $readers = [$sda, $this->createActor('kadiv', true, $divisionId), $this->createActor('manager')];
        foreach ($readers as $reader) {
            $this->actingAs($reader, 'sanctum')
                ->getJson('/api/assessments/'.$assessment->id)
                ->assertOk()
                ->assertJsonPath('data.sda_conclusion', self::CONCLUSION);
        }
    }

    public function test_kadiv_cannot_read_a_conclusion_outside_their_division(): void
    {
        $sda = $this->createActor();
        $kadiv = $this->createActor('kadiv', true, $this->createDivision());
        $outOfScope = $this->createAssessmentFor($sda, $this->createEmployee($this->createDivision()));
        DB::table('assessments')->where('id', $outOfScope->id)->update(['sda_conclusion' => 'Rahasia divisi lain.']);

        $this->actingAs($kadiv, 'sanctum')
            ->getJson('/api/assessments/'.$outOfScope->id)
            ->assertNotFound()
            ->assertDontSee('Rahasia divisi lain.');
    }

    public function test_changes_are_audited_only_when_the_text_changes(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        $url = '/api/assessments/'.$assessment->id.'/conclusion';

        $this->actingAs($sda, 'sanctum')->putJson($url, ['sda_conclusion' => 'Versi pertama.'])->assertOk();
        $this->putJson($url, ['sda_conclusion' => 'Versi pertama.'])->assertOk();
        $this->putJson($url, ['sda_conclusion' => 'Versi kedua.'])->assertOk();

        $audits = DB::table('audit_logs')
            ->where('action', 'SDA_CONCLUSION_UPDATE')
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->orderBy('id')
            ->get();

        $this->assertCount(2, $audits);
        $this->assertSame($sda->id, (int) $audits[0]->user_id);
        $this->assertSame(['fields' => ['sda_conclusion'], 'values' => ['sda_conclusion' => null]], json_decode($audits[0]->old_data, true));
        $this->assertSame(['fields' => ['sda_conclusion'], 'values' => ['sda_conclusion' => 'Versi pertama.']], json_decode($audits[0]->new_data, true));
        $this->assertSame(['fields' => ['sda_conclusion'], 'values' => ['sda_conclusion' => 'Versi kedua.']], json_decode($audits[1]->new_data, true));
    }

    public function test_saving_the_conclusion_leaves_scores_and_other_sections_untouched(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createAssessmentFor($sda);
        DB::table('assessments')->where('id', $assessment->id)->update([
            'total_score' => '30.00',
            'average_score' => '7.50',
            'score_percentage' => '75.00',
        ]);
        $before = (array) DB::table('assessments')->where('id', $assessment->id)->first();

        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$assessment->id.'/conclusion', ['sda_conclusion' => self::CONCLUSION])
            ->assertOk();

        $after = (array) DB::table('assessments')->where('id', $assessment->id)->first();
        foreach (['status', 'total_score', 'average_score', 'score_percentage', 'final_result', 'submitted_at', 'completed_at'] as $column) {
            $this->assertSame($before[$column], $after[$column], $column.' berubah');
        }
    }

    private function createAssessmentFor(User $actor, ?Employee $employee = null): Assessment
    {
        return $this->createAssessment($actor, $this->createType(), $employee);
    }

    private function setStatus(Assessment $assessment, string $status): void
    {
        DB::table('assessments')->where('id', $assessment->id)->update(['status' => $status]);
    }
}
