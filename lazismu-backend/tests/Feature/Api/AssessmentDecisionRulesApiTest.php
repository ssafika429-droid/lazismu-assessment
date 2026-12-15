<?php

namespace Tests\Feature\Api;

use App\Models\Assessment;
use App\Models\AssessmentType;
use App\Models\User;
use App\Services\Assessment\AssessmentScoringService;
use Illuminate\Support\Facades\DB;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

/**
 * Tahap 4 — skor resmi (persentase berbobot), jabatan tujuan promosi, dan keputusan Manager.
 */
class AssessmentDecisionRulesApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_official_score_is_the_weighted_percentage_and_raw_values_stay_separate(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $first = $this->addIndicator($type, '60.00');
        $second = $this->addIndicator($type, '40.00');
        $assessment = $this->createAssessment($sda, $type);
        $scoring = app(AssessmentScoringService::class);
        $scoring->recordScore($sda, $assessment->id, $first, '10.00');
        $scoring->recordScore($sda, $assessment->id, $second, '5.00');

        // Hitung manual: 10/10*60 + 5/10*40 = 60 + 20 = 80%. Total mentah 15, rata-rata 7,5.
        $this->assertDatabaseHas('assessments', [
            'id' => $assessment->id,
            'total_score' => '15.00',
            'average_score' => '7.50',
            'score_percentage' => '80.00',
        ]);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/assessments/'.$assessment->id)
            ->assertOk()
            ->assertJsonPath('data.total_score', '15.00')
            ->assertJsonPath('data.average_score', '7.50')
            ->assertJsonPath('data.score_percentage', '80.00');
    }

    public function test_promotion_target_position_is_required_stored_and_current_position_comes_from_employee(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createPromotionAssessment($sda, 'PROMOSI_KADIV');
        $url = '/api/assessments/'.$assessment->id.'/promotion';

        $this->actingAs($sda, 'sanctum')->putJson($url, [])->assertUnprocessable()
            ->assertJsonValidationErrors('proposed_position');
        $this->putJson($url, ['proposed_position' => '   '])->assertUnprocessable();

        $this->putJson($url, ['proposed_position' => 'Kepala Divisi Keuangan'])
            ->assertOk()
            ->assertJsonPath('data.proposed_position', 'Kepala Divisi Keuangan')
            ->assertJsonPath('data.current_position', 'Test position');

        $this->assertDatabaseHas('promotion_details', [
            'assessment_id' => $assessment->id,
            'current_position' => 'Test position',
            'proposed_position' => 'Kepala Divisi Keuangan',
        ]);
        $this->assertSame(1, DB::table('promotion_details')->count());

        // Edit tidak membuat baris kedua dan tampil di detail asesmen.
        $this->putJson($url, ['proposed_position' => 'Kepala Divisi SDM'])->assertOk();
        $this->assertSame(1, DB::table('promotion_details')->count());
        $this->getJson('/api/assessments/'.$assessment->id)
            ->assertOk()
            ->assertJsonPath('data.promotion_detail.proposed_position', 'Kepala Divisi SDM');
        $this->getJson($url)->assertOk()->assertJsonPath('data.proposed_position', 'Kepala Divisi SDM');
    }

    public function test_promotion_target_position_is_rejected_for_other_types_and_non_sda_roles(): void
    {
        $sda = $this->createActor();
        $plain = $this->createAssessment($sda, $this->createType());
        $this->actingAs($sda, 'sanctum')
            ->putJson('/api/assessments/'.$plain->id.'/promotion', ['proposed_position' => 'X'])
            ->assertUnprocessable();

        $promo = $this->createPromotionAssessment($sda, 'PROMOSI_MANAGER');
        $manager = $this->createActor('manager');
        $this->actingAs($manager, 'sanctum')
            ->putJson('/api/assessments/'.$promo->id.'/promotion', ['proposed_position' => 'X'])
            ->assertForbidden();
        $this->assertSame(0, DB::table('promotion_details')->count());
    }

    public function test_promotion_cannot_be_submitted_without_target_position(): void
    {
        $sda = $this->createActor();
        $assessment = $this->createPromotionAssessment($sda, 'PROMOSI_MANAGER', withScores: true);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/submit')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('proposed_position');
        $this->assertSame('DRAFT', $assessment->fresh()->status);

        $this->putJson('/api/assessments/'.$assessment->id.'/promotion', ['proposed_position' => 'Manajer Program'])->assertOk();
        $this->postJson('/api/assessments/'.$assessment->id.'/submit')->assertOk();
    }

    public function test_manager_decision_fills_final_result_without_changing_the_employee(): void
    {
        foreach ([['APPROVE', 'Disetujui', 'DISETUJUI'], ['REJECT', 'Ditolak', 'DITOLAK'], ['REVISION', 'Perlu Revisi', 'PERLU_REVISI']] as [$action, $label, $status]) {
            [$sda, $assessment] = $this->createSubmittedAtManager();
            $employeeBefore = (array) DB::table('employees')->where('id', $assessment->employee_id)->first();
            $manager = $this->createActor('manager');

            $this->actingAs($manager, 'sanctum')
                ->postJson('/api/assessments/'.$assessment->id.'/manager-review', [
                    'action' => $action,
                    'comments' => 'Catatan keputusan.',
                ])->assertOk();

            $this->assertSame($status, $assessment->fresh()->status);
            $this->assertSame($label, $assessment->fresh()->final_result);
            $this->assertSame($employeeBefore, (array) DB::table('employees')->where('id', $assessment->employee_id)->first());
            $this->assertNotNull(DB::table('assessment_reviews')->where('assessment_id', $assessment->id)->value('reviewed_at'));
            $this->getJson('/api/assessments/'.$assessment->id)
                ->assertOk()
                ->assertJsonPath('data.final_result', $label)
                ->assertJsonPath('data.manager_decision.note', 'Catatan keputusan.');
        }
    }

    public function test_final_result_is_cleared_when_a_revised_assessment_is_resubmitted(): void
    {
        [$sda, $assessment] = $this->createSubmittedAtManager();
        $manager = $this->createActor('manager');
        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/manager-review', ['action' => 'REVISION', 'comments' => 'Perbaiki.'])
            ->assertOk();
        $this->assertSame('Perlu Revisi', $assessment->fresh()->final_result);

        $this->actingAs($sda, 'sanctum')->postJson('/api/assessments/'.$assessment->id.'/submit')->assertOk();
        $this->assertNull($assessment->fresh()->final_result);
    }

    public function test_kadiv_review_does_not_set_final_result(): void
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $this->actingAs($sda, 'sanctum')->postJson('/api/assessments/'.$assessment->id.'/submit')->assertOk();
        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', ['action' => 'APPROVE'])
            ->assertOk();

        $this->assertNull($assessment->fresh()->final_result);
    }

    public function test_final_result_of_assessments_decided_before_the_column_was_filled_is_derived_from_the_manager_review(): void
    {
        [$sda, $assessment] = $this->createSubmittedAtManager();
        $manager = $this->createActor('manager');
        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/manager-review', ['action' => 'APPROVE'])
            ->assertOk();
        DB::table('assessments')->where('id', $assessment->id)->update(['final_result' => null]);

        $this->getJson('/api/assessments/'.$assessment->id)->assertOk()->assertJsonPath('data.final_result', 'Disetujui');
        $this->getJson('/api/reports')->assertOk()
            ->assertJsonPath('data.0.final_result', 'Disetujui')
            ->assertJsonPath('data.0.total_score', '16.00');
        $this->assertNull($assessment->fresh()->final_result);
    }

    /**
     * @return array{0: User, 1: Assessment}
     */
    private function createSubmittedAtManager(): array
    {
        [$sda, $assessment] = $this->createCompleteAssessment();
        $kadiv = $this->createActor('kadiv', divisionId: (int) $assessment->employee->division_id);
        $this->actingAs($sda, 'sanctum')->postJson('/api/assessments/'.$assessment->id.'/submit')->assertOk();
        $this->actingAs($kadiv, 'sanctum')
            ->postJson('/api/assessments/'.$assessment->id.'/kadiv-review', ['action' => 'APPROVE'])
            ->assertOk();

        return [$sda, $assessment->fresh()];
    }

    /**
     * @return array{0: User, 1: Assessment}
     */
    private function createCompleteAssessment(): array
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $first = $this->addIndicator($type, '40.00');
        $second = $this->addIndicator($type, '60.00');
        $assessment = $this->createAssessment($sda, $type);
        $scoring = app(AssessmentScoringService::class);
        $scoring->recordScore($sda, $assessment->id, $first, '8.00');
        $scoring->recordScore($sda, $assessment->id, $second, '8.00');

        return [$sda, $assessment->fresh()];
    }

    private function createPromotionAssessment(User $sda, string $code, bool $withScores = false): Assessment
    {
        $id = DB::table('assessment_types')->insertGetId([
            'code' => $code,
            'name' => $code,
            'is_active' => true,
            'created_at' => now(),
        ]);
        $type = AssessmentType::query()->findOrFail($id);
        $first = $this->addIndicator($type, '100.00');
        $assessment = $this->createAssessment($sda, $type);

        if ($withScores) {
            app(AssessmentScoringService::class)->recordScore($sda, $assessment->id, $first, '8.00');
        }

        return $assessment->fresh();
    }
}
