<?php

namespace Tests\Feature\Api;

use App\Models\User;
use App\Services\QuestionBank\QuestionBankConfigurationService;
use App\Services\QuestionBank\QuestionBankQuestionService;
use Illuminate\Support\Facades\DB;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class QuestionBankConfigurationItemApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_sda_can_add_a_bank_question_to_a_draft_configuration(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $indicatorId = $this->addIndicator($type, '100.00');
        $draftId = $this->draftFor($sda, $type->id);
        $question = $this->bankQuestion($sda, 'Bagaimana kedisiplinan kerja?');

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/question-bank/configurations/'.$draftId.'/items', [
                'question_version_id' => $question['version_id'],
                'indicator_id' => $indicatorId,
                'is_required' => true,
                'display_order' => 1,
            ])
            ->assertCreated()
            ->assertJsonPath('data.question_id', $question['question_id'])
            ->assertJsonPath('data.question_version_id', $question['version_id'])
            ->assertJsonPath('data.question_version.prompt', 'Bagaimana kedisiplinan kerja?');

        $this->assertDatabaseHas('question_bank_configuration_items', [
            'configuration_id' => $draftId,
            'question_id' => $question['question_id'],
            'question_version_id' => $question['version_id'],
        ]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'CONFIGURATION_ITEM_CREATE']);
    }

    public function test_the_same_question_cannot_be_added_twice_even_with_another_version(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $draftId = $this->draftFor($sda, $type->id);
        $question = $this->bankQuestion($sda, 'Pertanyaan yang sama', 'TEXT');
        $this->addItem($sda, $draftId, $question['version_id'], 1);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/question-bank/configurations/'.$draftId.'/items', [
                'question_version_id' => $question['version_id'],
                'indicator_id' => null,
                'is_required' => true,
                'display_order' => 2,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('question_version_id');

        $secondVersion = app(QuestionBankQuestionService::class)->createVersion(
            $sda,
            $question['question_id'],
            'Pertanyaan yang sama (revisi)',
            'TEXT',
            null,
            null,
        );

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/question-bank/configurations/'.$draftId.'/items', [
                'question_version_id' => (int) $secondVersion->id,
                'indicator_id' => null,
                'is_required' => true,
                'display_order' => 2,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('question_version_id');

        $this->assertSame(1, DB::table('question_bank_configuration_items')
            ->where('configuration_id', $draftId)
            ->where('question_id', $question['question_id'])
            ->count());
    }

    public function test_removing_an_item_keeps_the_original_question_and_versions_in_the_bank(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $draftId = $this->draftFor($sda, $type->id);
        $question = $this->bankQuestion($sda, 'Soal yang dikeluarkan', 'TEXT');
        $itemId = $this->addItem($sda, $draftId, $question['version_id'], 1);

        $this->actingAs($sda, 'sanctum')
            ->deleteJson('/api/question-bank/configurations/'.$draftId.'/items/'.$itemId)
            ->assertOk();

        $this->assertDatabaseMissing('question_bank_configuration_items', ['id' => $itemId]);
        $this->assertDatabaseHas('questions', [
            'id' => $question['question_id'],
            'archived_at' => null,
        ]);
        $this->assertDatabaseHas('question_versions', [
            'id' => $question['version_id'],
            'question_id' => $question['question_id'],
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'CONFIGURATION_ITEM_DELETE',
            'record_id' => $itemId,
        ]);

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/question-bank/questions/'.$question['question_id'])
            ->assertOk()
            ->assertJsonPath('data.id', $question['question_id']);

        $this->actingAs($sda, 'sanctum')
            ->postJson('/api/question-bank/configurations/'.$draftId.'/items', [
                'question_version_id' => $question['version_id'],
                'indicator_id' => null,
                'is_required' => false,
                'display_order' => 1,
            ])
            ->assertCreated();
    }

    public function test_removing_from_a_new_draft_does_not_change_published_items_or_assessment_snapshots(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $published = $this->createPublishedQuestionBankConfiguration($type, $sda);
        $assessment = $this->createAssessmentThroughService($sda, $type);
        $snapshotsBefore = DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment)
            ->orderBy('id')
            ->get(['configuration_item_id', 'question_version_id', 'prompt_snapshot'])
            ->map(fn ($row): array => (array) $row)
            ->all();
        $publishedItemsBefore = DB::table('question_bank_configuration_items')
            ->where('configuration_id', $published['configuration_id'])
            ->count();
        $this->assertNotEmpty($snapshotsBefore);

        $draftId = (int) $this->actingAs($sda, 'sanctum')
            ->postJson('/api/question-bank/configurations', [
                'assessment_type_id' => $type->id,
                'copy_from_configuration_id' => $published['configuration_id'],
            ])
            ->assertCreated()
            ->json('data.id');
        $draftItemId = (int) DB::table('question_bank_configuration_items')
            ->where('configuration_id', $draftId)
            ->orderBy('id')
            ->value('id');

        $this->actingAs($sda, 'sanctum')
            ->deleteJson('/api/question-bank/configurations/'.$draftId.'/items/'.$draftItemId)
            ->assertOk();

        $this->assertSame(
            $publishedItemsBefore,
            DB::table('question_bank_configuration_items')
                ->where('configuration_id', $published['configuration_id'])
                ->count(),
        );
        $this->assertSame(
            $snapshotsBefore,
            DB::table('assessment_question_snapshots')
                ->where('assessment_id', $assessment)
                ->orderBy('id')
                ->get(['configuration_item_id', 'question_version_id', 'prompt_snapshot'])
                ->map(fn ($row): array => (array) $row)
                ->all(),
        );
        $this->assertDatabaseHas('question_bank_configurations', [
            'id' => $published['configuration_id'],
            'status' => 'PUBLISHED',
        ]);
    }

    public function test_only_active_sda_can_add_or_remove_configuration_items(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $draftId = $this->draftFor($sda, $type->id);
        $question = $this->bankQuestion($sda, 'Soal hak akses', 'TEXT');
        $itemId = $this->addItem($sda, $draftId, $question['version_id'], 1);
        $other = $this->bankQuestion($sda, 'Soal lain', 'TEXT');

        foreach ([$this->createActor('kadiv'), $this->createActor('manager'), $this->createActor('sda', false)] as $actor) {
            $this->actingAs($actor, 'sanctum')
                ->postJson('/api/question-bank/configurations/'.$draftId.'/items', [
                    'question_version_id' => $other['version_id'],
                    'indicator_id' => null,
                    'is_required' => true,
                    'display_order' => 2,
                ])
                ->assertForbidden();

            $this->actingAs($actor, 'sanctum')
                ->deleteJson('/api/question-bank/configurations/'.$draftId.'/items/'.$itemId)
                ->assertForbidden();
        }

        $this->assertDatabaseHas('question_bank_configuration_items', ['id' => $itemId]);
        $this->assertSame(1, DB::table('question_bank_configuration_items')
            ->where('configuration_id', $draftId)
            ->count());
    }

    public function test_unused_question_can_be_deleted_permanently(): void
    {
        $sda = $this->createActor();
        $question = $this->bankQuestion($sda, 'Pertanyaan yang belum dipakai');

        $this->actingAs($sda, 'sanctum')
            ->getJson('/api/question-bank/questions')
            ->assertOk()
            ->assertJsonPath('data.0.is_deletable', true);

        $this->actingAs($sda, 'sanctum')
            ->deleteJson('/api/question-bank/questions/'.$question['question_id'])
            ->assertOk()
            ->assertJsonPath('message', 'Pertanyaan berhasil dihapus permanen.');

        $this->assertDatabaseMissing('questions', ['id' => $question['question_id']]);
        $this->assertDatabaseMissing('question_versions', ['question_id' => $question['question_id']]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'QUESTION_DELETE', 'record_id' => $question['question_id']]);
    }

    public function test_question_in_a_form_or_assessment_snapshot_is_protected_from_delete(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $published = $this->createPublishedQuestionBankConfiguration($type, $sda);
        $assessmentId = $this->createAssessmentThroughService($sda, $type);
        $snapshotBefore = DB::table('assessment_question_snapshots')->where('assessment_id', $assessmentId)->count();
        $this->assertGreaterThan(0, $snapshotBefore);
        $questionId = (int) DB::table('question_bank_configuration_items')
            ->where('configuration_id', $published['configuration_id'])
            ->value('question_id');

        $this->actingAs($sda, 'sanctum')
            ->deleteJson('/api/question-bank/questions/'.$questionId)
            ->assertConflict()
            ->assertJsonPath('message', fn ($message): bool => str_contains($message, 'sudah digunakan pada asesmen'));

        $this->assertDatabaseHas('questions', ['id' => $questionId]);
        $this->assertSame($snapshotBefore, DB::table('assessment_question_snapshots')->where('assessment_id', $assessmentId)->count());
    }

    public function test_question_in_a_draft_form_is_protected_until_it_is_removed_from_it(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $draftId = $this->draftFor($sda, $type->id);
        $question = $this->bankQuestion($sda, 'Pertanyaan di draf formulir', 'TEXT');
        $itemId = $this->addItem($sda, $draftId, $question['version_id'], 1);

        $this->actingAs($sda, 'sanctum')
            ->deleteJson('/api/question-bank/questions/'.$question['question_id'])
            ->assertConflict();
        $this->assertDatabaseHas('questions', ['id' => $question['question_id']]);

        $this->actingAs($sda, 'sanctum')
            ->deleteJson('/api/question-bank/configurations/'.$draftId.'/items/'.$itemId)
            ->assertOk();
        $this->actingAs($sda, 'sanctum')
            ->deleteJson('/api/question-bank/questions/'.$question['question_id'])
            ->assertOk();
        $this->assertDatabaseMissing('questions', ['id' => $question['question_id']]);
    }

    private function draftFor(User $actor, int $typeId): int
    {
        return (int) app(QuestionBankConfigurationService::class)->create($actor, $typeId)->id;
    }

    /**
     * @return array{question_id: int, version_id: int}
     */
    private function bankQuestion(User $actor, string $prompt, string $type = 'SCORE'): array
    {
        $question = app(QuestionBankQuestionService::class)->createQuestion(
            $actor,
            $prompt,
            $type,
            $type === 'SCORE' ? '1.00' : null,
            $type === 'SCORE' ? '10.00' : null,
        );

        return [
            'question_id' => (int) $question->id,
            'version_id' => (int) $question->latestVersion->id,
        ];
    }

    private function addItem(User $actor, int $configurationId, int $versionId, int $order): int
    {
        return (int) app(QuestionBankConfigurationService::class)->addItem($actor, $configurationId, [
            'question_version_id' => $versionId,
            'indicator_id' => null,
            'is_required' => true,
            'display_order' => $order,
        ])->id;
    }

    private function createAssessmentThroughService(User $actor, $type): int
    {
        return (int) $this->actingAs($actor, 'sanctum')
            ->postJson('/api/assessments', [
                'employee_id' => $this->createEmployee()->id,
                'assessment_type_id' => $type->id,
            ])
            ->assertCreated()
            ->json('data.id');
    }
}
