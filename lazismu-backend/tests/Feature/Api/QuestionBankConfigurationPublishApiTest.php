<?php

namespace Tests\Feature\Api;

use App\Models\AssessmentType;
use App\Models\User;
use App\Services\QuestionBank\QuestionBankConfigurationService;
use App\Services\QuestionBank\QuestionBankQuestionService;
use Illuminate\Support\Facades\DB;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class QuestionBankConfigurationPublishApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_publish_supersedes_previous_configuration_and_audits_both_transitions(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $indicatorIds = $this->createIndicators($type, ['25', '25', '25', '25']);
        $previousId = $this->createConfiguration($type, $actor);
        $this->addRequiredScoreItems($actor, $previousId, $indicatorIds);
        app(QuestionBankConfigurationService::class)->publish($actor, $previousId);
        $draftId = $this->createConfiguration($type, $actor);
        $this->addRequiredScoreItems($actor, $draftId, $indicatorIds);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/configurations/'.$draftId.'/publish')
            ->assertOk()
            ->assertJsonPath('data.status', 'PUBLISHED');

        $this->assertDatabaseHas('question_bank_configurations', [
            'id' => $previousId,
            'status' => 'SUPERSEDED',
        ]);
        $this->assertDatabaseHas('question_bank_configurations', [
            'id' => $draftId,
            'status' => 'PUBLISHED',
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'CONFIGURATION_SUPERSEDE',
            'record_id' => $previousId,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'CONFIGURATION_PUBLISH',
            'record_id' => $draftId,
        ]);
    }

    public function test_activating_an_old_form_applies_to_new_assessments_only_and_keeps_old_snapshots(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $indicatorIds = $this->createIndicators($type, ['25', '25', '25', '25']);
        $oldId = $this->createConfiguration($type, $actor);
        $this->addRequiredScoreItems($actor, $oldId, $indicatorIds);
        app(QuestionBankConfigurationService::class)->publish($actor, $oldId);

        $oldAssessment = (int) $this->actingAs($actor, 'sanctum')
            ->postJson('/api/assessments', ['employee_id' => $this->createEmployee()->id, 'assessment_type_id' => $type->id])
            ->assertCreated()->json('data.id');

        $newId = $this->createConfiguration($type, $actor);
        $this->addRequiredScoreItems($actor, $newId, $indicatorIds);
        app(QuestionBankConfigurationService::class)->publish($actor, $newId);
        $snapshotsBefore = DB::table('assessment_question_snapshots')->where('assessment_id', $oldAssessment)
            ->orderBy('id')->pluck('question_version_id')->all();
        $this->assertNotEmpty($snapshotsBefore);

        // Draf tidak bisa "diaktifkan" (harus diterbitkan), formulir aktif tidak bisa diaktifkan lagi.
        $this->actingAs($actor, 'sanctum')->postJson('/api/question-bank/configurations/'.$newId.'/activate')->assertConflict();

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/configurations/'.$oldId.'/activate')
            ->assertOk()
            ->assertJsonPath('data.status', 'PUBLISHED');

        $this->assertDatabaseHas('question_bank_configurations', ['id' => $oldId, 'status' => 'PUBLISHED']);
        $this->assertDatabaseHas('question_bank_configurations', ['id' => $newId, 'status' => 'SUPERSEDED']);
        $this->assertSame(1, DB::table('question_bank_configurations')->where('assessment_type_id', $type->id)->where('status', 'PUBLISHED')->count());
        $this->assertSame($snapshotsBefore, DB::table('assessment_question_snapshots')->where('assessment_id', $oldAssessment)
            ->orderBy('id')->pluck('question_version_id')->all());
        $this->assertDatabaseHas('audit_logs', ['action' => 'CONFIGURATION_ACTIVATE', 'record_id' => $oldId]);

        $newAssessment = (int) $this->actingAs($actor, 'sanctum')
            ->postJson('/api/assessments', ['employee_id' => $this->createEmployee()->id, 'assessment_type_id' => $type->id])
            ->assertCreated()->json('data.id');
        $this->assertSame($oldId, (int) DB::table('assessment_question_snapshots as s')
            ->join('question_bank_configuration_items as i', 'i.id', '=', 's.configuration_item_id')
            ->where('s.assessment_id', $newAssessment)->value('i.configuration_id'));
    }

    public function test_published_configuration_can_be_retrieved_by_assessment_type(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $indicatorIds = $this->createIndicators($type, ['25', '25', '25', '25']);
        $configurationId = $this->createConfiguration($type, $actor);
        $this->addRequiredScoreItems($actor, $configurationId, $indicatorIds);
        app(QuestionBankConfigurationService::class)->publish($actor, $configurationId);

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/configurations/published?assessment_type_id='.$type->id)
            ->assertOk()
            ->assertJsonPath('data.id', $configurationId)
            ->assertJsonPath('data.status', 'PUBLISHED')
            ->assertJsonCount(4, 'data.items');
    }

    public function test_published_configuration_returns_not_found_when_none_exists(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/configurations/published?assessment_type_id='.$type->id)
            ->assertNotFound();
    }

    public function test_published_configuration_requires_a_valid_assessment_type_id(): void
    {
        $this->actingAs($this->createActor(), 'sanctum')
            ->getJson('/api/question-bank/configurations/published')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment_type_id');
    }

    public function test_published_configuration_denies_non_sda_users(): void
    {
        $type = $this->createType();

        $this->actingAs($this->createActor('manager'), 'sanctum')
            ->getJson('/api/question-bank/configurations/published?assessment_type_id='.$type->id)
            ->assertForbidden();
    }

    public function test_non_sda_roles_cannot_manage_configurations_or_items(): void
    {
        $sda = $this->createActor();
        $type = $this->createType();
        $indicatorIds = $this->createIndicators($type, ['25', '25', '25', '25']);
        $configurationId = $this->createConfiguration($type, $sda);
        $this->addRequiredScoreItems($sda, $configurationId, $indicatorIds);
        $item = DB::table('question_bank_configuration_items')
            ->where('configuration_id', $configurationId)
            ->orderBy('id')
            ->first();
        $question = app(QuestionBankQuestionService::class)->createQuestion(
            $sda,
            'Role boundary question',
            'SCORE',
            '1.00',
            '10.00',
        );
        $configurationCount = DB::table('question_bank_configurations')->count();
        $itemCount = DB::table('question_bank_configuration_items')->count();
        $auditCount = DB::table('audit_logs')->count();

        foreach (['kadiv', 'manager'] as $role) {
            $actor = $this->createActor($role);

            $this->actingAs($actor, 'sanctum')
                ->getJson('/api/question-bank/configurations/published?assessment_type_id='.$type->id)
                ->assertForbidden();
            $this->getJson('/api/question-bank/configurations?assessment_type_id='.$type->id)
                ->assertForbidden();
            $this->postJson('/api/question-bank/configurations', [
                'assessment_type_id' => $type->id,
            ])->assertForbidden();
            $this->putJson('/api/question-bank/configurations/'.$configurationId.'/items/order', [
                'item_ids' => DB::table('question_bank_configuration_items')
                    ->where('configuration_id', $configurationId)
                    ->orderBy('id')
                    ->pluck('id')
                    ->all(),
            ])->assertForbidden();
            $this->postJson('/api/question-bank/configurations/'.$configurationId.'/publish')
                ->assertForbidden();
            $this->getJson('/api/question-bank/configurations/'.$configurationId)
                ->assertForbidden();
            $this->postJson('/api/question-bank/configurations/'.$configurationId.'/items', [
                'question_version_id' => $question->latestVersion->id,
                'indicator_id' => $indicatorIds[0],
                'is_required' => true,
                'display_order' => 5,
            ])->assertForbidden();
            $this->patchJson(
                '/api/question-bank/configurations/'.$configurationId.'/items/'.$item->id,
                ['is_required' => false],
            )->assertForbidden();
            $this->deleteJson('/api/question-bank/configurations/'.$configurationId.'/items/'.$item->id)
                ->assertForbidden();
        }

        $this->assertSame($configurationCount, DB::table('question_bank_configurations')->count());
        $this->assertSame($itemCount, DB::table('question_bank_configuration_items')->count());
        $this->assertSame($auditCount, DB::table('audit_logs')->count());
        $this->assertDatabaseHas('question_bank_configurations', [
            'id' => $configurationId,
            'status' => 'DRAFT',
        ]);
    }

    public function test_configuration_item_ids_cannot_be_used_through_another_parent(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $indicatorIds = $this->createIndicators($type, ['25', '25', '25', '25']);
        $firstConfigurationId = $this->createConfiguration($type, $actor);
        $secondConfigurationId = $this->createConfiguration($type, $actor);
        $this->addRequiredScoreItems($actor, $firstConfigurationId, $indicatorIds);
        $this->addRequiredScoreItems($actor, $secondConfigurationId, $indicatorIds);
        $foreignItem = DB::table('question_bank_configuration_items')
            ->where('configuration_id', $firstConfigurationId)
            ->orderBy('id')
            ->first();
        $auditCount = DB::table('audit_logs')->count();

        $this->actingAs($actor, 'sanctum')
            ->patchJson(
                '/api/question-bank/configurations/'.$secondConfigurationId.'/items/'.$foreignItem->id,
                ['is_required' => false],
            )
            ->assertNotFound();

        $this->deleteJson(
            '/api/question-bank/configurations/'.$secondConfigurationId.'/items/'.$foreignItem->id,
        )->assertNotFound();

        $this->assertDatabaseHas('question_bank_configuration_items', [
            'id' => $foreignItem->id,
            'configuration_id' => $firstConfigurationId,
            'is_required' => true,
        ]);
        $this->assertSame(8, DB::table('question_bank_configuration_items')->count());
        $this->assertSame($auditCount, DB::table('audit_logs')->count());
    }

    public function test_configuration_creation_uses_server_controlled_metadata(): void
    {
        $actor = $this->createActor();
        $otherActor = $this->createActor('manager');
        $type = $this->createType();

        $response = $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/configurations', [
                'assessment_type_id' => $type->id,
                'created_by' => $otherActor->id,
                'role_id' => $otherActor->role_id,
            ])
            ->assertCreated();

        $this->assertDatabaseHas('question_bank_configurations', [
            'id' => $response->json('data.id'),
            'assessment_type_id' => $type->id,
            'created_by' => $actor->id,
            'version_number' => 1,
            'status' => 'DRAFT',
            'published_at' => null,
        ]);
    }

    public function test_configuration_item_requests_reject_client_controlled_relationship_fields(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $indicatorIds = $this->createIndicators($type, ['25', '25', '25', '25']);
        $configurationId = $this->createConfiguration($type, $actor);
        $this->addRequiredScoreItems($actor, $configurationId, $indicatorIds);
        $item = DB::table('question_bank_configuration_items')
            ->where('configuration_id', $configurationId)
            ->orderBy('id')
            ->first();
        $question = app(QuestionBankQuestionService::class)->createQuestion(
            $actor,
            'Mass assignment question',
            'SCORE',
            '1.00',
            '10.00',
        );
        $itemCount = DB::table('question_bank_configuration_items')->count();
        $auditCount = DB::table('audit_logs')->count();

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/configurations/'.$configurationId.'/items', [
                'configuration_id' => $configurationId + 1,
                'question_id' => $question->id,
                'question_version_id' => $question->latestVersion->id,
                'indicator_id' => $indicatorIds[0],
                'is_required' => true,
                'display_order' => 5,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['configuration_id', 'question_id']);

        $this->patchJson(
            '/api/question-bank/configurations/'.$configurationId.'/items/'.$item->id,
            [
                'configuration_id' => $configurationId + 1,
                'question_id' => $question->id,
                'display_order' => 99,
                'is_required' => false,
            ],
        )
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['configuration_id', 'question_id', 'display_order']);

        $this->assertSame($itemCount, DB::table('question_bank_configuration_items')->count());
        $this->assertSame($auditCount, DB::table('audit_logs')->count());
        $this->assertDatabaseHas('question_bank_configuration_items', [
            'id' => $item->id,
            'configuration_id' => $configurationId,
            'is_required' => true,
            'display_order' => 1,
        ]);
    }

    public function test_publish_rejects_a_configuration_without_a_required_score_for_each_indicator(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $indicatorIds = $this->createIndicators($type, ['25', '25', '25', '25']);
        $draftId = $this->createConfiguration($type, $actor);
        $this->addRequiredScoreItems($actor, $draftId, $indicatorIds, false);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/configurations/'.$draftId.'/publish')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items');

        $this->assertDatabaseHas('question_bank_configurations', [
            'id' => $draftId,
            'status' => 'DRAFT',
            'published_at' => null,
        ]);
        $this->assertDatabaseMissing('audit_logs', [
            'action' => 'CONFIGURATION_PUBLISH',
            'record_id' => $draftId,
        ]);
    }

    public function test_published_configuration_rejects_all_item_mutations_without_state_or_audit_changes(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $indicatorIds = $this->createIndicators($type, ['25', '25', '25', '25']);
        $configurationId = $this->createConfiguration($type, $actor);
        $this->addRequiredScoreItems($actor, $configurationId, $indicatorIds);
        app(QuestionBankConfigurationService::class)->publish($actor, $configurationId);

        $itemBefore = DB::table('question_bank_configuration_items')
            ->where('configuration_id', $configurationId)
            ->orderBy('id')
            ->get()
            ->map(static fn ($item): array => (array) $item)
            ->all();
        $firstItem = $itemBefore[0];
        $newQuestion = app(QuestionBankQuestionService::class)->createQuestion(
            $actor,
            'Published configuration cannot add this item',
            'SCORE',
            '1.00',
            '10.00',
        );
        $auditCount = DB::table('audit_logs')->count();

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/configurations/'.$configurationId.'/items', [
                'question_version_id' => $newQuestion->latestVersion->id,
                'indicator_id' => $indicatorIds[0],
                'is_required' => true,
                'display_order' => count($itemBefore) + 1,
            ])
            ->assertConflict();

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/question-bank/configurations/'.$configurationId.'/items/'.$firstItem['id'], [
                'is_required' => false,
            ])
            ->assertConflict();

        $this->actingAs($actor, 'sanctum')
            ->putJson('/api/question-bank/configurations/'.$configurationId.'/items/order', [
                'item_ids' => array_reverse(array_column($itemBefore, 'id')),
            ])
            ->assertConflict();

        $this->actingAs($actor, 'sanctum')
            ->deleteJson('/api/question-bank/configurations/'.$configurationId.'/items/'.$firstItem['id'])
            ->assertConflict();

        $this->assertDatabaseHas('question_bank_configurations', [
            'id' => $configurationId,
            'status' => 'PUBLISHED',
        ]);
        $this->assertSame(
            $itemBefore,
            DB::table('question_bank_configuration_items')
                ->where('configuration_id', $configurationId)
                ->orderBy('id')
                ->get()
                ->map(static fn ($item): array => (array) $item)
                ->all(),
        );
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }

    public function test_failed_publish_preserves_previous_published_configuration_without_transition_audits(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $indicatorIds = $this->createIndicators($type, ['25', '25', '25', '25']);
        $previousId = $this->createConfiguration($type, $actor);
        $this->addRequiredScoreItems($actor, $previousId, $indicatorIds);
        app(QuestionBankConfigurationService::class)->publish($actor, $previousId);
        $draftId = $this->createConfiguration($type, $actor);
        $this->addRequiredScoreItems($actor, $draftId, array_slice($indicatorIds, 0, 3));

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/configurations/'.$draftId.'/publish')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items');

        $this->assertDatabaseHas('question_bank_configurations', [
            'id' => $previousId,
            'status' => 'PUBLISHED',
        ]);
        $this->assertDatabaseHas('question_bank_configurations', [
            'id' => $draftId,
            'status' => 'DRAFT',
            'published_at' => null,
        ]);
        $this->assertDatabaseMissing('audit_logs', [
            'action' => 'CONFIGURATION_SUPERSEDE',
            'record_id' => $previousId,
        ]);
        $this->assertDatabaseMissing('audit_logs', [
            'action' => 'CONFIGURATION_PUBLISH',
            'record_id' => $draftId,
        ]);
    }

    public function test_publish_rejects_invalid_total_weight(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $indicatorIds = $this->createIndicators($type, ['40', '30', '20', '20']);
        $draftId = $this->createConfiguration($type, $actor);
        $this->addRequiredScoreItems($actor, $draftId, $indicatorIds);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/configurations/'.$draftId.'/publish')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items');

        $this->assertDatabaseHas('question_bank_configurations', [
            'id' => $draftId,
            'status' => 'DRAFT',
            'published_at' => null,
        ]);
    }

    public function test_publish_rejects_negative_minimum_and_nonpositive_maximum_scales(): void
    {
        $invalidScales = [
            ['table' => 'question_versions', 'scale_min' => '-1.00', 'scale_max' => '10.00'],
            ['table' => 'question_versions', 'scale_min' => '0.00', 'scale_max' => '0.00'],
            ['table' => 'question_versions', 'scale_min' => '0.00', 'scale_max' => '-1.00'],
            ['table' => 'indicators', 'scale_min' => '-1.00', 'scale_max' => '10.00'],
            ['table' => 'indicators', 'scale_min' => '0.00', 'scale_max' => '0.00'],
            ['table' => 'indicators', 'scale_min' => '0.00', 'scale_max' => '-1.00'],
        ];

        foreach ($invalidScales as $invalidScale) {
            $actor = $this->createActor();
            $type = $this->createType();
            $indicatorIds = $this->createIndicators($type, ['25', '25', '25', '25']);
            $draftId = $this->createConfiguration($type, $actor);
            $this->addRequiredScoreItems($actor, $draftId, $indicatorIds);
            $item = DB::table('question_bank_configuration_items')
                ->where('configuration_id', $draftId)
                ->orderBy('id')
                ->first();
            $rowId = $invalidScale['table'] === 'question_versions'
                ? $item->question_version_id
                : $item->indicator_id;

            DB::table($invalidScale['table'])
                ->where('id', $rowId)
                ->update([
                    'scale_min' => $invalidScale['scale_min'],
                    'scale_max' => $invalidScale['scale_max'],
                ]);

            $this->actingAs($actor, 'sanctum')
                ->postJson('/api/question-bank/configurations/'.$draftId.'/publish')
                ->assertUnprocessable()
                ->assertJsonValidationErrors('items');

            $this->assertDatabaseHas('question_bank_configurations', [
                'id' => $draftId,
                'status' => 'DRAFT',
                'published_at' => null,
            ]);
        }
    }

    /**
     * @param  array<int, string>  $weights
     * @return array<int, int>
     */
    private function createIndicators(AssessmentType $type, array $weights): array
    {
        return array_map(
            fn (string $weight): int => $this->addIndicator($type, $weight),
            $weights,
        );
    }

    private function createConfiguration(AssessmentType $type, User $actor): int
    {
        return (int) app(QuestionBankConfigurationService::class)
            ->create($actor, (int) $type->id)
            ->id;
    }

    /**
     * @param  array<int, int>  $indicatorIds
     */
    private function addRequiredScoreItems(
        User $actor,
        int $configurationId,
        array $indicatorIds,
        bool $required = true,
    ): void {
        foreach ($indicatorIds as $index => $indicatorId) {
            $question = app(QuestionBankQuestionService::class)->createQuestion(
                $actor,
                'Question '.($index + 1),
                'SCORE',
                '1.00',
                '10.00',
            );
            app(QuestionBankConfigurationService::class)->addItem($actor, $configurationId, [
                'question_version_id' => (int) $question->latestVersion->id,
                'indicator_id' => $indicatorId,
                'is_required' => $required,
                'display_order' => $index + 1,
            ]);
        }
    }
}
