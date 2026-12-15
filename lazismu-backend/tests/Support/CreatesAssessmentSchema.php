<?php

namespace Tests\Support;

use App\Models\Assessment;
use App\Models\AssessmentHistory;
use App\Models\AssessmentType;
use App\Models\AuditLog;
use App\Models\Employee;
use App\Models\User;
use App\Services\Assessment\AssessmentAnswerService;
use App\Services\Assessment\AssessmentWorkflowService;
use App\Services\QuestionBank\QuestionBankConfigurationService;
use App\Services\QuestionBank\QuestionBankQuestionService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

trait CreatesAssessmentSchema
{
    protected function createAssessmentSchema(): void
    {
        config(['database.default' => 'sqlite']);
        DB::setDefaultConnection('sqlite');
        DB::purge('sqlite');

        Schema::connection('sqlite')->create('roles', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('display_name');
        });

        Schema::connection('sqlite')->create('users', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('role_id');
            $table->string('username');
            $table->string('password');
            $table->string('name');
            $table->string('email')->nullable();
            $table->unsignedBigInteger('division_id')->nullable();
            $table->unsignedBigInteger('employee_id')->nullable()->unique();
            $table->boolean('is_active')->nullable();
            $table->boolean('must_change_password')->default(false);
            $table->timestamp('last_login_at')->nullable();
            $table->timestamps();
        });

        Schema::connection('sqlite')->create('divisions', function (Blueprint $table): void {
            $table->id();
            $table->string('code');
            $table->string('name');
        });

        Schema::connection('sqlite')->create('employees', function (Blueprint $table): void {
            $table->id();
            $table->string('employee_code')->unique();
            $table->string('name');
            $table->string('position');
            $table->unsignedBigInteger('division_id');
            $table->string('status');
            $table->date('start_date')->nullable();
            $table->string('phone')->nullable();
            $table->string('email')->nullable();
            $table->string('education')->nullable();
            $table->string('gender')->nullable();
            $table->text('notes')->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();
        });

        Schema::connection('sqlite')->create('employee_status_histories', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('employee_id');
            $table->string('old_status')->nullable();
            $table->string('new_status');
            $table->text('reason')->nullable();
            $table->unsignedBigInteger('assessment_id')->nullable();
            $table->unsignedBigInteger('changed_by')->nullable();
            $table->timestamp('changed_at')->nullable();
        });

        Schema::connection('sqlite')->create('assessment_types', function (Blueprint $table): void {
            $table->id();
            $table->string('code');
            $table->string('name');
            $table->boolean('is_active')->nullable();
            $table->timestamp('created_at')->nullable();
        });

        Schema::connection('sqlite')->create('assessment_periods', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->boolean('is_active')->nullable();
            $table->timestamp('created_at')->nullable();
        });

        Schema::connection('sqlite')->create('indicators', function (Blueprint $table): void {
            $table->id();
            $table->string('indicator_code')->nullable();
            $table->unsignedBigInteger('assessment_type_id');
            $table->string('name');
            $table->decimal('weight', 5, 2);
            $table->decimal('scale_min', 5, 2);
            $table->decimal('scale_max', 5, 2);
            $table->boolean('is_active');
        });

        Schema::connection('sqlite')->create('assessments', function (Blueprint $table): void {
            $table->id();
            $table->string('assessment_code', 30)->unique();
            $table->unsignedBigInteger('employee_id');
            $table->unsignedBigInteger('assessment_type_id');
            $table->unsignedBigInteger('assessment_period_id')->nullable();
            $table->string('status')->default('DRAFT');
            $table->unsignedBigInteger('created_by');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->decimal('total_score', 10, 2)->default(0);
            $table->decimal('average_score', 10, 2)->default(0);
            $table->decimal('score_percentage', 10, 2)->default(0);
            $table->text('final_result')->nullable();
            $table->text('sda_conclusion')->nullable();
            $table->timestamp('updated_at')->nullable();
        });

        Schema::connection('sqlite')->create('assessment_scores', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('assessment_id');
            $table->unsignedBigInteger('indicator_id');
            $table->decimal('score', 5, 2);
            $table->decimal('weight_snapshot', 5, 2);
            $table->decimal('scale_min_snapshot', 5, 2);
            $table->decimal('scale_max_snapshot', 5, 2);
            $table->decimal('weighted_score', 10, 4);
            $table->text('notes')->nullable();
            $table->unsignedBigInteger('scored_by');
            $table->timestamp('scored_at')->nullable();
            $table->unique(['assessment_id', 'indicator_id']);
        });

        Schema::connection('sqlite')->create('assessment_attendance', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('assessment_id')->unique();
            $table->string('period_name', 150)->nullable();
            $table->integer('work_days')->default(0);
            $table->integer('present')->default(0);
            $table->integer('permit')->default(0);
            $table->integer('sick')->default(0);
            $table->unsignedInteger('business_trip_days')->default(0);
            $table->integer('leave_days')->default(0);
            $table->integer('alpha')->default(0);
            $table->integer('late')->default(0);
            $table->decimal('attendance_percentage', 5, 2)->default(0);
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::connection('sqlite')->create('promotion_details', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('assessment_id')->unique();
            $table->string('current_position', 150);
            $table->string('proposed_position', 150);
            $table->unsignedBigInteger('current_division_id')->nullable();
            $table->unsignedBigInteger('proposed_division_id')->nullable();
            $table->text('recommendation')->nullable();
            $table->string('sk_number', 100)->nullable();
            $table->date('sk_date')->nullable();
            $table->date('effective_date')->nullable();
            $table->date('inauguration_date')->nullable();
            $table->timestamps();
        });

        Schema::connection('sqlite')->create('assessment_interviews', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('assessment_id')->unique();
            foreach ([
                'commitment',
                'self_description',
                'achievements',
                'problem_solving',
                'family_relations',
                'teamwork',
                'positive_traits',
                'negative_traits',
                'work_initiative',
                'aik_knowledge',
                'zakat_institutions',
                'philanthropy_knowledge',
                'lazismu_knowledge',
            ] as $field) {
                $table->text($field)->nullable();
            }
            $table->timestamps();
        });

        Schema::connection('sqlite')->create('assessment_tests', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('assessment_id')->unique();
            $table->text('disc_result')->nullable();
            $table->text('kreaplin_result')->nullable();
            $table->text('aik_result')->nullable();
            $table->text('cognitive_result')->nullable();
            $table->timestamps();
        });

        Schema::connection('sqlite')->create('assessment_histories', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('assessment_id');
            $table->string('old_status')->nullable();
            $table->string('new_status');
            $table->string('action', 100);
            $table->text('description')->nullable();
            $table->unsignedBigInteger('performed_by');
            $table->timestamp('created_at')->nullable();
        });

        Schema::connection('sqlite')->create('assessment_reviews', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('assessment_id');
            $table->unsignedBigInteger('reviewer_id');
            $table->string('reviewer_role');
            $table->string('action');
            $table->text('comments')->nullable();
            $table->text('notes')->nullable();
            $table->timestamp('reviewed_at')->nullable();
        });

        Schema::connection('sqlite')->create('assessment_files', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('assessment_id');
            $table->string('original_name', 255);
            $table->string('stored_name', 255);
            $table->string('file_path', 500);
            $table->string('mime_type', 100)->nullable();
            $table->unsignedBigInteger('file_size')->nullable();
            $table->unsignedBigInteger('uploaded_by');
            $table->timestamp('uploaded_at')->nullable()->useCurrent();
        });

        Schema::connection('sqlite')->create('audit_logs', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('user_id')->nullable();
            $table->string('action', 100);
            $table->string('table_name', 100)->nullable();
            $table->unsignedBigInteger('record_id')->nullable();
            $table->json('old_data')->nullable();
            $table->json('new_data')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->timestamp('created_at')->nullable();
        });

        Schema::connection('sqlite')->create('notifications', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('assessment_id')->nullable();
            $table->string('type', 50);
            $table->string('title');
            $table->text('message');
            $table->boolean('is_read')->default(false);
            $table->timestamp('read_at')->nullable();
            $table->timestamp('created_at')->nullable();
        });
    }

    protected function createQuestionBankAssessmentSchema(): void
    {
        Schema::connection('sqlite')->create('questions', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamp('archived_at')->nullable();
            $table->timestamps();
        });

        Schema::connection('sqlite')->create('question_versions', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('question_id');
            $table->unsignedInteger('version_number');
            $table->text('prompt');
            $table->string('response_type', 10);
            $table->decimal('scale_min', 5, 2)->nullable();
            $table->decimal('scale_max', 5, 2)->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamp('created_at')->nullable();
        });

        Schema::connection('sqlite')->create('question_bank_configurations', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('assessment_type_id');
            $table->unsignedInteger('version_number');
            $table->string('status', 12);
            $table->timestamp('published_at')->nullable();
            $table->unsignedBigInteger('created_by');
            $table->timestamps();
        });

        Schema::connection('sqlite')->create('question_bank_configuration_items', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('configuration_id');
            $table->unsignedBigInteger('question_id');
            $table->unsignedBigInteger('question_version_id');
            $table->unsignedBigInteger('indicator_id')->nullable();
            $table->boolean('is_required');
            $table->unsignedInteger('display_order');
            $table->timestamps();
            $table->unique(['configuration_id', 'question_id']);
        });

        Schema::connection('sqlite')->create('assessment_question_snapshots', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('assessment_id');
            $table->unsignedBigInteger('configuration_id');
            $table->unsignedBigInteger('configuration_item_id');
            $table->unsignedBigInteger('question_version_id');
            $table->text('prompt_snapshot');
            $table->string('response_type_snapshot', 10);
            $table->boolean('is_required_snapshot');
            $table->unsignedInteger('display_order_snapshot');
            $table->decimal('question_scale_min_snapshot', 5, 2)->nullable();
            $table->decimal('question_scale_max_snapshot', 5, 2)->nullable();
            $table->unsignedBigInteger('indicator_id')->nullable();
            $table->string('indicator_code_snapshot', 30)->nullable();
            $table->string('indicator_name_snapshot', 200)->nullable();
            $table->decimal('indicator_scale_min_snapshot', 5, 2)->nullable();
            $table->decimal('indicator_scale_max_snapshot', 5, 2)->nullable();
            $table->decimal('indicator_weight_snapshot', 5, 2)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->unique(['assessment_id', 'configuration_item_id']);
        });

        Schema::connection('sqlite')->create('assessment_answers', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('snapshot_id')->unique();
            $table->string('response_type', 10);
            $table->decimal('score_value', 5, 2)->nullable();
            $table->text('text_value')->nullable();
            $table->timestamps();
        });
    }

    /**
     * @param  array<int, string>  $indicatorWeights
     * @param  array<int, int>  $optionalDisplayOrders
     * @return array{configuration_id: int, indicator_ids: array<int, int>, question_ids: array<int, int>, item_ids: array<int, int>, extra_item_id: int|null}
     */
    protected function createPublishedQuestionBankConfiguration(
        AssessmentType $type,
        User $actor,
        array $indicatorWeights = ['25.00', '25.00', '25.00', '25.00'],
        array $optionalDisplayOrders = [],
        bool $includeExtraScore = false,
        bool $extraScoreRequired = true,
        bool $linkTextToFirstIndicator = false,
    ): array {
        $configurationService = app(QuestionBankConfigurationService::class);
        $configuration = $configurationService->create($actor, (int) $type->id);
        $configurationId = (int) $configuration->id;
        $indicatorIds = [];
        $questionIds = [];
        $itemIds = [];
        $optionalScoreIndicators = [];

        foreach ($indicatorWeights as $index => $weight) {
            $indicatorIds[] = $this->addIndicator($type, $weight);
        }

        foreach ($indicatorIds as $index => $indicatorId) {
            $displayOrder = $index + 1;
            [$questionId, $itemId] = $this->createQuestionBankItem(
                $actor,
                $configurationId,
                $indicatorId,
                $displayOrder,
                'Question '.$displayOrder,
                'SCORE',
                '1.00',
                '10.00',
                ! in_array($displayOrder, $optionalDisplayOrders, true),
            );
            $questionIds[] = $questionId;
            $itemIds[] = $itemId;

            if (in_array($displayOrder, $optionalDisplayOrders, true)) {
                $optionalScoreIndicators[] = $indicatorId;
            }
        }

        $textDisplayOrder = count($indicatorIds) + 1;
        [$textQuestionId, $textItemId] = $this->createQuestionBankItem(
            $actor,
            $configurationId,
            $linkTextToFirstIndicator ? $indicatorIds[0] : null,
            $textDisplayOrder,
            'Question text',
            'TEXT',
            null,
            null,
            ! in_array($textDisplayOrder, $optionalDisplayOrders, true),
        );
        $questionIds[] = $textQuestionId;
        $itemIds[] = $textItemId;

        $extraItemId = null;
        $nextDisplayOrder = $textDisplayOrder + 1;

        if ($includeExtraScore) {
            [$extraQuestionId, $extraItemId] = $this->createQuestionBankItem(
                $actor,
                $configurationId,
                $indicatorIds[0],
                $nextDisplayOrder,
                'Additional score question',
                'SCORE',
                '1.00',
                '10.00',
                $extraScoreRequired,
            );
            $questionIds[] = $extraQuestionId;
            $itemIds[] = $extraItemId;
            $nextDisplayOrder++;
        }

        foreach ($optionalScoreIndicators as $indicatorId) {
            [$questionId, $itemId] = $this->createQuestionBankItem(
                $actor,
                $configurationId,
                $indicatorId,
                $nextDisplayOrder,
                'Required score fallback '.$nextDisplayOrder,
                'SCORE',
                '1.00',
                '10.00',
                true,
            );
            $questionIds[] = $questionId;
            $itemIds[] = $itemId;
            $nextDisplayOrder++;
        }

        $configurationService->publish($actor, $configurationId);

        return [
            'configuration_id' => $configurationId,
            'indicator_ids' => $indicatorIds,
            'question_ids' => $questionIds,
            'item_ids' => $itemIds,
            'extra_item_id' => $extraItemId,
        ];
    }

    /**
     * @return array{0: int, 1: int}
     */
    protected function createQuestionBankItem(
        User $actor,
        int $configurationId,
        ?int $indicatorId,
        int $displayOrder,
        string $prompt,
        string $responseType,
        ?string $scaleMin,
        ?string $scaleMax,
        bool $isRequired,
    ): array {
        $question = app(QuestionBankQuestionService::class)->createQuestion(
            $actor,
            $prompt,
            $responseType,
            $scaleMin,
            $scaleMax,
        );
        $item = app(QuestionBankConfigurationService::class)->addItem($actor, $configurationId, [
            'question_version_id' => (int) $question->latestVersion->id,
            'indicator_id' => $indicatorId,
            'is_required' => $isRequired,
            'display_order' => $displayOrder,
        ]);

        return [(int) $question->id, (int) $item->id];
    }

    protected function createActor(
        string $role = 'sda',
        bool $active = true,
        ?int $divisionId = null,
    ): User {
        if ($divisionId === null && $role === 'kadiv') {
            $divisionId = $this->createDivision();
        }

        $roleId = DB::table('roles')->insertGetId([
            'name' => $role,
            'display_name' => ucfirst($role),
        ]);

        $userId = DB::table('users')->insertGetId([
            'role_id' => $roleId,
            'username' => $role.'-'.uniqid(),
            'password' => 'test-hash',
            'name' => ucfirst($role).' Test',
            'email' => null,
            'division_id' => $divisionId,
            'is_active' => $active,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return User::query()->findOrFail($userId);
    }

    protected function createEmployee(?int $divisionId = null): Employee
    {
        $divisionId ??= $this->createDivision();

        $id = DB::table('employees')->insertGetId([
            'employee_code' => 'TEST-'.uniqid(),
            'name' => 'Employee Test',
            'position' => 'Test position',
            'division_id' => $divisionId,
            'status' => 'ACTIVE',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return Employee::query()->findOrFail($id);
    }

    protected function createType(bool $active = true): AssessmentType
    {
        $id = DB::table('assessment_types')->insertGetId([
            'code' => 'TYPE-'.uniqid(),
            'name' => 'Assessment Type Test',
            'is_active' => $active,
            'created_at' => now(),
        ]);

        return AssessmentType::query()->findOrFail($id);
    }

    protected function addIndicator(
        AssessmentType $type,
        string $weight,
        string $scaleMin = '1.00',
        string $scaleMax = '10.00',
        bool $active = true,
    ): int {
        return (int) DB::table('indicators')->insertGetId([
            'indicator_code' => 'IND-'.uniqid(),
            'assessment_type_id' => $type->id,
            'name' => 'Indicator '.uniqid(),
            'weight' => $weight,
            'scale_min' => $scaleMin,
            'scale_max' => $scaleMax,
            'is_active' => $active,
        ]);
    }

    protected function createPeriod(): int
    {
        return (int) DB::table('assessment_periods')->insertGetId([
            'name' => 'Period '.uniqid(),
            'is_active' => true,
            'created_at' => now(),
        ]);
    }

    protected function createAssessment(
        User $actor,
        AssessmentType $type,
        ?Employee $employee = null,
        ?int $periodId = null,
    ): Assessment {
        $employee ??= $this->createEmployee();
        $yearPrefix = 'ASM-'.now()->format('Y').'-';
        $existingCodes = Assessment::query()
            ->where('assessment_code', 'like', $yearPrefix.'%')
            ->pluck('assessment_code');
        $highestSequence = 0;

        foreach ($existingCodes as $existingCode) {
            if (preg_match('/^ASM-\d{4}-(\d+)$/', $existingCode, $matches) === 1) {
                $highestSequence = max($highestSequence, (int) $matches[1]);
            }
        }

        $assessment = new Assessment;
        $assessment->forceFill([
            'assessment_code' => $yearPrefix.str_pad((string) ($highestSequence + 1), 4, '0', STR_PAD_LEFT),
            'employee_id' => $employee->id,
            'assessment_type_id' => $type->id,
            'assessment_period_id' => $periodId,
            'created_by' => $actor->id,
            'status' => 'DRAFT',
            'total_score' => '0.00',
            'average_score' => '0.00',
            'score_percentage' => '0.00',
        ])->save();

        $indicators = DB::table('indicators')
            ->where('assessment_type_id', $type->id)
            ->where('is_active', true)
            ->orderBy('id')
            ->get(['id', 'weight', 'scale_min', 'scale_max'])
            ->map(fn ($indicator): array => [
                'id' => (int) $indicator->id,
                'weight' => (string) $indicator->weight,
                'scale_min' => (string) $indicator->scale_min,
                'scale_max' => (string) $indicator->scale_max,
            ])
            ->all();

        $history = new AssessmentHistory;
        $history->forceFill([
            'assessment_id' => $assessment->id,
            'old_status' => null,
            'new_status' => 'DRAFT',
            'action' => 'CREATE',
            'description' => 'Asesmen dibuat oleh SDA.',
            'performed_by' => $actor->id,
        ])->save();

        foreach ([
            ['action' => 'INDICATOR_SNAPSHOT', 'new_data' => ['indicators' => $indicators]],
            ['action' => 'CREATE', 'new_data' => [
                'assessment_code' => $assessment->assessment_code,
                'employee_id' => $assessment->employee_id,
                'assessment_type_id' => $assessment->assessment_type_id,
                'assessment_period_id' => $assessment->assessment_period_id,
                'status' => 'DRAFT',
            ]],
        ] as $entry) {
            $audit = new AuditLog;
            $audit->forceFill([
                'user_id' => $actor->id,
                'action' => $entry['action'],
                'table_name' => 'assessments',
                'record_id' => (int) $assessment->id,
                'old_data' => null,
                'new_data' => $entry['new_data'],
            ])->save();
        }

        return $assessment;
    }

    protected function createDivision(): int
    {
        return (int) DB::table('divisions')->insertGetId([
            'code' => 'DIV-'.uniqid(),
            'name' => 'Division Test',
        ]);
    }

    protected function submitAssessmentThroughWorkflow(User $actor, Assessment $assessment): void
    {
        $snapshots = DB::table('assessment_question_snapshots')
            ->where('assessment_id', $assessment->id)
            ->orderBy('id')
            ->get();

        if ($snapshots->isNotEmpty()) {
            $existingAnswers = DB::table('assessment_answers')
                ->whereIn('snapshot_id', $snapshots->pluck('id'))
                ->get()
                ->keyBy('snapshot_id');
            $answers = [];

            foreach ($snapshots as $snapshot) {
                $existing = $existingAnswers->get($snapshot->id);
                $responseType = $snapshot->response_type_snapshot;
                $answers[] = [
                    'snapshot_id' => (int) $snapshot->id,
                    ($responseType === 'SCORE' ? 'score' : 'text') => $existing === null
                        ? ($responseType === 'SCORE' ? '8.00' : 'Jawaban yang valid.')
                        : ($responseType === 'SCORE' ? $existing->score_value : $existing->text_value),
                ];
            }

            app(AssessmentAnswerService::class)->save($actor, (int) $assessment->id, $answers);
        }

        app(AssessmentWorkflowService::class)->submit($actor, (int) $assessment->id);
    }

    protected function requestAssessmentRevision(User $actor, Assessment $assessment): void
    {
        $this->submitAssessmentThroughWorkflow($actor, $assessment);

        $divisionId = (int) DB::table('employees')
            ->where('id', $assessment->employee_id)
            ->value('division_id');
        $kadiv = $this->createActor('kadiv', divisionId: $divisionId);
        app(AssessmentWorkflowService::class)->review($kadiv, (int) $assessment->id, [
            'action' => 'REVISION',
            'comments' => 'Mohon lakukan perbaikan.',
        ]);
    }
}
