<?php

namespace Tests\Feature\Api;

use App\Models\AuditLog;
use App\Models\Question;
use App\Models\QuestionVersion;
use App\Models\User;
use App\Services\QuestionBank\QuestionBankQuestionService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use LogicException;
use RuntimeException;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

class QuestionBankQuestionApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();
        $this->createQuestionBankAssessmentSchema();

        Schema::connection('sqlite')->table('question_versions', function (Blueprint $table): void {
            $table->unique(['question_id', 'version_number'], 'uq_qv_question_ver');
        });
    }

    public function test_question_authoring_endpoints_require_authentication(): void
    {
        $requests = [
            fn () => $this->getJson('/api/question-bank/questions'),
            fn () => $this->postJson('/api/question-bank/questions', $this->scorePayload()),
            fn () => $this->getJson('/api/question-bank/questions/1'),
            fn () => $this->getJson('/api/question-bank/questions/1/versions'),
            fn () => $this->postJson('/api/question-bank/questions/1/versions', $this->scorePayload()),
            fn () => $this->postJson('/api/question-bank/questions/1/archive'),
            fn () => $this->postJson('/api/question-bank/questions/1/restore'),
        ];

        foreach ($requests as $request) {
            $request()->assertUnauthorized();
        }
    }

    public function test_only_active_sda_can_use_question_authoring_endpoints(): void
    {
        $sda = $this->createActor();
        $questionId = $this->createQuestion($sda);
        $manager = $this->createActor('manager');
        $kadiv = $this->createActor('kadiv');
        $inactiveSda = $this->createActor('sda', false);
        $questionCount = DB::table('questions')->count();
        $versionCount = DB::table('question_versions')->count();
        $auditCount = DB::table('audit_logs')->count();
        $requests = [
            fn () => $this->getJson('/api/question-bank/questions'),
            fn () => $this->postJson('/api/question-bank/questions', $this->scorePayload()),
            fn () => $this->getJson('/api/question-bank/questions/'.$questionId),
            fn () => $this->getJson('/api/question-bank/questions/'.$questionId.'/versions'),
            fn () => $this->postJson(
                '/api/question-bank/questions/'.$questionId.'/versions',
                $this->scorePayload(),
            ),
            fn () => $this->postJson('/api/question-bank/questions/'.$questionId.'/archive'),
            fn () => $this->postJson('/api/question-bank/questions/'.$questionId.'/restore'),
        ];

        foreach ([$manager, $kadiv, $inactiveSda] as $actor) {
            foreach ($requests as $request) {
                $this->actingAs($actor, 'sanctum');
                $request()->assertForbidden();
            }
        }

        $this->assertSame($questionCount, DB::table('questions')->count());
        $this->assertSame($versionCount, DB::table('question_versions')->count());
        $this->assertSame($auditCount, DB::table('audit_logs')->count());
        $this->assertNull(Question::query()->findOrFail($questionId)->archived_at);
    }

    public function test_sda_can_create_score_and_text_questions_with_the_first_version(): void
    {
        $actor = $this->createActor();

        $scoreResponse = $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/questions', $this->scorePayload())
            ->assertCreated()
            ->assertJsonPath('message', 'Pertanyaan berhasil dibuat.')
            ->assertJsonPath('data.archived_at', null)
            ->assertJsonPath('data.latest_version.version_number', 1)
            ->assertJsonPath('data.latest_version.response_type', 'SCORE')
            ->assertJsonPath('data.latest_version.scale_min', '1.00')
            ->assertJsonPath('data.latest_version.scale_max', '10.00');

        $scoreQuestionId = $scoreResponse->json('data.id');
        $scoreVersionId = $scoreResponse->json('data.latest_version.id');

        $this->assertDatabaseHas('questions', [
            'id' => $scoreQuestionId,
            'created_by' => $actor->id,
            'archived_at' => null,
        ]);
        $this->assertDatabaseHas('question_versions', [
            'id' => $scoreVersionId,
            'question_id' => $scoreQuestionId,
            'version_number' => 1,
            'created_by' => $actor->id,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $actor->id,
            'action' => 'QUESTION_CREATE',
            'record_id' => $scoreQuestionId,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $actor->id,
            'action' => 'QUESTION_VERSION_CREATE',
            'record_id' => $scoreVersionId,
        ]);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/questions', [
                ...$this->scorePayload(),
                'scale_min' => '0.00',
            ])
            ->assertCreated()
            ->assertJsonPath('data.latest_version.scale_min', '0.00');

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/questions', [
                'prompt' => 'Ceritakan pengalaman bekerja dalam tim.',
                'response_type' => 'TEXT',
                'scale_min' => null,
                'scale_max' => null,
            ])
            ->assertCreated()
            ->assertJsonPath('data.latest_version.version_number', 1)
            ->assertJsonPath('data.latest_version.response_type', 'TEXT')
            ->assertJsonPath('data.latest_version.scale_min', null)
            ->assertJsonPath('data.latest_version.scale_max', null);
    }

    public function test_question_creation_rejects_invalid_payloads_and_server_controlled_fields(): void
    {
        $actor = $this->createActor();
        $invalidPayloads = [
            [['response_type' => 'SCORE', 'scale_min' => '1.00', 'scale_max' => '10.00'], ['prompt']],
            [['prompt' => 'Unknown type', 'response_type' => 'NUMBER'], ['response_type']],
            [['prompt' => 'Missing scale', 'response_type' => 'SCORE', 'scale_max' => '10.00'], ['scale_min']],
            [['prompt' => 'Invalid range', 'response_type' => 'SCORE', 'scale_min' => '10.00', 'scale_max' => '1.00'], ['scale_max']],
            [['prompt' => 'Negative minimum', 'response_type' => 'SCORE', 'scale_min' => '-0.01', 'scale_max' => '10.00'], ['scale_min']],
            [['prompt' => 'Zero maximum', 'response_type' => 'SCORE', 'scale_min' => '0.00', 'scale_max' => '0.00'], ['scale_max']],
            [['prompt' => 'Negative maximum', 'response_type' => 'SCORE', 'scale_min' => '0.00', 'scale_max' => '-1.00'], ['scale_max']],
            [['prompt' => 'Too precise', 'response_type' => 'SCORE', 'scale_min' => '1.001', 'scale_max' => '10.00'], ['scale_min']],
            [['prompt' => 'Text scale', 'response_type' => 'TEXT', 'scale_min' => '1.00'], ['scale_min']],
            [[...$this->scorePayload(), 'id' => 9], ['id']],
            [[...$this->scorePayload(), 'actor' => 9], ['actor']],
            [[...$this->scorePayload(), 'question_id' => 9], ['question_id']],
            [[...$this->scorePayload(), 'version_number' => 8], ['version_number']],
            [[...$this->scorePayload(), 'created_by' => 9], ['created_by']],
        ];

        foreach ($invalidPayloads as [$payload, $errors]) {
            $this->actingAs($actor, 'sanctum')
                ->postJson('/api/question-bank/questions', $payload)
                ->assertUnprocessable()
                ->assertJsonValidationErrors($errors);
        }

        $this->assertDatabaseCount('questions', 0);
        $this->assertDatabaseCount('question_versions', 0);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_question_service_rejects_negative_minimum_and_nonpositive_maximum(): void
    {
        $actor = $this->createActor();
        $service = app(QuestionBankQuestionService::class);

        foreach ([
            ['-0.01', '10.00'],
            ['0.00', '0.00'],
            ['0.00', '-1.00'],
        ] as [$minimum, $maximum]) {
            try {
                $service->createQuestion(
                    $actor,
                    'Invalid scale question',
                    'SCORE',
                    $minimum,
                    $maximum,
                );
                $this->fail('Invalid scales must be rejected by the question service.');
            } catch (ValidationException) {
            }
        }

        $this->assertDatabaseCount('questions', 0);
        $this->assertDatabaseCount('question_versions', 0);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_question_and_version_reads_return_latest_and_ordered_version_data(): void
    {
        $actor = $this->createActor();
        $questionId = $this->createQuestion($actor, [
            'prompt' => 'Initial prompt',
        ]);
        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/questions/'.$questionId.'/versions', [
                'prompt' => 'Second prompt',
                'response_type' => 'TEXT',
            ])
            ->assertCreated()
            ->assertJsonPath('data.version_number', 2);

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/questions/'.$questionId)
            ->assertOk()
            ->assertJsonPath('data.id', $questionId)
            ->assertJsonPath('data.latest_version.version_number', 2)
            ->assertJsonPath('data.latest_version.prompt', 'Second prompt')
            ->assertJsonPath('data.latest_version.response_type', 'TEXT');

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/questions/'.$questionId.'/versions?per_page=1&page=2')
            ->assertOk()
            ->assertJsonPath('message', 'Daftar versi pertanyaan berhasil diambil.')
            ->assertJsonPath('data.0.version_number', 2)
            ->assertJsonPath('meta.per_page', 1)
            ->assertJsonPath('meta.total', 2);

        $questionWithoutVersions = Question::query()->create(['created_by' => $actor->id]);
        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/questions/'.$questionWithoutVersions->id)
            ->assertOk()
            ->assertJsonPath('data.latest_version', null);
        $listResponse = $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/questions')
            ->assertOk();
        $listedQuestion = collect($listResponse->json('data'))
            ->firstWhere('id', $questionWithoutVersions->id);
        $this->assertNotNull($listedQuestion);
        $this->assertNull($listedQuestion['latest_version']);

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/questions/999999')
            ->assertNotFound();
    }

    public function test_question_list_searches_latest_prompt_filters_type_and_handles_archive_filter(): void
    {
        $actor = $this->createActor();
        $latestQuestionId = $this->createQuestion($actor, [
            'prompt' => 'obsolete search phrase',
        ]);
        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/questions/'.$latestQuestionId.'/versions', [
                'prompt' => 'current search phrase',
                'response_type' => 'TEXT',
            ])
            ->assertCreated();
        $scoreQuestionId = $this->createQuestion($actor, [
            'prompt' => 'another current prompt',
        ]);
        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/questions/'.$scoreQuestionId.'/archive')
            ->assertOk();

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/questions?search=current%20search')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $latestQuestionId);

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/questions?search=obsolete')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/questions?response_type=TEXT')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $latestQuestionId);

        $activeResponse = $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/questions')
            ->assertOk();
        $activeQuestionIds = array_column($activeResponse->json('data'), 'id');
        $this->assertNotContains($scoreQuestionId, $activeQuestionIds);

        $includeResponse = $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/questions?archived=include&response_type=SCORE')
            ->assertOk();
        $includedQuestionIds = array_column($includeResponse->json('data'), 'id');
        $this->assertContains($scoreQuestionId, $includedQuestionIds);
    }

    public function test_question_list_uses_default_and_maximum_pagination_and_validates_parameters(): void
    {
        $actor = $this->createActor();

        for ($index = 1; $index <= 16; $index++) {
            $this->createQuestion($actor, [
                'prompt' => 'Question '.$index,
                'response_type' => 'TEXT',
            ]);
        }

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/questions')
            ->assertOk()
            ->assertJsonCount(15, 'data')
            ->assertJsonPath('meta.per_page', 15)
            ->assertJsonPath('meta.total', 16);

        $allQuestionsResponse = $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/questions?per_page=100')
            ->assertOk()
            ->assertJsonCount(16, 'data')
            ->assertJsonPath('meta.per_page', 100);
        $questionIds = array_column($allQuestionsResponse->json('data'), 'id');
        $this->assertSame($questionIds, collect($questionIds)->sort()->values()->all());

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/questions?per_page=101')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('per_page');

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/questions?response_type=INVALID')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('response_type');

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/question-bank/questions/1/versions?per_page=101')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('per_page');
    }

    public function test_archiving_and_restoring_preserves_published_configuration_and_assessment_snapshot(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $configuration = $this->createPublishedQuestionBankConfiguration($type, $actor);
        $employee = $this->createEmployee();
        $periodId = $this->createPeriod();

        $assessmentResponse = $this->actingAs($actor, 'sanctum')
            ->postJson('/api/assessments', [
                'employee_id' => $employee->id,
                'assessment_type_id' => $type->id,
                'assessment_period_id' => $periodId,
            ])
            ->assertCreated();
        $assessmentId = (int) $assessmentResponse->json('data.id');
        $questionId = $configuration['question_ids'][0];
        $itemId = $configuration['item_ids'][0];
        $versionBefore = DB::table('question_versions')
            ->where('question_id', $questionId)
            ->first();
        $snapshotBefore = DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessmentId)
            ->where('configuration_item_id', $itemId)
            ->first();

        $this->assertNotNull($snapshotBefore);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/questions/'.$questionId.'/archive')
            ->assertOk()
            ->assertJsonPath('data.id', $questionId)
            ->assertJsonPath('data.latest_version.id', $versionBefore->id);

        $this->assertDatabaseHas('question_bank_configurations', [
            'id' => $configuration['configuration_id'],
            'status' => 'PUBLISHED',
        ]);
        $this->assertDatabaseHas('question_bank_configuration_items', [
            'id' => $itemId,
            'configuration_id' => $configuration['configuration_id'],
            'question_id' => $questionId,
            'question_version_id' => $versionBefore->id,
        ]);
        $this->assertDatabaseHas('question_versions', [
            'id' => $versionBefore->id,
            'prompt' => $versionBefore->prompt,
            'version_number' => $versionBefore->version_number,
        ]);
        $this->assertEquals(
            (array) $snapshotBefore,
            (array) DB::table('assessment_question_snapshots')
                ->where('assessment_id', $assessmentId)
                ->where('configuration_item_id', $itemId)
                ->first(),
        );

        $auditCountAfterArchive = DB::table('audit_logs')->count();
        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/questions/'.$questionId.'/archive')
            ->assertOk();
        $this->assertSame($auditCountAfterArchive, DB::table('audit_logs')->count());

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/questions/'.$questionId.'/restore')
            ->assertOk()
            ->assertJsonPath('data.archived_at', null)
            ->assertJsonPath('data.latest_version.id', $versionBefore->id);

        $auditCountAfterRestore = DB::table('audit_logs')->count();
        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/questions/'.$questionId.'/restore')
            ->assertOk();
        $this->assertSame($auditCountAfterRestore, DB::table('audit_logs')->count());

        $this->assertDatabaseHas('questions', [
            'id' => $questionId,
            'archived_at' => null,
        ]);
        $this->assertSame(
            1,
            DB::table('question_versions')->where('question_id', $questionId)->count(),
        );
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $actor->id,
            'action' => 'QUESTION_ARCHIVE',
            'table_name' => 'questions',
            'record_id' => $questionId,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $actor->id,
            'action' => 'QUESTION_RESTORE',
            'table_name' => 'questions',
            'record_id' => $questionId,
        ]);
        $this->assertSame(
            (array) $snapshotBefore,
            (array) DB::table('assessment_question_snapshots')
                ->where('assessment_id', $assessmentId)
                ->where('configuration_item_id', $itemId)
                ->first(),
        );
    }

    public function test_new_question_revision_keeps_published_configuration_and_started_assessment_snapshot(): void
    {
        $actor = $this->createActor();
        $type = $this->createType();
        $configuration = $this->createPublishedQuestionBankConfiguration($type, $actor);
        $employee = $this->createEmployee();
        $periodId = $this->createPeriod();

        $assessmentId = (int) $this->actingAs($actor, 'sanctum')
            ->postJson('/api/assessments', [
                'employee_id' => $employee->id,
                'assessment_type_id' => $type->id,
                'assessment_period_id' => $periodId,
            ])
            ->assertCreated()
            ->json('data.id');
        $questionId = $configuration['question_ids'][0];
        $itemId = $configuration['item_ids'][0];
        $versionBefore = DB::table('question_versions')
            ->where('question_id', $questionId)
            ->first();
        $snapshotBefore = DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessmentId)
            ->where('configuration_item_id', $itemId)
            ->first();

        $this->assertNotNull($snapshotBefore);

        $newVersionId = (int) $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/questions/'.$questionId.'/versions', [
                ...$this->scorePayload(),
                'prompt' => 'Revisi kalimat soal setelah asesmen berjalan.',
            ])
            ->assertCreated()
            ->json('data.id');

        $this->assertNotSame((int) $versionBefore->id, $newVersionId);

        // Revisi lama tetap utuh dan konfigurasi terbit tetap menunjuk revisi lama.
        $this->assertDatabaseHas('question_versions', [
            'id' => $versionBefore->id,
            'prompt' => $versionBefore->prompt,
            'version_number' => $versionBefore->version_number,
        ]);
        $this->assertDatabaseHas('question_bank_configurations', [
            'id' => $configuration['configuration_id'],
            'status' => 'PUBLISHED',
        ]);
        $this->assertDatabaseHas('question_bank_configuration_items', [
            'id' => $itemId,
            'question_id' => $questionId,
            'question_version_id' => $versionBefore->id,
        ]);

        // Snapshot asesmen yang sudah dimulai tidak ikut berubah.
        $this->assertSame(
            (array) $snapshotBefore,
            (array) DB::table('assessment_question_snapshots')
                ->where('assessment_id', $assessmentId)
                ->where('configuration_item_id', $itemId)
                ->first(),
        );
    }

    public function test_archived_question_cannot_receive_a_new_version_and_returns_conflict(): void
    {
        $actor = $this->createActor();
        $questionId = $this->createQuestion($actor);
        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/questions/'.$questionId.'/archive')
            ->assertOk();
        $versionCount = DB::table('question_versions')->where('question_id', $questionId)->count();
        $auditCount = DB::table('audit_logs')->count();

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/questions/'.$questionId.'/versions', $this->scorePayload())
            ->assertStatus(409);

        $this->assertSame($versionCount, DB::table('question_versions')->where('question_id', $questionId)->count());
        $this->assertSame($auditCount, DB::table('audit_logs')->count());
    }

    public function test_version_unique_conflict_returns_409_and_rolls_back_partial_writes(): void
    {
        $actor = $this->createActor();
        $questionId = $this->createQuestion($actor);
        $injected = false;

        QuestionVersion::creating(function (QuestionVersion $version) use (&$injected, $actor, $questionId): void {
            if ($injected || (int) $version->question_id !== $questionId || (int) $version->version_number !== 2) {
                return;
            }

            $injected = true;
            DB::table('question_versions')->insert([
                'question_id' => $questionId,
                'version_number' => 2,
                'prompt' => 'Concurrent version',
                'response_type' => 'SCORE',
                'scale_min' => '1.00',
                'scale_max' => '10.00',
                'created_by' => $actor->id,
                'created_at' => now(),
            ]);
        });

        $auditCount = DB::table('audit_logs')->count();

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/questions/'.$questionId.'/versions', [
                'prompt' => 'Requested version',
                'response_type' => 'SCORE',
                'scale_min' => '1.00',
                'scale_max' => '10.00',
            ])
            ->assertStatus(409);

        $this->assertTrue($injected);
        $this->assertSame(1, DB::table('question_versions')->where('question_id', $questionId)->count());
        $this->assertSame($auditCount, DB::table('audit_logs')->count());
    }

    public function test_create_rolls_back_question_version_and_audits_when_audit_write_fails(): void
    {
        $actor = $this->createActor();
        AuditLog::creating(function (AuditLog $audit): void {
            if ($audit->action === 'QUESTION_VERSION_CREATE') {
                throw new RuntimeException('Simulated version audit failure.');
            }
        });
        $this->withoutExceptionHandling();

        try {
            $this->actingAs($actor, 'sanctum')
                ->postJson('/api/question-bank/questions', $this->scorePayload());
            $this->fail('The simulated audit failure should escape the request.');
        } catch (RuntimeException $exception) {
            $this->assertSame('Simulated version audit failure.', $exception->getMessage());
        }

        $this->assertDatabaseCount('questions', 0);
        $this->assertDatabaseCount('question_versions', 0);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_question_versions_have_no_update_or_delete_api_and_model_blocks_mutation(): void
    {
        $actor = $this->createActor();
        $questionId = $this->createQuestion($actor);
        $version = QuestionVersion::query()
            ->where('question_id', $questionId)
            ->firstOrFail();

        $this->actingAs($actor, 'sanctum')
            ->putJson('/api/question-bank/questions/'.$questionId.'/versions/'.$version->id, [
                'prompt' => 'Mutated version',
            ])
            ->assertNotFound();
        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/question-bank/questions/'.$questionId.'/versions/'.$version->id, [
                'prompt' => 'Mutated version',
            ])
            ->assertNotFound();
        $this->actingAs($actor, 'sanctum')
            ->deleteJson('/api/question-bank/questions/'.$questionId.'/versions/'.$version->id)
            ->assertNotFound();

        try {
            $version->update(['prompt' => 'Mutated version']);
            $this->fail('Existing versions must reject updates.');
        } catch (LogicException) {
        }

        try {
            $version->delete();
            $this->fail('Existing versions must reject deletion.');
        } catch (LogicException) {
        }

        $this->assertDatabaseHas('question_versions', [
            'id' => $version->id,
            'prompt' => $this->scorePayload()['prompt'],
            'version_number' => 1,
        ]);
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function createQuestion(User $actor, array $overrides = []): int
    {
        $payload = $this->scorePayload();

        if (($overrides['response_type'] ?? null) === 'TEXT') {
            $payload['scale_min'] = null;
            $payload['scale_max'] = null;
        }

        $response = $this->actingAs($actor, 'sanctum')
            ->postJson('/api/question-bank/questions', [
                ...$payload,
                ...$overrides,
            ])
            ->assertCreated();

        return (int) $response->json('data.id');
    }

    /**
     * @return array{prompt: string, response_type: string, scale_min: string, scale_max: string}
     */
    private function scorePayload(): array
    {
        return [
            'prompt' => 'Berikan contoh perilaku yang menunjukkan inisiatif.',
            'response_type' => 'SCORE',
            'scale_min' => '1.00',
            'scale_max' => '10.00',
        ];
    }
}
