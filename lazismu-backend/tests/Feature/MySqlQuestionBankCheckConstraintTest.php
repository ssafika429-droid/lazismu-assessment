<?php

namespace Tests\Feature;

use Illuminate\Database\Connection;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use PDOException;
use RuntimeException;
use Throwable;
use Tests\TestCase;

class MySqlQuestionBankCheckConstraintTest extends TestCase
{
    private const CONNECTION = 'mysql_question_bank_testing';
    private const DATABASE = 'lazismu_question_bank_testing';
    private const USERNAME = 'lazismu_test_user';

    private const QUESTION_BANK_TABLES = [
        'questions',
        'question_versions',
        'question_bank_configurations',
        'question_bank_configuration_items',
        'assessment_question_snapshots',
        'assessment_answers',
    ];

    private const PARENT_TABLES = [
        'roles',
        'divisions',
        'users',
        'employees',
        'assessment_types',
        'indicators',
        'assessments',
    ];

    private const CHECKS = [
        'ck_qv_version' => 'question_versions',
        'ck_qv_response_scale' => 'question_versions',
        'ck_qbc_status' => 'question_bank_configurations',
        'ck_qbci_required' => 'question_bank_configuration_items',
        'ck_qbci_order' => 'question_bank_configuration_items',
        'ck_aqs_required' => 'assessment_question_snapshots',
        'ck_aqs_order' => 'assessment_question_snapshots',
        'ck_aqs_snapshot_shape' => 'assessment_question_snapshots',
        'ck_aa_shape' => 'assessment_answers',
    ];

    protected function setUp(): void
    {
        parent::setUp();
        $this->assertIsolatedTarget();
        $this->assertSchemaMetadata();
    }

    public function test_ck_qv_version_and_response_scale(): void
    {
        $validScore = fn (): array => [
            'response_type' => 'SCORE',
            'scale_min' => '0.00',
            'scale_max' => '10.00',
        ];
        $validText = fn (): array => [
            'response_type' => 'TEXT',
            'scale_min' => null,
            'scale_max' => null,
        ];

        foreach ([$validScore(), $validText()] as $valid) {
            $this->withIndependentTransaction(function (Connection $connection) use ($valid): void {
                $fixture = $this->createIndependentFixture($connection);
                $questionId = $this->insertQuestion($connection, $fixture['user_id'], 'valid');
                $id = $connection->table('question_versions')->insertGetId([
                    'question_id' => $questionId,
                    'version_number' => 1,
                    'prompt' => 'Valid question',
                    'response_type' => $valid['response_type'],
                    'scale_min' => $valid['scale_min'],
                    'scale_max' => $valid['scale_max'],
                    'created_by' => $fixture['user_id'],
                    'created_at' => now(),
                ]);
                $this->assertGreaterThan(0, $id);
                $this->assertSame(1, $connection->table('question_versions')->where('id', $id)->count());
            });
        }

        foreach ([0] as $version) {
            $this->withIndependentTransaction(function (Connection $connection) use ($version): void {
                $fixture = $this->createIndependentFixture($connection);
                $questionId = $this->insertQuestion($connection, $fixture['user_id'], 'invalid-version');
                $prompt = 'invalid-version-'.$this->uniqueSuffix();
                $this->assertInsertRejected(
                    $connection,
                    'question_versions',
                    ['prompt' => $prompt],
                    'ck_qv_version',
                    [
                        'question_id' => $questionId,
                        'version_number' => $version,
                        'prompt' => $prompt,
                        'response_type' => 'TEXT',
                        'scale_min' => null,
                        'scale_max' => null,
                        'created_by' => $fixture['user_id'],
                        'created_at' => now(),
                    ],
                );
            });
        }

        foreach ([
            ['SCORE', '-1.00', '10.00'],
            ['SCORE', '0.00', '0.00'],
            ['SCORE', '10.00', '1.00'],
            ['TEXT', '1.00', null],
            ['TEXT', null, '10.00'],
        ] as [$responseType, $scaleMin, $scaleMax]) {
            $this->withIndependentTransaction(function (Connection $connection) use ($responseType, $scaleMin, $scaleMax): void {
                $fixture = $this->createIndependentFixture($connection);
                $questionId = $this->insertQuestion($connection, $fixture['user_id'], 'invalid-scale');
                $prompt = 'invalid-scale-'.$this->uniqueSuffix();
                $this->assertInsertRejected(
                    $connection,
                    'question_versions',
                    ['prompt' => $prompt],
                    'ck_qv_response_scale',
                    [
                        'question_id' => $questionId,
                        'version_number' => 1,
                        'prompt' => $prompt,
                        'response_type' => $responseType,
                        'scale_min' => $scaleMin,
                        'scale_max' => $scaleMax,
                        'created_by' => $fixture['user_id'],
                        'created_at' => now(),
                    ],
                );
            });
        }

        $this->withIndependentTransaction(function (Connection $connection): void {
            $fixture = $this->createIndependentFixture($connection);
            $questionId = $this->insertQuestion($connection, $fixture['user_id'], 'update-version');
            $id = $connection->table('question_versions')->insertGetId([
                'question_id' => $questionId,
                'version_number' => 1,
                'prompt' => 'Update version',
                'response_type' => 'TEXT',
                'scale_min' => null,
                'scale_max' => null,
                'created_by' => $fixture['user_id'],
                'created_at' => now(),
            ]);
            $this->assertUpdateRejected(
                $connection,
                'question_versions',
                'ck_qv_version',
                $id,
                ['version_number' => 0],
                ['version_number' => '1'],
            );
        });

        $this->withIndependentTransaction(function (Connection $connection): void {
            $fixture = $this->createIndependentFixture($connection);
            $questionId = $this->insertQuestion($connection, $fixture['user_id'], 'update-scale');
            $id = $connection->table('question_versions')->insertGetId([
                'question_id' => $questionId,
                'version_number' => 1,
                'prompt' => 'Update scale',
                'response_type' => 'TEXT',
                'scale_min' => null,
                'scale_max' => null,
                'created_by' => $fixture['user_id'],
                'created_at' => now(),
            ]);
            $this->assertUpdateRejected(
                $connection,
                'question_versions',
                'ck_qv_response_scale',
                $id,
                ['scale_min' => '1.00'],
                ['scale_min' => null],
            );
        });
    }

