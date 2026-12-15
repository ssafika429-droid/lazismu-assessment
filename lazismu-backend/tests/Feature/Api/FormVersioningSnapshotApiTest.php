<?php

namespace Tests\Feature\Api;

use App\Models\AssessmentType;
use App\Models\Indicator;
use App\Models\User;
use App\Services\QuestionBank\QuestionBankConfigurationService;
use App\Services\QuestionBank\QuestionBankIndicatorService;
use App\Services\QuestionBank\QuestionBankQuestionService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

/**
 * Versi formulir (template), snapshot asesmen, dan jawaban: asesmen yang sudah berjalan
 * tidak boleh berubah ketika formulir diubah atau versi baru diterbitkan.
 * SQLite in-memory; tidak menyentuh database nyata.
 */
class FormVersioningSnapshotApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    private User $sda;

    private AssessmentType $type;

    /** @var array{configuration_id: int, indicator_ids: array<int, int>, question_ids: array<int, int>, item_ids: array<int, int>} */
    private array $v1;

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

        $this->sda = $this->createActor();
        $this->type = $this->createType();
        // Versi 1: dua indikator (60% dan 40%), masing-masing satu soal skor, ditambah satu uraian.
        $this->v1 = $this->createPublishedQuestionBankConfiguration($this->type, $this->sda, ['60.00', '40.00']);
    }

    public function test_running_assessment_keeps_questions_indicators_answers_and_scores_when_version_2_is_published(): void
    {
        $oldId = $this->startAssessment();
        $oldSnap = $this->snapshotsOf($oldId);
        $this->assertSame([$this->v1['configuration_id']], $this->configurationIds($oldId));

        // Jawaban pertama: 8 (bobot 60%) dan 6 (bobot 40%) => 48 + 24 = 72%.
        $this->answer($oldId, [
            [$this->snapshotIdForItem($oldId, $this->v1['item_ids'][0]), 8],
            [$this->snapshotIdForItem($oldId, $this->v1['item_ids'][1]), 6],
        ]);
        $this->assertSame('72.00', $this->percentage($oldId));

        // SDA mengganti nama indikator, merevisi isi soal, lalu menerbitkan versi 2.
        $renamed = $this->renameIndicator($this->v1['indicator_ids'][0], 'Nama Indikator Baru');
        $this->assertSame('Nama Indikator Baru', $renamed->name);
        $v2 = $this->publishVersion2WithRevisedFirstQuestion();

        // Asesmen lama: seluruh snapshot soal dan indikator persis sama, jawaban tetap ada.
        $this->assertEquals($oldSnap, $this->snapshotsOf($oldId));
        $this->assertSame([$this->v1['configuration_id']], $this->configurationIds($oldId));
        $this->assertSame('72.00', $this->percentage($oldId));
        $this->assertSame(2, DB::table('assessment_answers')->whereIn('snapshot_id', array_column($oldSnap, 'id'))->where('response_type', 'SCORE')->count());

        // Tampilan questionnaire asesmen lama memakai snapshot (nama indikator dan teks soal lama).
        $json = $this->actingAs($this->sda, 'sanctum')->getJson('/api/assessments/'.$oldId.'/questionnaire')->assertOk()->json('data');
        $prompts = collect($json['questionnaire']['questions'] ?? $json['questions'] ?? [])->pluck('prompt')->all();
        $this->assertContains('Question 1', $prompts);
        $this->assertNotContains('Question 1 revisi versi 2', $prompts);
        $indicatorNames = collect($json['questionnaire']['questions'] ?? $json['questions'] ?? [])->pluck('indicator.name')->filter()->all();
        $this->assertNotContains('Nama Indikator Baru', $indicatorNames);

        // Mengubah jawaban asesmen lama tetap dihitung dengan bobot dan skala snapshot-nya: 8 -> 10 => 60 + 24 = 84%.
        $this->answer($oldId, [[$this->snapshotIdForItem($oldId, $this->v1['item_ids'][0]), 10]]);
        $this->assertSame('84.00', $this->percentage($oldId));
        $this->assertEquals(
            array_map(fn ($row) => $row->prompt_snapshot, $oldSnap),
            array_map(fn ($row) => $row->prompt_snapshot, $this->snapshotsOf($oldId)),
        );

        // Versi 1 menjadi arsip dan isinya tidak berubah (riwayat penerbitan).
        $this->assertSame('SUPERSEDED', DB::table('question_bank_configurations')->where('id', $this->v1['configuration_id'])->value('status'));
        $this->assertSame('PUBLISHED', DB::table('question_bank_configurations')->where('id', $v2)->value('status'));
        $v1Prompts = DB::table('question_bank_configuration_items as i')
            ->join('question_versions as v', 'v.id', '=', 'i.question_version_id')
            ->where('i.configuration_id', $this->v1['configuration_id'])->orderBy('i.display_order')->pluck('v.prompt')->all();
        $this->assertSame('Question 1', $v1Prompts[0]);

        // Asesmen baru memakai versi 2 (soal yang sudah direvisi) dan nama indikator yang baru.
        $newId = $this->startAssessment();
        $this->assertSame([$v2], $this->configurationIds($newId));
        $newPrompts = DB::table('assessment_question_snapshots')->where('assessment_id', $newId)->orderBy('display_order_snapshot')->pluck('prompt_snapshot')->all();
        $this->assertSame('Question 1 revisi versi 2', $newPrompts[0]);
        $this->assertSame('Nama Indikator Baru', DB::table('assessment_question_snapshots')->where('assessment_id', $newId)->orderBy('display_order_snapshot')->value('indicator_name_snapshot'));
        $this->assertSame('0.00', $this->percentage($newId));
    }

    public function test_unpublished_draft_changes_do_not_reach_published_form_or_new_assessments(): void
    {
        $service = app(QuestionBankConfigurationService::class);
        $draftId = (int) $service->create($this->sda, (int) $this->type->id, $this->v1['configuration_id'])->id;
        $draft = $service->show($this->sda, $draftId);
        $this->assertSame(count($this->v1['item_ids']), $draft->items->count());

        // Draf diubah: satu soal dikeluarkan dan satu soal baru ditambahkan.
        $service->removeItem($this->sda, $draftId, (int) $draft->items->first()->id);
        $this->createQuestionBankItem($this->sda, $draftId, null, 50, 'Hanya ada di draf', 'TEXT', null, null, false);

        $published = $this->actingAs($this->sda, 'sanctum')
            ->getJson('/api/question-bank/configurations/published?assessment_type_id='.$this->type->id)
            ->assertOk()->json('data');
        $this->assertSame($this->v1['configuration_id'], (int) $published['id']);
        $this->assertCount(count($this->v1['item_ids']), $published['items']);

        // Asesmen yang dibuat sebelum draf diterbitkan memakai versi 1 yang utuh.
        $id = $this->startAssessment();
        $this->assertSame([$this->v1['configuration_id']], $this->configurationIds($id));
        $prompts = DB::table('assessment_question_snapshots')->where('assessment_id', $id)->pluck('prompt_snapshot')->all();
        $this->assertContains('Question 1', $prompts);
        $this->assertNotContains('Hanya ada di draf', $prompts);
        $this->assertSame('PUBLISHED', DB::table('question_bank_configurations')->where('id', $this->v1['configuration_id'])->value('status'));
    }

    public function test_new_revision_of_a_question_does_not_change_published_item_or_running_assessment(): void
    {
        $id = $this->startAssessment();
        $before = $this->snapshotsOf($id);

        app(QuestionBankQuestionService::class)->createVersion(
            $this->sda, $this->v1['question_ids'][0], 'Revisi bebas di bank soal', 'SCORE', '1.00', '10.00',
        );

        $itemPrompt = DB::table('question_bank_configuration_items as i')
            ->join('question_versions as v', 'v.id', '=', 'i.question_version_id')
            ->where('i.id', $this->v1['item_ids'][0])->value('v.prompt');
        $this->assertSame('Question 1', $itemPrompt);
        $this->assertEquals($before, $this->snapshotsOf($id));

        // Asesmen baru dari versi 1 yang sama tetap membawa soal versi yang terpasang di formulir.
        $newId = $this->startAssessment();
        $this->assertNotContains('Revisi bebas di bank soal', DB::table('assessment_question_snapshots')->where('assessment_id', $newId)->pluck('prompt_snapshot')->all());
    }

    public function test_indicator_weight_scale_and_activity_cannot_drift_from_the_published_form(): void
    {
        $indicators = app(QuestionBankIndicatorService::class);
        $first = Indicator::query()->findOrFail($this->v1['indicator_ids'][0]);
        $second = Indicator::query()->findOrFail($this->v1['indicator_ids'][1]);

        // Bobot yang membuat total tidak 100%, skala yang tidak sama dengan soal, penonaktifan, dan indikator
        // baru ditolak selama formulir terbit; formulir yang sedang dipakai tidak dapat diam-diam berubah.
        $this->assertConflict(fn () => $indicators->update($this->sda, $first, ['weight' => '50.00']));
        $this->assertConflict(fn () => $indicators->update($this->sda, $second, ['scale_max' => '5.00']));
        $this->assertConflict(fn () => $indicators->deactivate($this->sda, $second));
        $this->assertConflict(fn () => $indicators->create($this->sda, [
            'indicator_code' => 'IND-BARU', 'assessment_type' => $this->type->code, 'name' => 'Baru', 'weight' => '10.00',
        ]));

        $this->assertSame('60.00', number_format((float) DB::table('indicators')->where('id', $first->id)->value('weight'), 2, '.', ''));
        $this->assertSame(1, (int) DB::table('indicators')->where('id', $second->id)->value('is_active'));
    }

    private function startAssessment(): int
    {
        $employee = $this->createEmployee();

        return (int) $this->actingAs($this->sda, 'sanctum')->postJson('/api/assessments', [
            'employee_id' => $employee->id,
            'assessment_type_id' => $this->type->id,
        ])->assertCreated()->json('data.id');
    }

    /**
     * @param  array<int, array{0: int, 1: int|float|null}>  $answers
     */
    private function answer(int $assessmentId, array $answers): void
    {
        $this->actingAs($this->sda, 'sanctum')->patchJson('/api/assessments/'.$assessmentId.'/question-answers', [
            'answers' => array_map(fn (array $row): array => ['snapshot_id' => $row[0], 'score' => $row[1]], $answers),
        ])->assertOk();
    }

    private function percentage(int $assessmentId): string
    {
        return number_format((float) DB::table('assessments')->where('id', $assessmentId)->value('score_percentage'), 2, '.', '');
    }

    private function snapshotIdForItem(int $assessmentId, int $itemId): int
    {
        return (int) DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessmentId)->where('configuration_item_id', $itemId)->value('id');
    }

    /**
     * @return array<int, object>
     */
    private function snapshotsOf(int $assessmentId): array
    {
        return DB::table('assessment_question_snapshots')->where('assessment_id', $assessmentId)->orderBy('id')->get()->all();
    }

    /**
     * @return array<int, int>
     */
    private function configurationIds(int $assessmentId): array
    {
        return array_map('intval', DB::table('assessment_question_snapshots')->where('assessment_id', $assessmentId)->pluck('configuration_id')->unique()->values()->all());
    }

    private function renameIndicator(int $indicatorId, string $name): Indicator
    {
        return app(QuestionBankIndicatorService::class)->update(
            $this->sda,
            Indicator::query()->findOrFail($indicatorId),
            ['name' => $name],
        );
    }

    private function publishVersion2WithRevisedFirstQuestion(): int
    {
        $service = app(QuestionBankConfigurationService::class);
        $draftId = (int) $service->create($this->sda, (int) $this->type->id, $this->v1['configuration_id'])->id;
        $draft = $service->show($this->sda, $draftId);
        $firstItem = $draft->items->sortBy('display_order')->first();
        $newVersion = app(QuestionBankQuestionService::class)->createVersion(
            $this->sda, (int) $firstItem->question_id, 'Question 1 revisi versi 2', 'SCORE', '1.00', '10.00',
        );
        $service->updateItem($this->sda, $draftId, (int) $firstItem->id, [
            'question_version_id' => (int) $newVersion->id,
            'indicator_id' => (int) $firstItem->indicator_id,
        ]);
        $service->publish($this->sda, $draftId);

        return $draftId;
    }

    private function assertConflict(callable $callback): void
    {
        try {
            $callback();
            $this->fail('Perubahan seharusnya ditolak karena formulir sudah terbit.');
        } catch (ConflictHttpException $exception) {
            $this->assertNotSame('', $exception->getMessage());
        }
    }
}
