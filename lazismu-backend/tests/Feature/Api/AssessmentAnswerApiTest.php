<?php

namespace Tests\Feature\Api;

use App\Models\Assessment;
use App\Models\User;
use App\Services\Assessment\AssessmentAnswerService;
use App\Services\Assessment\AssessmentService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class AssessmentAnswerApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();
    }

    public function test_sda_saves_score_answer_against_snapshot_scale(): void
    {
        $context = $this->createQuestionBankAssessment();
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][0]);

        $this->actingAs($context['actor'], 'sanctum')
            ->patchJson($this->endpoint($context['assessment']), [
                'answers' => [['snapshot_id' => $snapshotId, 'score' => 8.5]],
            ])
            ->assertOk()
            ->assertJsonPath('data.questionnaire.questions.0.answer.score', '8.50');

        $this->assertDatabaseHas('assessment_answers', [
            'snapshot_id' => $snapshotId,
            'response_type' => 'SCORE',
            'score_value' => '8.50',
            'text_value' => null,
        ]);
        $answerId = (int) DB::table('assessment_answers')->where('snapshot_id', $snapshotId)->value('id');
        $this->assertAnswerAudit(
            'ANSWER_CREATE',
            $context['actor'],
            $context['assessment'],
            $answerId,
            $snapshotId,
            null,
            $this->answerAuditData($context['assessment'], $snapshotId, 'SCORE', '8.50', null),
        );
    }

    public function test_sda_saves_text_answer_against_text_snapshot(): void
    {
        $context = $this->createQuestionBankAssessment();
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][4]);

        $this->actingAs($context['actor'], 'sanctum')
            ->patchJson($this->endpoint($context['assessment']), [
                'answers' => [['snapshot_id' => $snapshotId, 'text' => 'Jawaban teks.']],
            ])
            ->assertOk()
            ->assertJsonPath('data.questionnaire.questions.4.answer.text', 'Jawaban teks.');

        $this->assertDatabaseHas('assessment_answers', [
            'snapshot_id' => $snapshotId,
            'response_type' => 'TEXT',
            'score_value' => null,
            'text_value' => 'Jawaban teks.',
        ]);
        $answerId = (int) DB::table('assessment_answers')->where('snapshot_id', $snapshotId)->value('id');
        $this->assertAnswerAudit(
            'ANSWER_CREATE',
            $context['actor'],
            $context['assessment'],
            $answerId,
            $snapshotId,
            null,
            $this->answerAuditData($context['assessment'], $snapshotId, 'TEXT', null, 'Jawaban teks.'),
        );
    }

    public function test_sda_updates_answer_in_revision_and_audits_old_and_new_values(): void
    {
        $context = $this->createQuestionBankAssessment();
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][0]);
        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'score' => 6],
        ])->assertOk();

        $this->requestAssessmentRevision($context['actor'], $context['assessment']);
        $answerCountBeforeCorrection = DB::table('assessment_answers')->count();

        $auditCountBeforeMissingReason = DB::table('audit_logs')->count();
        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'score' => 9],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('revision_reason');

        $this->assertDatabaseCount('audit_logs', $auditCountBeforeMissingReason);
        $this->assertDatabaseHas('assessment_answers', [
            'snapshot_id' => $snapshotId,
            'score_value' => '6.00',
        ]);

        $revisionReason = 'Koreksi berdasarkan catatan reviewer.';
        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'score' => 9],
        ], $revisionReason)
            ->assertOk()
            ->assertJsonPath('data.questionnaire.questions.0.answer.score', '9.00');

        $this->assertDatabaseCount('assessment_answers', $answerCountBeforeCorrection);
        $this->assertDatabaseHas('assessment_answers', [
            'snapshot_id' => $snapshotId,
            'score_value' => '9.00',
        ]);
        $answerId = (int) DB::table('assessment_answers')->where('snapshot_id', $snapshotId)->value('id');
        $this->assertAnswerAudit(
            'ANSWER_UPDATE',
            $context['actor'],
            $context['assessment'],
            $answerId,
            $snapshotId,
            $this->answerAuditData($context['assessment'], $snapshotId, 'SCORE', '6.00', null, $revisionReason),
            $this->answerAuditData($context['assessment'], $snapshotId, 'SCORE', '9.00', null, $revisionReason),
        );
    }

    public function test_sda_deletes_optional_answer_with_null_and_audits_deletion(): void
    {
        $context = $this->createQuestionBankAssessment(optionalDisplayOrders: [1]);
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][0]);
        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'score' => 7],
        ])->assertOk();
        $answerId = (int) DB::table('assessment_answers')->where('snapshot_id', $snapshotId)->value('id');

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'score' => null],
        ])
            ->assertOk()
            ->assertJsonPath('data.questionnaire.questions.0.answer', null);

        $this->assertDatabaseMissing('assessment_answers', ['id' => $answerId]);
        $this->assertAnswerAudit(
            'ANSWER_DELETE',
            $context['actor'],
            $context['assessment'],
            $answerId,
            $snapshotId,
            $this->answerAuditData($context['assessment'], $snapshotId, 'SCORE', '7.00', null),
            $this->answerAuditData($context['assessment'], $snapshotId, 'SCORE', null, null),
        );
    }

    public function test_sda_deletes_optional_text_answer_with_null_and_audits_deletion(): void
    {
        $context = $this->createQuestionBankAssessment(optionalDisplayOrders: [5]);
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][4]);
        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'text' => 'Teks yang dapat dihapus.'],
        ])->assertOk();
        $answerId = (int) DB::table('assessment_answers')->where('snapshot_id', $snapshotId)->value('id');

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'text' => null],
        ])
            ->assertOk()
            ->assertJsonPath('data.questionnaire.questions.4.answer', null);

        $this->assertDatabaseMissing('assessment_answers', ['id' => $answerId]);
        $this->assertAnswerAudit(
            'ANSWER_DELETE',
            $context['actor'],
            $context['assessment'],
            $answerId,
            $snapshotId,
            $this->answerAuditData(
                $context['assessment'],
                $snapshotId,
                'TEXT',
                null,
                'Teks yang dapat dihapus.',
            ),
            $this->answerAuditData($context['assessment'], $snapshotId, 'TEXT', null, null),
        );
    }

    public function test_null_for_optional_score_without_an_answer_is_a_no_op(): void
    {
        $context = $this->createQuestionBankAssessment(optionalDisplayOrders: [1]);
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][0]);
        $auditCount = DB::table('audit_logs')->count();

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'score' => null],
        ])
            ->assertOk()
            ->assertJsonPath('data.questionnaire.questions.0.answer', null);

        $this->assertDatabaseCount('assessment_answers', 0);
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }

    public function test_null_for_required_score_is_rejected_and_preserves_existing_answer(): void
    {
        $context = $this->createQuestionBankAssessment();
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][0]);
        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'score' => 7],
        ])->assertOk();
        $answerId = (int) DB::table('assessment_answers')->where('snapshot_id', $snapshotId)->value('id');
        $auditCount = DB::table('audit_logs')->count();

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'score' => null],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('answers.0.score');

        $this->assertDatabaseHas('assessment_answers', [
            'id' => $answerId,
            'snapshot_id' => $snapshotId,
            'score_value' => '7.00',
        ]);
        $this->assertDatabaseCount('audit_logs', $auditCount);
        $this->assertDatabaseMissing('audit_logs', [
            'action' => 'ANSWER_DELETE',
            'record_id' => $answerId,
        ]);
    }

    public function test_null_for_required_text_is_rejected_and_preserves_existing_answer(): void
    {
        $context = $this->createQuestionBankAssessment();
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][4]);
        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'text' => 'Jawaban wajib.'],
        ])->assertOk();
        $answerId = (int) DB::table('assessment_answers')->where('snapshot_id', $snapshotId)->value('id');
        $auditCount = DB::table('audit_logs')->count();

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'text' => null],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('answers.0.text');

        $this->assertDatabaseHas('assessment_answers', [
            'id' => $answerId,
            'snapshot_id' => $snapshotId,
            'text_value' => 'Jawaban wajib.',
        ]);
        $this->assertDatabaseCount('audit_logs', $auditCount);
        $this->assertDatabaseMissing('audit_logs', [
            'action' => 'ANSWER_DELETE',
            'record_id' => $answerId,
        ]);
    }

    public function test_valid_write_and_required_answer_deletion_fail_as_one_batch(): void
    {
        $context = $this->createQuestionBankAssessment();
        $validSnapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][0]);
        $requiredSnapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][1]);
        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $requiredSnapshotId, 'score' => 6],
        ])->assertOk();
        $existingAnswerId = (int) DB::table('assessment_answers')
            ->where('snapshot_id', $requiredSnapshotId)
            ->value('id');
        $auditCount = DB::table('audit_logs')->count();

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $validSnapshotId, 'score' => 5],
            ['snapshot_id' => $requiredSnapshotId, 'score' => null],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('answers.1.score');

        $this->assertDatabaseCount('assessment_answers', 1);
        $this->assertDatabaseMissing('assessment_answers', ['snapshot_id' => $validSnapshotId]);
        $this->assertDatabaseHas('assessment_answers', [
            'id' => $existingAnswerId,
            'snapshot_id' => $requiredSnapshotId,
            'score_value' => '6.00',
        ]);
        $this->assertDatabaseCount('audit_logs', $auditCount);
        $this->assertDatabaseMissing('audit_logs', [
            'action' => 'ANSWER_DELETE',
            'record_id' => $existingAnswerId,
        ]);
    }

    public function test_score_outside_snapshot_scale_is_rejected_without_writes(): void
    {
        $context = $this->createQuestionBankAssessment();
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][0]);
        $auditCount = DB::table('audit_logs')->count();

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'score' => 10.01],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('answers.0.score');

        $this->assertDatabaseCount('assessment_answers', 0);
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }

    public function test_score_below_snapshot_minimum_is_rejected_without_writes(): void
    {
        $context = $this->createQuestionBankAssessment();
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][0]);
        $auditCount = DB::table('audit_logs')->count();

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'score' => 0.99],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('answers.0.score');

        $this->assertDatabaseCount('assessment_answers', 0);
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }

    public function test_negative_score_is_rejected_without_writes(): void
    {
        $context = $this->createQuestionBankAssessment();
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][0]);
        $auditCount = DB::table('audit_logs')->count();

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'score' => -0.01],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('answers.0.score');

        try {
            app(AssessmentAnswerService::class)->save(
                $context['actor'],
                $context['assessment']->id,
                [['snapshot_id' => $snapshotId, 'score' => '-0.01']],
            );
            $this->fail('The answer service must reject negative scores without the request validator.');
        } catch (ValidationException) {
        }

        $this->assertDatabaseCount('assessment_answers', 0);
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }

    public function test_text_is_rejected_for_score_snapshot(): void
    {
        $context = $this->createQuestionBankAssessment();
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][0]);

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'text' => 'Salah tipe.'],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('answers.0.text');

        $this->assertDatabaseCount('assessment_answers', 0);
    }

    public function test_score_is_rejected_for_text_snapshot(): void
    {
        $context = $this->createQuestionBankAssessment();
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][4]);

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'score' => 5],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('answers.0.score');

        $this->assertDatabaseCount('assessment_answers', 0);
    }

    public function test_snapshot_from_another_assessment_is_rejected(): void
    {
        $context = $this->createQuestionBankAssessment();
        $other = $this->createQuestionBankAssessment();
        $foreignSnapshotId = $this->snapshotId($other['assessment'], $other['configuration']['item_ids'][0]);

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $foreignSnapshotId, 'score' => 5],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('answers.0.snapshot_id');

        $this->assertDatabaseCount('assessment_answers', 0);
    }

    public function test_duplicate_snapshot_ids_are_rejected(): void
    {
        $context = $this->createQuestionBankAssessment();
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][0]);

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'score' => 5],
            ['snapshot_id' => $snapshotId, 'score' => 6],
        ])
            ->assertUnprocessable();

        $this->assertDatabaseCount('assessment_answers', 0);
    }

    public function test_non_sda_role_cannot_save_answers(): void
    {
        $context = $this->createQuestionBankAssessment();
        $manager = $this->createActor('manager');
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][4]);

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'text' => 'Original SDA answer.'],
        ])->assertOk();

        $this->save($manager, $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'text' => 'Manager overwrite attempt.'],
        ])->assertForbidden();

        $this->assertDatabaseHas('assessment_answers', [
            'snapshot_id' => $snapshotId,
            'response_type' => 'TEXT',
            'text_value' => 'Original SDA answer.',
            'score_value' => null,
        ]);
    }

    public function test_assessment_outside_editable_status_cannot_save_answers(): void
    {
        $context = $this->createQuestionBankAssessment();
        $this->submitAssessmentThroughWorkflow($context['actor'], $context['assessment']);
        $answerCount = DB::table('assessment_answers')->count();
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][0]);

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $snapshotId, 'score' => 5],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment');

        $this->assertDatabaseCount('assessment_answers', $answerCount);
    }

    public function test_legacy_assessment_cannot_save_question_bank_answers(): void
    {
        $actor = $this->createActor();
        $assessment = $this->createAssessment($actor, $this->createType());

        $this->save($actor, $assessment, [
            ['snapshot_id' => 1, 'score' => 5],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('answers');

        $this->assertDatabaseCount('assessment_answers', 0);
    }

    public function test_server_controlled_fields_are_rejected(): void
    {
        $context = $this->createQuestionBankAssessment();
        $snapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][0]);

        $this->actingAs($context['actor'], 'sanctum')
            ->patchJson($this->endpoint($context['assessment']), [
                'assessment_id' => $context['assessment']->id,
                'actor' => $context['actor']->id,
                'answers' => [[
                    'snapshot_id' => $snapshotId,
                    'score' => 5,
                    'response_type' => 'SCORE',
                    'indicator_id' => 1,
                    'weight' => '100.00',
                    'snapshot_data' => ['prompt' => 'Client value'],
                ]],
            ])
            ->assertUnprocessable();

        $this->assertDatabaseCount('assessment_answers', 0);
    }

    public function test_invalid_item_rolls_back_the_entire_answer_batch_and_audit(): void
    {
        $context = $this->createQuestionBankAssessment();
        $validSnapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][0]);
        $invalidSnapshotId = $this->snapshotId($context['assessment'], $context['configuration']['item_ids'][1]);
        $auditCount = DB::table('audit_logs')->count();

        $this->save($context['actor'], $context['assessment'], [
            ['snapshot_id' => $validSnapshotId, 'score' => 5],
            ['snapshot_id' => $invalidSnapshotId, 'score' => 10.01],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('answers.1.score');

        $this->assertDatabaseCount('assessment_answers', 0);
        $this->assertDatabaseCount('audit_logs', $auditCount);
    }

    /**
     * @return array{
     *     actor: User,
     *     assessment: Assessment,
     *     configuration: array{configuration_id: int, indicator_ids: array<int, int>, question_ids: array<int, int>, item_ids: array<int, int>}
     * }
     */
    private function createQuestionBankAssessment(array $optionalDisplayOrders = []): array
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $configuration = $this->createPublishedQuestionBankConfiguration(
            $type,
            $actor,
            optionalDisplayOrders: $optionalDisplayOrders,
        );
        $assessment = app(AssessmentService::class)->create($actor, [
            'employee_id' => $this->createEmployee()->id,
            'assessment_type_id' => $type->id,
        ]);

        return [
            'actor' => $actor,
            'assessment' => $assessment,
            'configuration' => $configuration,
        ];
    }

    private function snapshotId(Assessment $assessment, int $itemId): int
    {
        $snapshotId = DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->where('configuration_item_id', $itemId)
            ->value('id');

        $this->assertNotNull($snapshotId);

        return (int) $snapshotId;
    }

    private function endpoint(Assessment $assessment): string
    {
        return '/api/assessments/'.$assessment->id.'/question-answers';
    }

    private function assertAnswerAudit(
        string $action,
        User $actor,
        Assessment $assessment,
        int $answerId,
        int $snapshotId,
        ?array $oldData,
        ?array $newData,
    ): void {
        $audit = DB::table('audit_logs')
            ->where('action', $action)
            ->where('table_name', 'assessment_answers')
            ->where('record_id', $answerId)
            ->first();

        $this->assertNotNull($audit);
        $this->assertSame($actor->id, (int) $audit->user_id);
        $this->assertSame('assessment_answers', $audit->table_name);
        $this->assertSame($answerId, (int) $audit->record_id);
        $this->assertSame(
            $oldData,
            $audit->old_data === null ? null : json_decode($audit->old_data, true),
        );
        $this->assertSame(
            $newData,
            $audit->new_data === null ? null : json_decode($audit->new_data, true),
        );

        foreach ([$oldData, $newData] as $data) {
            if ($data !== null) {
                $this->assertSame((int) $assessment->id, $data['assessment_id']);
                $this->assertSame($snapshotId, $data['snapshot_id']);
            }
        }
    }

    private function answerAuditData(
        Assessment $assessment,
        int $snapshotId,
        string $responseType,
        ?string $scoreValue,
        ?string $textValue,
        ?string $revisionReason = null,
    ): array {
        $data = [
            'assessment_id' => (int) $assessment->id,
            'snapshot_id' => $snapshotId,
            'response_type' => $responseType,
            'score_value' => $scoreValue,
            'text_value' => $textValue,
        ];

        if ($revisionReason !== null) {
            $data['revision_reason'] = $revisionReason;
        }

        return $data;
    }

    /**
     * @param  array<int, array<string, int|float|string|null>>  $answers
     */
    private function save(
        User $actor,
        Assessment $assessment,
        array $answers,
        ?string $revisionReason = null,
    ) {
        $payload = ['answers' => $answers];

        if ($revisionReason !== null) {
            $payload['revision_reason'] = $revisionReason;
        }

        return $this->actingAs($actor, 'sanctum')
            ->patchJson($this->endpoint($assessment), $payload);
    }
}
