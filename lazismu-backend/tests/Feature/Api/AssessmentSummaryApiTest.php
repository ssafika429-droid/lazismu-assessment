<?php

namespace Tests\Feature\Api;

use App\Models\Assessment;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

/**
 * Tahap 5 — ringkasan jumlah asesmen dalam satu permintaan untuk dashboard.
 */
class AssessmentSummaryApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_summary_counts_by_status_and_type_and_matches_the_list_totals(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $first = $this->createAssessment($sda, $type);
        $second = $this->createAssessment($sda, $type);
        $third = $this->createAssessment($sda, $type);
        Assessment::query()->whereKey($second->id)->update(['status' => 'REVIEW_KADIV']);
        Assessment::query()->whereKey($third->id)->update(['status' => 'REVIEW_KADIV']);

        $response = $this->actingAs($sda, 'sanctum')->getJson('/api/assessments/summary')
            ->assertOk()
            ->assertJsonPath('data.total', 3)
            ->assertJsonPath('data.by_status.DRAFT', 1)
            ->assertJsonPath('data.by_status.REVIEW_KADIV', 2)
            ->assertJsonPath('data.by_type.'.$type->code, 3);

        $listTotal = $this->getJson('/api/assessments?status=REVIEW_KADIV&per_page=1')->json('meta.total');
        $this->assertSame($listTotal, $response->json('data.by_status.REVIEW_KADIV'));
        $this->assertNotNull($first);
    }

    public function test_kadiv_summary_is_limited_to_their_own_division_and_unauthenticated_is_rejected(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $own = $this->createAssessment($sda, $type);
        $this->createAssessment($sda, $type); // divisi lain
        $kadiv = $this->createActor('kadiv', divisionId: (int) $own->employee->division_id);

        $this->actingAs($kadiv, 'sanctum')->getJson('/api/assessments/summary')
            ->assertOk()
            ->assertJsonPath('data.total', 1);

        $this->app['auth']->forgetGuards();
        $this->getJson('/api/assessments/summary')->assertUnauthorized();
    }
}