    public function test_ck_qbc_status(): void
    {
        foreach (['DRAFT', 'PUBLISHED', 'SUPERSEDED'] as $status) {
            $this->withIndependentTransaction(function (Connection $connection) use ($status): void {
                $fixture = $this->createIndependentFixture($connection);
                $versionNumber = $this->nextConfigurationVersion($connection, $fixture['assessment_type_id']);
                $id = $connection->table('question_bank_configurations')->insertGetId([
                    'assessment_type_id' => $fixture['assessment_type_id'],
                    'version_number' => $versionNumber,
                    'status' => $status,
                    'published_at' => $status === 'PUBLISHED' ? now() : null,
                    'created_by' => $fixture['user_id'],
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
                $this->assertGreaterThan(0, $id);
            });
        }

        foreach (['draft', 'ARCHIVED', ''] as $status) {
            $this->withIndependentTransaction(function (Connection $connection) use ($status): void {
                $fixture = $this->createIndependentFixture($connection);
                $versionNumber = $this->nextConfigurationVersion($connection, $fixture['assessment_type_id']);
                $identifier = 'invalid-status-'.$this->uniqueSuffix();
                $this->assertInsertRejected(
                    $connection,
                    'question_bank_configurations',
                    ['version_number' => $versionNumber],
                    'ck_qbc_status',
                    [
                        'assessment_type_id' => $fixture['assessment_type_id'],
                        'version_number' => $versionNumber,
                        'status' => $status,
                        'published_at' => null,
                        'created_by' => $fixture['user_id'],
                        'created_at' => now(),
                        'updated_at' => now(),
                    ],
                );
            });
        }

        $this->withIndependentTransaction(function (Connection $connection): void {
            $fixture = $this->createIndependentFixture($connection);
            $id = $connection->table('question_bank_configurations')->insertGetId([
                'assessment_type_id' => $fixture['assessment_type_id'],
                'version_number' => 1,
                'status' => 'DRAFT',
                'published_at' => null,
                'created_by' => $fixture['user_id'],
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            $this->assertUpdateRejected(
                $connection,
                'question_bank_configurations',
                'ck_qbc_status',
                $id,
                ['status' => 'draft'],
                ['status' => 'DRAFT'],
            );
        });
    }

    public function test_ck_qbci_required_and_order(): void
    {
        foreach ([0, 1] as $required) {
            $this->withIndependentTransaction(function (Connection $connection) use ($required): void {
                $fixture = $this->createIndependentFixture($connection);
                $question = $this->createQuestionAndVersion($connection, $fixture, 'TEXT');
                $configurationId = $this->createConfiguration($connection, $fixture);
                $id = $this->insertConfigurationItem(
                    $connection,
                    $configurationId,
                    $question,
                    null,
                    $required,
                    1,
                );
                $this->assertGreaterThan(0, $id);
            });
        }

        $this->withIndependentTransaction(function (Connection $connection): void {
            $fixture = $this->createIndependentFixture($connection);
            $question = $this->createQuestionAndVersion($connection, $fixture, 'TEXT');
            $configurationId = $this->createConfiguration($connection, $fixture);
            $this->assertInsertRejected(
                $connection,
                'question_bank_configuration_items',
                ['display_order' => 2],
                'ck_qbci_required',
                [
                    'configuration_id' => $configurationId,
                    'question_id' => $question['question_id'],
                    'question_version_id' => $question['version_id'],
                    'indicator_id' => null,
                    'is_required' => 2,
                    'display_order' => 2,
                    'created_at' => now(),
                    'updated_at' => now(),
                ],
            );
        });

        foreach ([0] as $order) {
            $this->withIndependentTransaction(function (Connection $connection) use ($order): void {
                $fixture = $this->createIndependentFixture($connection);
                $question = $this->createQuestionAndVersion($connection, $fixture, 'TEXT');
                $configurationId = $this->createConfiguration($connection, $fixture);
                $this->assertInsertRejected(
                    $connection,
                    'question_bank_configuration_items',
                    ['display_order' => $order],
                    'ck_qbci_order',
                    [
                        'configuration_id' => $configurationId,
                        'question_id' => $question['question_id'],
                        'question_version_id' => $question['version_id'],
                        'indicator_id' => null,
                        'is_required' => 1,
                        'display_order' => $order,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ],
                );
            });
        }

        foreach ([
            ['ck_qbci_required', ['is_required' => 2], ['is_required' => '1']],
            ['ck_qbci_order', ['display_order' => 0], ['display_order' => '1']],
        ] as [$constraint, $invalid, $before]) {
            $this->withIndependentTransaction(function (Connection $connection) use ($constraint, $invalid, $before): void {
                $fixture = $this->createIndependentFixture($connection);
                $question = $this->createQuestionAndVersion($connection, $fixture, 'TEXT');
                $configurationId = $this->createConfiguration($connection, $fixture);
                $id = $this->insertConfigurationItem(
                    $connection,
                    $configurationId,
                    $question,
                    null,
                    1,
                    1,
                );
                $this->assertUpdateRejected(
                    $connection,
                    'question_bank_configuration_items',
                    $constraint,
                    $id,
                    $invalid,
                    $before,
                );
            });
        }
    }

    public function test_ck_aqs_required_order_and_snapshot_shape(): void
    {
        $validScore = [
            'response_type' => 'SCORE',
            'question_min' => '1.00',
            'question_max' => '10.00',
            'indicator_mode' => 'valid',
        ];
        $this->withIndependentTransaction(function (Connection $connection) use ($validScore): void {
            $fixture = $this->createIndependentFixture($connection);
            $configurationId = $this->createConfiguration($connection, $fixture);
            $question = $this->createQuestionAndVersion($connection, $fixture, 'SCORE');
            $itemId = $this->insertConfigurationItem(
                $connection,
                $configurationId,
                $question,
                $fixture['indicator_id'],
                1,
                1,
            );
            $snapshotId = $this->insertSnapshot(
                $connection,
                $fixture,
                $configurationId,
                $itemId,
                $question,
                $validScore,
                1,
                1,
            );
            $this->assertGreaterThan(0, $snapshotId);
        });

        $this->withIndependentTransaction(function (Connection $connection): void {
            $fixture = $this->createIndependentFixture($connection);
            $configurationId = $this->createConfiguration($connection, $fixture);
            $question = $this->createQuestionAndVersion($connection, $fixture, 'TEXT');
            $itemId = $this->insertConfigurationItem(
                $connection,
                $configurationId,
                $question,
                null,
                0,
                1,
            );
            $snapshotId = $this->insertSnapshot(
                $connection,
                $fixture,
                $configurationId,
                $itemId,
                $question,
                [
                    'response_type' => 'TEXT',
                    'question_min' => null,
                    'question_max' => null,
                    'indicator_mode' => 'none',
                ],
                0,
                1,
            );
            $this->assertGreaterThan(0, $snapshotId);
        });

        $this->withIndependentTransaction(function (Connection $connection): void {
            $fixture = $this->createIndependentFixture($connection);
            $configurationId = $this->createConfiguration($connection, $fixture);
            $question = $this->createQuestionAndVersion($connection, $fixture, 'TEXT');
            $itemId = $this->insertConfigurationItem(
                $connection,
                $configurationId,
                $question,
                $fixture['indicator_id'],
                1,
                1,
            );
            $snapshotId = $this->insertSnapshot(
                $connection,
                $fixture,
                $configurationId,
                $itemId,
                $question,
                [
                    'response_type' => 'TEXT',
                    'question_min' => null,
                    'question_max' => null,
                    'indicator_mode' => 'valid',
                ],
                1,
                1,
            );
            $this->assertGreaterThan(0, $snapshotId);
        });

        foreach ([2, -1] as $required) {
            $this->withIndependentTransaction(function (Connection $connection) use ($required): void {
                $fixture = $this->createIndependentFixture($connection);
                $configurationId = $this->createConfiguration($connection, $fixture);
                $question = $this->createQuestionAndVersion($connection, $fixture, 'SCORE');
                $itemId = $this->insertConfigurationItem(
                    $connection,
                    $configurationId,
                    $question,
                    $fixture['indicator_id'],
                    1,
                    1,
                );
                $prompt = 'invalid-required-'.$this->uniqueSuffix();
                $this->assertInsertRejected(
                    $connection,
                    'assessment_question_snapshots',
                    ['prompt_snapshot' => $prompt],
                    'ck_aqs_required',
                    $this->snapshotRow(
                        $fixture,
                        $configurationId,
                        $itemId,
                        $question,
                        [
                            'response_type' => 'SCORE',
                            'question_min' => '1.00',
                            'question_max' => '10.00',
                            'indicator_mode' => 'valid',
                        ],
                        $required,
                        1,
                        $prompt,
                    ),
                );
            });
        }

        foreach ([0] as $order) {
            $this->withIndependentTransaction(function (Connection $connection) use ($order): void {
                $fixture = $this->createIndependentFixture($connection);
                $configurationId = $this->createConfiguration($connection, $fixture);
                $question = $this->createQuestionAndVersion($connection, $fixture, 'SCORE');
                $itemId = $this->insertConfigurationItem(
                    $connection,
                    $configurationId,
                    $question,
                    $fixture['indicator_id'],
                    1,
                    1,
                );
                $prompt = 'invalid-order-'.$this->uniqueSuffix();
                $this->assertInsertRejected(
                    $connection,
                    'assessment_question_snapshots',
                    ['prompt_snapshot' => $prompt],
                    'ck_aqs_order',
                    $this->snapshotRow(
                        $fixture,
                        $configurationId,
                        $itemId,
                        $question,
                        [
                            'response_type' => 'SCORE',
                            'question_min' => '1.00',
                            'question_max' => '10.00',
                            'indicator_mode' => 'valid',
                        ],
                        1,
                        $order,
                        $prompt,
                    ),
                );
            });
        }

        foreach ([
            ['SCORE', '-1.00', '10.00', 'valid'],
            ['SCORE', '0.00', '0.00', 'valid'],
            ['SCORE', '10.00', '1.00', 'valid'],
            ['SCORE', '1.00', '10.00', 'missing'],
            ['SCORE', '1.00', '10.00', 'invalid'],
            ['TEXT', '1.00', null, 'none'],
            ['TEXT', null, null, 'partial'],
            ['TEXT', null, null, 'invalid'],
        ] as [$responseType, $questionMin, $questionMax, $indicatorMode]) {
            $this->withIndependentTransaction(function (Connection $connection) use ($responseType, $questionMin, $questionMax, $indicatorMode): void {
                $fixture = $this->createIndependentFixture($connection);
                $configurationId = $this->createConfiguration($connection, $fixture);
                $question = $this->createQuestionAndVersion($connection, $fixture, $responseType);
                $indicatorId = in_array($indicatorMode, ['valid', 'invalid', 'partial'], true)
                    ? $fixture['indicator_id']
                    : ($indicatorMode === 'missing' ? null : null);
                $itemId = $this->insertConfigurationItem(
                    $connection,
                    $configurationId,
                    $question,
                    $indicatorId,
                    1,
                    1,
                );
                $prompt = 'invalid-snapshot-shape-'.$this->uniqueSuffix();
                $this->assertInsertRejected(
                    $connection,
                    'assessment_question_snapshots',
                    ['prompt_snapshot' => $prompt],
                    'ck_aqs_snapshot_shape',
                    $this->snapshotRow(
                        $fixture,
                        $configurationId,
                        $itemId,
                        $question,
                        [
                            'response_type' => $responseType,
                            'question_min' => $questionMin,
                            'question_max' => $questionMax,
                            'indicator_mode' => $indicatorMode,
                        ],
                        1,
                        1,
                        $prompt,
                    ),
                );
            });
        }

        foreach ([
            ['ck_aqs_required', ['is_required_snapshot' => 2], ['is_required_snapshot' => '1']],
            ['ck_aqs_order', ['display_order_snapshot' => 0], ['display_order_snapshot' => '1']],
            ['ck_aqs_snapshot_shape', ['question_scale_min_snapshot' => '-1.00'], ['question_scale_min_snapshot' => '1.00']],
        ] as [$constraint, $invalid, $before]) {
            $this->withIndependentTransaction(function (Connection $connection) use ($constraint, $invalid, $before): void {
                $fixture = $this->createIndependentFixture($connection);
                $configurationId = $this->createConfiguration($connection, $fixture);
                $question = $this->createQuestionAndVersion($connection, $fixture, 'SCORE');
                $itemId = $this->insertConfigurationItem(
                    $connection,
                    $configurationId,
                    $question,
                    $fixture['indicator_id'],
                    1,
                    1,
                );
                $id = $this->insertSnapshot(
                    $connection,
                    $fixture,
                    $configurationId,
                    $itemId,
                    $question,
                    [
                        'response_type' => 'SCORE',
                        'question_min' => '1.00',
                        'question_max' => '10.00',
                        'indicator_mode' => 'valid',
                    ],
                    1,
                    1,
                );
                $this->assertUpdateRejected(
                    $connection,
                    'assessment_question_snapshots',
                    $constraint,
                    $id,
                    $invalid,
                    $before,
                );
            });
        }
    }

    public function test_ck_aa_shape(): void
    {
        foreach ([['0.00', null], ['10.00', null]] as [$score, $text]) {
            $this->withIndependentTransaction(function (Connection $connection) use ($score, $text): void {
                $fixture = $this->createIndependentFixture($connection);
                $configurationId = $this->createConfiguration($connection, $fixture);
                $snapshot = $this->createAnswerSnapshot($connection, $fixture, $configurationId, 'SCORE');
                $id = $connection->table('assessment_answers')->insertGetId([
                    'snapshot_id' => $snapshot['snapshot_id'],
                    'response_type' => 'SCORE',
                    'score_value' => $score,
                    'text_value' => $text,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
                $this->assertGreaterThan(0, $id);
            });
        }

        $this->withIndependentTransaction(function (Connection $connection): void {
            $fixture = $this->createIndependentFixture($connection);
            $configurationId = $this->createConfiguration($connection, $fixture);
            $snapshot = $this->createAnswerSnapshot($connection, $fixture, $configurationId, 'TEXT');
            $id = $connection->table('assessment_answers')->insertGetId([
                'snapshot_id' => $snapshot['snapshot_id'],
                'response_type' => 'TEXT',
                'score_value' => null,
                'text_value' => 'Valid text',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            $this->assertGreaterThan(0, $id);
        });

        foreach ([
            ['SCORE', null, null],
            ['SCORE', '-0.01', null],
            ['SCORE', '1.00', 'Invalid text'],
            ['TEXT', null, null],
            ['TEXT', '1.00', null],
            ['TEXT', '1.00', 'Invalid score'],
        ] as [$responseType, $score, $text]) {
            $this->withIndependentTransaction(function (Connection $connection) use ($responseType, $score, $text): void {
                $fixture = $this->createIndependentFixture($connection);
                $configurationId = $this->createConfiguration($connection, $fixture);
                $snapshot = $this->createAnswerSnapshot($connection, $fixture, $configurationId, $responseType);
                $this->assertInsertRejected(
                    $connection,
                    'assessment_answers',
                    ['snapshot_id' => $snapshot['snapshot_id']],
                    'ck_aa_shape',
                    [
                        'snapshot_id' => $snapshot['snapshot_id'],
                        'response_type' => $responseType,
                        'score_value' => $score,
                        'text_value' => $text,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ],
                );
            });
        }

        $this->withIndependentTransaction(function (Connection $connection): void {
            $fixture = $this->createIndependentFixture($connection);
            $configurationId = $this->createConfiguration($connection, $fixture);
            $snapshot = $this->createAnswerSnapshot($connection, $fixture, $configurationId, 'SCORE');
            $id = $connection->table('assessment_answers')->insertGetId([
                'snapshot_id' => $snapshot['snapshot_id'],
                'response_type' => 'SCORE',
                'score_value' => '0.00',
                'text_value' => null,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            $this->assertUpdateRejected(
                $connection,
                'assessment_answers',
                'ck_aa_shape',
                $id,
                ['score_value' => '-1.00'],
                ['score_value' => '0.00'],
            );
        });

        $this->withIndependentTransaction(function (Connection $connection): void {
            $fixture = $this->createIndependentFixture($connection);
            $configurationId = $this->createConfiguration($connection, $fixture);
            $snapshot = $this->createAnswerSnapshot($connection, $fixture, $configurationId, 'TEXT');
            $id = $connection->table('assessment_answers')->insertGetId([
                'snapshot_id' => $snapshot['snapshot_id'],
                'response_type' => 'TEXT',
                'score_value' => null,
                'text_value' => 'Valid text',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            $this->assertUpdateRejected(
                $connection,
                'assessment_answers',
                'ck_aa_shape',
                $id,
                ['score_value' => '1.00'],
                ['score_value' => null],
            );
        });
    }

    private function assertIsolatedTarget(): void
    {
        if (app()->environment() !== 'testing') {
            throw new RuntimeException('Question Bank constraint tests require APP_ENV=testing.');
        }

        if (config('database.default') !== self::CONNECTION
            || DB::getDefaultConnection() !== self::CONNECTION) {
            throw new RuntimeException('Question Bank constraint tests require mysql_question_bank_testing as the default connection.');
        }

        $configuration = config('database.connections.'.self::CONNECTION);

        if (! is_array($configuration)
            || ($configuration['driver'] ?? null) !== 'mysql'
            || ($configuration['host'] ?? null) !== '127.0.0.1'
            || (string) ($configuration['port'] ?? '') !== '3306'
            || ($configuration['username'] ?? null) !== self::USERNAME
            || ($configuration['database'] ?? null) !== self::DATABASE
            || ($configuration['url'] ?? null) !== null
            || ($configuration['unix_socket'] ?? '') !== ''
            || (string) ($configuration['password'] ?? '') === '') {
            throw new RuntimeException('mysql_question_bank_testing does not match the fixed Question Bank testing target.');
        }

        try {
            $actual = DB::connection(self::CONNECTION)->selectOne(
                'SELECT DATABASE() AS selected_database, @@port AS server_port, CURRENT_USER() AS authenticated_user',
            );
        } catch (Throwable) {
            throw new RuntimeException('Unable to verify mysql_question_bank_testing. No fixture or DML was executed.');
        }

        $actualUsername = explode('@', (string) ($actual->authenticated_user ?? ''), 2)[0];

        if (($actual->selected_database ?? null) !== self::DATABASE
            || (int) ($actual->server_port ?? 0) !== 3306
            || $actualUsername !== self::USERNAME) {
            throw new RuntimeException('The actual MySQL connection is not lazismu_question_bank_testing.');
        }
    }

    private function assertSchemaMetadata(): void
    {
        $connection = DB::connection(self::CONNECTION);

        foreach (array_merge(self::PARENT_TABLES, self::QUESTION_BANK_TABLES) as $table) {
            $present = $connection->table('information_schema.TABLES')
                ->where('TABLE_SCHEMA', self::DATABASE)
                ->where('TABLE_NAME', $table)
                ->value('TABLE_NAME');

            if ($present !== $table) {
                throw new RuntimeException("Required test table [{$table}] is missing.");
            }
        }

        foreach (self::QUESTION_BANK_TABLES as $table) {
            $engine = $connection->table('information_schema.TABLES')
                ->where('TABLE_SCHEMA', self::DATABASE)
                ->where('TABLE_NAME', $table)
                ->value('ENGINE');

            if ($engine !== 'InnoDB') {
                throw new RuntimeException("Question Bank table [{$table}] must use InnoDB; found [{$engine}].");
            }
        }

        $constraints = $connection->table('information_schema.TABLE_CONSTRAINTS')
            ->where('CONSTRAINT_SCHEMA', self::DATABASE)
            ->where('CONSTRAINT_TYPE', 'CHECK')
            ->get(['CONSTRAINT_NAME', 'TABLE_NAME', 'ENFORCED'])
            ->keyBy('CONSTRAINT_NAME');

        foreach (self::CHECKS as $constraintName => $owner) {
            $constraint = $constraints->get($constraintName);
            if ($constraint === null) {
                throw new RuntimeException("Required CHECK constraint [{$constraintName}] is missing.");
            }
            if (($constraint->TABLE_NAME ?? null) !== $owner) {
                throw new RuntimeException("CHECK [{$constraintName}] belongs to the wrong table.");
            }
            if (strtoupper((string) ($constraint->ENFORCED ?? '')) !== 'YES') {
                throw new RuntimeException("CHECK [{$constraintName}] is not ENFORCED.");
            }
        }
    }

    private function withIndependentTransaction(callable $callback): void
    {
        $connection = DB::connection(self::CONNECTION);
        $connection->beginTransaction();

        try {
            $callback($connection);
        } catch (Throwable $exception) {
            if ($connection->transactionLevel() > 0) {
                $connection->rollBack();
            }
            throw $exception;
        }

        if ($connection->transactionLevel() > 0) {
            $connection->rollBack();
        }
    }

    private function assertInsertRejected(
        Connection $connection,
        string $table,
        array $identifier,
        string $constraintName,
        array $row,
    ): void {
        $before = $connection->table($table)->where($identifier)->count();
        $this->assertSame(0, $before, "Invalid insert fixture already exists in [{$table}].");
        $rejected = false;

        try {
            $connection->table($table)->insert($row);
        } catch (Throwable $exception) {
            $rejected = true;
            $nativeCode = $this->nativeDatabaseCode($exception);
            if ($nativeCode !== 3819) {
                throw new RuntimeException(
                    "Operation was rejected but not by MySQL CHECK [{$constraintName}]. Native code: {$nativeCode}.",
                    0,
                    $exception,
                );
            }
            $message = strtolower($exception->getMessage());
            if (! str_contains($message, strtolower($constraintName))) {
                throw new RuntimeException(
                    "MySQL CHECK 3819 did not identify expected constraint [{$constraintName}].",
                    0,
                    $exception,
                );
            }
        }

        if (! $rejected) {
            $this->fail("Expected CHECK constraint [{$constraintName}] to reject the insert.");
        }

        $after = $connection->table($table)->where($identifier)->count();
        $this->assertSame(0, $after, "Invalid INSERT left a row in [{$table}].");
    }

    private function assertUpdateRejected(
        Connection $connection,
        string $table,
        string $constraintName,
        int $id,
        array $invalidValues,
        array $expectedBefore,
    ): void {
        $before = $connection->table($table)->where('id', $id)->first();
        $this->assertNotNull($before);

        foreach ($expectedBefore as $column => $expected) {
            $actual = $before->{$column};
            $this->assertEquals($expected, $actual, "Row changed before invalid UPDATE for [{$table}.{$column}].");
        }
        $rejected = false;

        try {
            $connection->table($table)->where('id', $id)->update($invalidValues);
        } catch (Throwable $exception) {
            $rejected = true;
            $nativeCode = $this->nativeDatabaseCode($exception);
            if ($nativeCode !== 3819) {
                throw new RuntimeException(
                    "Operation was rejected but not by MySQL CHECK [{$constraintName}]. Native code: {$nativeCode}.",
                    0,
                    $exception,
                );
            }
            $message = strtolower($exception->getMessage());
            if (! str_contains($message, strtolower($constraintName))) {
                throw new RuntimeException(
                    "MySQL CHECK 3819 did not identify expected constraint [{$constraintName}].",
                    0,
                    $exception,
                );
            }
        }

        if (! $rejected) {
            $this->fail("Expected CHECK constraint [{$constraintName}] to reject the update.");
        }

        $after = $connection->table($table)->where('id', $id)->first();
        $this->assertNotNull($after);
        foreach ($expectedBefore as $column => $expected) {
            $this->assertEquals($expected, $after->{$column}, "Invalid UPDATE changed [{$table}.{$column}].");
        }
    }

    private function nativeDatabaseCode(Throwable $exception): ?int
    {
        $seen = [];
        $current = $exception;

        while ($current !== null) {
            $objectId = spl_object_id($current);
            if (isset($seen[$objectId])) {
                break;
            }
            $seen[$objectId] = true;

            if ($current instanceof QueryException || $current instanceof PDOException) {
                $errorInfo = $current->errorInfo ?? null;
                $nativeCode = (int) ($errorInfo[1] ?? $current->getCode() ?? 0);
                if ($nativeCode !== 0) {
                    return $nativeCode;
                }
            }

            $current = $current->getPrevious();
        }

        return null;
    }

    private function uniqueSuffix(): string
    {
        return bin2hex(random_bytes(8));
    }

    private function createIndependentFixture(Connection $connection): array
    {
        $suffix = $this->uniqueSuffix();

        $roleId = $connection->table('roles')->insertGetId([
            'name' => 'qb-'.$suffix,
            'display_name' => 'QB '.$suffix,
            'description' => 'Question Bank constraint fixture',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $divisionId = $connection->table('divisions')->insertGetId([
            'code' => 'QB-'.$suffix,
            'name' => 'QB Division '.$suffix,
            'description' => 'Question Bank constraint fixture',
            'is_active' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $userId = $connection->table('users')->insertGetId([
            'role_id' => $roleId,
            'username' => 'qb-'.$suffix,
            'password' => 'fixture-only',
            'name' => 'QB Fixture '.$suffix,
            'email' => 'qb-'.$suffix.'@example.test',
            'division_id' => $divisionId,
            'avatar' => null,
            'is_active' => 1,
            'last_login_at' => null,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $employeeId = $connection->table('employees')->insertGetId([
            'employee_code' => 'QB-'.$suffix,
            'name' => 'QB Employee '.$suffix,
            'position' => 'Fixture',
            'division_id' => $divisionId,
            'status' => 'Calon Karyawan',
            'start_date' => '2026-01-01',
            'phone' => null,
            'email' => 'employee-'.$suffix.'@example.test',
            'education' => null,
            'gender' => null,
            'notes' => null,
            'created_by' => $userId,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $assessmentTypeId = $connection->table('assessment_types')->insertGetId([
            'code' => 'QB-'.$suffix,
            'name' => 'QB Type '.$suffix,
            'description' => 'Question Bank constraint fixture',
            'is_active' => 1,
            'created_at' => now(),
        ]);

        $indicatorId = $connection->table('indicators')->insertGetId([
            'indicator_code' => 'QB-'.$suffix,
            'assessment_type_id' => $assessmentTypeId,
            'name' => 'QB Indicator '.$suffix,
            'description' => 'Question Bank constraint fixture',
            'weight' => '25.00',
            'scale_min' => '0.00',
            'scale_max' => '100.00',
            'display_order' => 1,
            'is_active' => 1,
            'created_by' => $userId,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $assessmentId = $connection->table('assessments')->insertGetId([
            'assessment_code' => 'QB-ASM-'.$suffix,
            'employee_id' => $employeeId,
            'assessment_type_id' => $assessmentTypeId,
            'assessment_period_id' => null,
            'status' => 'DRAFT',
            'created_by' => $userId,
            'created_at' => now(),
            'submitted_at' => null,
            'completed_at' => null,
            'total_score' => '0.00',
            'average_score' => '0.00',
            'score_percentage' => '0.00',
            'final_result' => null,
            'updated_at' => now(),
        ]);

        return [
            'user_id' => (int) $userId,
            'assessment_type_id' => (int) $assessmentTypeId,
            'indicator_id' => (int) $indicatorId,
            'assessment_id' => (int) $assessmentId,
        ];
    }

    private function insertQuestion(Connection $connection, int $userId, string $label): int
    {
        return (int) $connection->table('questions')->insertGetId([
            'archived_at' => null,
            'created_by' => $userId,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function createQuestionAndVersion(
        Connection $connection,
        array $fixture,
        string $responseType,
    ): array {
        $questionId = $this->insertQuestion($connection, $fixture['user_id'], $responseType);
        $versionId = $connection->table('question_versions')->insertGetId([
            'question_id' => $questionId,
            'version_number' => 1,
            'prompt' => 'Fixture '.$responseType.' '.$this->uniqueSuffix(),
            'response_type' => $responseType,
            'scale_min' => $responseType === 'SCORE' ? '1.00' : null,
            'scale_max' => $responseType === 'SCORE' ? '10.00' : null,
            'created_by' => $fixture['user_id'],
            'created_at' => now(),
        ]);

        return [
            'question_id' => (int) $questionId,
            'version_id' => (int) $versionId,
        ];
    }

    private function nextConfigurationVersion(Connection $connection, int $assessmentTypeId): int
    {
        $max = (int) ($connection->table('question_bank_configurations')
            ->where('assessment_type_id', $assessmentTypeId)
            ->max('version_number') ?? 0);
        return $max + 1;
    }

    private function createConfiguration(Connection $connection, array $fixture): int
    {
        return (int) $connection->table('question_bank_configurations')->insertGetId([
            'assessment_type_id' => $fixture['assessment_type_id'],
            'version_number' => $this->nextConfigurationVersion($connection, $fixture['assessment_type_id']),
            'status' => 'DRAFT',
            'published_at' => null,
            'created_by' => $fixture['user_id'],
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function insertConfigurationItem(
        Connection $connection,
        int $configurationId,
        array $question,
        ?int $indicatorId,
        int $required,
        int $displayOrder,
    ): int {
        return (int) $connection->table('question_bank_configuration_items')->insertGetId([
            'configuration_id' => $configurationId,
            'question_id' => $question['question_id'],
            'question_version_id' => $question['version_id'],
            'indicator_id' => $indicatorId,
            'is_required' => $required,
            'display_order' => $displayOrder,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function snapshotRow(
        array $fixture,
        int $configurationId,
        int $itemId,
        array $question,
        array $shape,
        int $required,
        int $displayOrder,
        string $prompt,
    ): array {
        $responseType = $shape['response_type'];
        $mode = $shape['indicator_mode'];

        $indicatorId = null;
        $indicatorCode = null;
        $indicatorName = null;
        $indicatorScaleMin = null;
        $indicatorScaleMax = null;
        $indicatorWeight = null;

        if (in_array($mode, ['valid', 'partial', 'invalid'], true)) {
            $indicatorId = $fixture['indicator_id'];
            $indicatorCode = $mode === 'partial' ? null : 'QB-FIXTURE';
            $indicatorName = $mode === 'partial' ? null : 'Fixture Indicator';
            $indicatorScaleMin = $mode === 'invalid' ? '100.00' : '0.00';
            $indicatorScaleMax = $mode === 'invalid' ? '100.00' : '100.00';
            $indicatorWeight = '25.00';
        } elseif ($mode === 'missing') {
            $indicatorId = null;
        }

        return [
            'assessment_id' => $fixture['assessment_id'],
            'configuration_id' => $configurationId,
            'configuration_item_id' => $itemId,
            'question_version_id' => $question['version_id'],
            'prompt_snapshot' => $prompt,
            'response_type_snapshot' => $responseType,
            'is_required_snapshot' => $required,
            'display_order_snapshot' => $displayOrder,
            'question_scale_min_snapshot' => $shape['question_min'],
            'question_scale_max_snapshot' => $shape['question_max'],
            'indicator_id' => $indicatorId,
            'indicator_code_snapshot' => $indicatorCode,
            'indicator_name_snapshot' => $indicatorName,
            'indicator_scale_min_snapshot' => $indicatorScaleMin,
            'indicator_scale_max_snapshot' => $indicatorScaleMax,
            'indicator_weight_snapshot' => $indicatorWeight,
            'created_at' => now(),
        ];
    }

    private function insertSnapshot(
        Connection $connection,
        array $fixture,
        int $configurationId,
        int $itemId,
        array $question,
        array $shape,
        int $required,
        int $displayOrder,
    ): int {
        $row = $this->snapshotRow(
            $fixture,
            $configurationId,
            $itemId,
            $question,
            $shape,
            $required,
            $displayOrder,
            'Snapshot '.$this->uniqueSuffix(),
        );

        return (int) $connection->table('assessment_question_snapshots')->insertGetId($row);
    }

    private function createAnswerSnapshot(
        Connection $connection,
        array $fixture,
        int $configurationId,
        string $responseType,
    ): array {
        $question = $this->createQuestionAndVersion($connection, $fixture, $responseType);
        $indicatorId = $responseType === 'SCORE' ? $fixture['indicator_id'] : null;
        $itemId = $this->insertConfigurationItem(
            $connection,
            $configurationId,
            $question,
            $indicatorId,
            1,
            1,
        );
        $snapshotId = $this->insertSnapshot(
            $connection,
            $fixture,
            $configurationId,
            $itemId,
            $question,
            [
                'response_type' => $responseType,
                'question_min' => $responseType === 'SCORE' ? '0.00' : null,
                'question_max' => $responseType === 'SCORE' ? '10.00' : null,
                'indicator_mode' => $responseType === 'SCORE' ? 'valid' : 'none',
            ],
            1,
            1,
        );

        return ['snapshot_id' => $snapshotId];
    }
}

