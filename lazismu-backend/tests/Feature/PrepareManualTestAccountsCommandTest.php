<?php

namespace Tests\Feature;

use App\Services\Testing\ManualTestAccountProvisioner;
use DomainException;
use Illuminate\Database\Connection;
use Illuminate\Database\QueryException;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Mockery;
use Tests\TestCase;

class PrepareManualTestAccountsCommandTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        $this->app['env'] = 'testing';
        config([
            'app.env' => 'testing',
            'database.default' => 'mysql_testing',
            'database.connections.mysql_testing' => [
                'driver' => 'sqlite',
                'database' => ':memory:',
                'prefix' => '',
                'foreign_key_constraints' => true,
            ],
        ]);
    }

    public function test_it_refuses_to_run_outside_the_testing_environment_without_opening_a_connection(): void
    {
        $this->app['env'] = 'local';
        DB::shouldReceive('connection')->never();

        $this->artisan('testing:prepare-accounts')
            ->expectsOutput('Refusing to prepare accounts outside the testing environment.')
            ->assertExitCode(1);
    }

    public function test_it_refuses_a_default_connection_other_than_mysql_testing(): void
    {
        config(['database.default' => 'mysql']);
        DB::shouldReceive('connection')->never();

        $this->artisan('testing:prepare-accounts')
            ->expectsOutput('Refusing to prepare accounts unless mysql_testing is the default connection.')
            ->assertExitCode(1);
    }

    public function test_it_refuses_an_unapproved_configured_database_before_connecting(): void
    {
        config([
            'database.connections.mysql_testing' => $this->mysqlTestingConfig(['database' => 'unexpected_database']),
        ]);
        DB::shouldReceive('connection')->never();

        $this->artisan('testing:prepare-accounts')
            ->expectsOutput('Refusing to prepare accounts because mysql_testing does not match the approved local testing target.')
            ->assertExitCode(1);
    }

    public function test_it_refuses_read_and_write_connection_overrides_before_connecting(): void
    {
        DB::shouldReceive('connection')->never();

        foreach ([
            ['read' => ['host' => '192.0.2.10']],
            ['write' => ['host' => '192.0.2.10']],
        ] as $override) {
            config(['database.connections.mysql_testing' => $this->mysqlTestingConfig($override)]);

            $this->artisan('testing:prepare-accounts')
                ->expectsOutput('Refusing to prepare accounts because mysql_testing does not match the approved local testing target.')
                ->assertExitCode(1);
        }
    }

    public function test_it_refuses_unapproved_mysql_testing_connection_settings_before_connecting(): void
    {
        DB::shouldReceive('connection')->never();

        foreach ([
            ['driver' => 'sqlite'],
            ['host' => '192.0.2.10'],
            ['port' => '3307'],
            ['username' => 'unexpected_user'],
            ['url' => 'mysql://127.0.0.1:3306/lazismu_assessment_testing'],
            ['unix_socket' => 'unexpected_socket'],
            ['password' => ''],
        ] as $invalidSetting) {
            config(['database.connections.mysql_testing' => $this->mysqlTestingConfig($invalidSetting)]);

            $this->artisan('testing:prepare-accounts')
                ->expectsOutput('Refusing to prepare accounts because mysql_testing does not match the approved local testing target.')
                ->assertExitCode(1);
        }
    }

    public function test_it_refuses_when_the_actual_database_does_not_match_the_testing_target(): void
    {
        config([
            'database.connections.mysql_testing' => $this->mysqlTestingConfig(),
        ]);
        $connection = $this->mockWriteTargetConnection([
            'selected_database' => 'wrong_database',
            'server_port' => 3306,
            'server_hostname' => 'LAPTOP-P5BFOQNS',
            'server_uuid' => '9af7701b-d1aa-11f0-af0b-0a0027000004',
            'authenticated_user' => 'lazismu_test_user@localhost',
            'connection_status' => '127.0.0.1 via TCP/IP',
        ]);
        DB::shouldReceive('connection')
            ->once()
            ->with('mysql_testing')
            ->andReturn($connection);

        $this->artisan('testing:prepare-accounts')
            ->expectsOutput('The actual database connection is not the approved testing target. No accounts were changed.')
            ->assertExitCode(1);
    }

    public function test_it_checks_the_approved_target_using_the_write_connection(): void
    {
        $connection = $this->mockWriteTargetConnection([
            'selected_database' => 'lazismu_assessment_testing',
            'server_port' => 3306,
            'server_hostname' => 'LAPTOP-P5BFOQNS',
            'server_uuid' => '9af7701b-d1aa-11f0-af0b-0a0027000004',
            'authenticated_user' => 'lazismu_test_user@localhost',
            'connection_status' => '127.0.0.1 via TCP/IP',
        ], 2);

        app(ManualTestAccountProvisioner::class)->assertTestingWriteTarget($connection);
    }

    public function test_it_rejects_a_non_local_write_endpoint_or_server_hostname(): void
    {
        foreach ([
            [
                'selected_database' => 'lazismu_assessment_testing',
                'server_port' => 3306,
                'server_hostname' => 'unexpected-host',
                'server_uuid' => '9af7701b-d1aa-11f0-af0b-0a0027000004',
                'authenticated_user' => 'lazismu_test_user@localhost',
                'connection_status' => '127.0.0.1 via TCP/IP',
            ],
            [
                'selected_database' => 'lazismu_assessment_testing',
                'server_port' => 3306,
                'server_hostname' => 'LAPTOP-P5BFOQNS',
                'server_uuid' => 'wrong-server-uuid',
                'authenticated_user' => 'lazismu_test_user@localhost',
                'connection_status' => '127.0.0.1 via TCP/IP',
            ],
            [
                'selected_database' => 'lazismu_assessment_testing',
                'server_port' => 3307,
                'server_hostname' => 'LAPTOP-P5BFOQNS',
                'server_uuid' => '9af7701b-d1aa-11f0-af0b-0a0027000004',
                'authenticated_user' => 'lazismu_test_user@localhost',
                'connection_status' => '127.0.0.1 via TCP/IP',
            ],
            [
                'selected_database' => 'lazismu_assessment_testing',
                'server_port' => 3306,
                'server_hostname' => 'LAPTOP-P5BFOQNS',
                'server_uuid' => '9af7701b-d1aa-11f0-af0b-0a0027000004',
                'authenticated_user' => 'lazismu_test_user@localhost',
                'connection_status' => '192.0.2.15 via TCP/IP',
            ],
            [
                'selected_database' => 'lazismu_assessment_testing',
                'server_port' => 3306,
                'server_hostname' => 'LAPTOP-P5BFOQNS',
                'server_uuid' => '9af7701b-d1aa-11f0-af0b-0a0027000004',
                'authenticated_user' => 'wrong_user@localhost',
                'connection_status' => '127.0.0.1 via TCP/IP',
            ],
        ] as $target) {
            $this->assertWriteTargetIsRejected($target);
        }
    }

    public function test_it_rejects_a_database_name_mismatch(): void
    {
        $this->assertWriteTargetIsRejected([
            'selected_database' => 'lazismu_assessment',
            'server_port' => 3306,
            'server_hostname' => 'LAPTOP-P5BFOQNS',
            'server_uuid' => '9af7701b-d1aa-11f0-af0b-0a0027000004',
            'authenticated_user' => 'lazismu_test_user@localhost',
            'connection_status' => '127.0.0.1 via TCP/IP',
        ]);
    }

    public function test_it_creates_roles_accounts_and_only_assigns_the_test_division_to_kadiv(): void
    {
        $connection = $this->createTestingSchema();
        $passwords = $this->passwords();
        $provisioner = Mockery::mock(ManualTestAccountProvisioner::class)->makePartial();
        $provisioner->shouldReceive('assertTestingWriteTarget')
            ->twice()
            ->with($connection);

        $provisioner->prepare($connection, $passwords);

        $this->assertSame(3, $connection->table('roles')->count());
        $this->assertSame(3, $connection->table('users')->count());
        $this->assertSame(1, $connection->table('divisions')->count());

        foreach (ManualTestAccountProvisioner::ROLES as $role => $account) {
            $user = $connection->table('users')->where('username', $account['username'])->first();

            $this->assertNotNull($user);
            $this->assertSame($account['email'], $user->email);
            $this->assertSame(1, (int) $user->is_active);
            $this->assertSame($role, $connection->table('roles')->where('id', $user->role_id)->value('name'));
            $this->assertTrue(Hash::check($passwords[$role], $user->password));

            if ($role === 'kadiv') {
                $division = $connection->table('divisions')->where('id', $user->division_id)->first();
                $this->assertNotNull($division);
                $this->assertSame('LAZISMU-QA', $division->code);
                $this->assertSame('Divisi Testing Lazismu', $division->name);
            } else {
                $this->assertNull($user->division_id);
            }
        }
    }

    public function test_it_does_not_overwrite_a_conflicting_existing_account(): void
    {
        $connection = $this->createTestingSchema();
        $connection->table('roles')->insert([
            'name' => 'sda',
            'display_name' => 'Original role',
        ]);
        $connection->table('users')->insert([
            'role_id' => 1,
            'username' => 'qa-sda',
            'password' => 'unchanged',
            'name' => 'Existing account',
            'email' => 'existing@example.test',
            'division_id' => null,
            'is_active' => false,
        ]);
        $provisioner = Mockery::mock(ManualTestAccountProvisioner::class)->makePartial();
        $provisioner->shouldReceive('assertTestingWriteTarget')
            ->twice()
            ->with($connection);

        try {
            $provisioner->prepare($connection, $this->passwords());
            $this->fail('Expected a conflict for a reserved testing username.');
        } catch (DomainException $exception) {
            $this->assertStringContainsString('already in use', $exception->getMessage());
        }

        $this->assertSame(1, $connection->table('users')->count());
        $this->assertSame('unchanged', $connection->table('users')->value('password'));
        $this->assertSame('Original role', $connection->table('roles')->value('display_name'));
    }

    public function test_it_refuses_an_email_already_used_by_another_account(): void
    {
        $connection = $this->createTestingSchema();
        $connection->table('roles')->insert([
            'name' => 'manager',
            'display_name' => 'Manager',
        ]);
        $connection->table('users')->insert([
            'role_id' => 1,
            'username' => 'unrelated-account',
            'password' => 'unchanged',
            'name' => 'Existing account',
            'email' => 'qa-manager@example.test',
            'division_id' => null,
            'is_active' => true,
        ]);

        $provisioner = Mockery::mock(ManualTestAccountProvisioner::class)->makePartial();
        $provisioner->shouldReceive('assertTestingWriteTarget')
            ->twice()
            ->with($connection);

        try {
            $provisioner->prepare($connection, $this->passwords());
            $this->fail('Expected a conflict for a reserved testing email.');
        } catch (DomainException $exception) {
            $this->assertStringContainsString('already in use', $exception->getMessage());
        }
    }

    public function test_it_rolls_back_all_changes_when_account_creation_fails(): void
    {
        $connection = $this->createTestingSchema();
        $connection->unprepared(
            "CREATE TRIGGER reject_test_manager BEFORE INSERT ON users WHEN NEW.username = 'qa-manager' BEGIN SELECT RAISE(ABORT, 'fixture failure'); END",
        );
        $provisioner = Mockery::mock(ManualTestAccountProvisioner::class)->makePartial();
        $provisioner->shouldReceive('assertTestingWriteTarget')
            ->twice()
            ->with($connection);

        try {
            $provisioner->prepare($connection, $this->passwords());
            $this->fail('Expected the fixture trigger to abort the transaction.');
        } catch (QueryException) {
            $this->assertSame(0, $connection->table('users')->count());
            $this->assertSame(0, $connection->table('roles')->count());
            $this->assertSame(0, $connection->table('divisions')->count());
        }
    }

    public function test_it_rolls_back_when_the_in_transaction_target_recheck_fails(): void
    {
        $connection = $this->createTestingSchema();
        $insertQueries = [];
        $this->trackInsertQueries($connection, $insertQueries);
        $provisioner = Mockery::mock(ManualTestAccountProvisioner::class)->makePartial();
        $provisioner->shouldReceive('assertTestingWriteTarget')
            ->once()
            ->with($connection);
        $provisioner->shouldReceive('assertTestingWriteTarget')
            ->once()
            ->with($connection)
            ->andThrow(new DomainException('The effective write connection is not the approved testing target.'));
        $provisioner->shouldReceive('assertCanPrepare')->never();

        try {
            $provisioner->prepare($connection, $this->passwords());
            $this->fail('Expected the in-transaction target recheck to fail.');
        } catch (DomainException $exception) {
            $this->assertStringContainsString('effective write connection', $exception->getMessage());
        }

        $this->assertSame(0, $connection->table('users')->count());
        $this->assertSame(0, $connection->table('roles')->count());
        $this->assertSame(0, $connection->table('divisions')->count());
        $this->assertSame([], $insertQueries, 'No INSERT statement may be attempted before the in-transaction identity check succeeds.');
    }

    public function test_it_performs_no_writes_when_the_initial_target_check_fails(): void
    {
        $connection = $this->createTestingSchema();
        $insertQueries = [];
        $this->trackInsertQueries($connection, $insertQueries);
        $provisioner = Mockery::mock(ManualTestAccountProvisioner::class)->makePartial();
        $provisioner->shouldReceive('assertTestingWriteTarget')
            ->once()
            ->with($connection)
            ->andThrow(new DomainException('The effective write connection is not the approved testing target.'));
        $provisioner->shouldReceive('assertCanPrepare')->never();

        try {
            $provisioner->prepare($connection, $this->passwords());
            $this->fail('Expected the initial target check to fail.');
        } catch (DomainException $exception) {
            $this->assertStringContainsString('effective write connection', $exception->getMessage());
        }

        $this->assertSame(0, $connection->table('users')->count());
        $this->assertSame(0, $connection->table('roles')->count());
        $this->assertSame(0, $connection->table('divisions')->count());
        $this->assertSame([], $insertQueries, 'No INSERT statement may be attempted when the initial identity check fails.');
    }

    /**
     * @param  list<string>  $insertQueries
     */
    private function trackInsertQueries(Connection $connection, array &$insertQueries): void
    {
        $connection->beforeExecuting(function (string $query) use (&$insertQueries): void {
            if (preg_match('/^\s*insert\s+into\b/i', $query) === 1) {
                $insertQueries[] = $query;
            }
        });
    }

    /**
     * @param  array{selected_database: string, server_port: int, server_hostname: string, server_uuid: string, authenticated_user: string, connection_status: string}  $target
     */
    private function mockWriteTargetConnection(array $target, int $pdoCalls = 1): Connection
    {
        $connection = Mockery::mock(Connection::class);
        $writePdo = Mockery::mock(\PDO::class);
        $writePdo->shouldReceive('getAttribute')
            ->once()
            ->with(\PDO::ATTR_CONNECTION_STATUS)
            ->andReturn($target['connection_status']);
        $connection->shouldReceive('getConfig')
            ->once()
            ->andReturn($this->mysqlTestingConfig());
        $connection->shouldReceive('getPdo')->times($pdoCalls)->andReturn($writePdo);
        $connection->shouldReceive('getDriverName')->once()->andReturn('mysql');
        $connection->shouldReceive('selectOne')
            ->once()
            ->with(
                'SELECT DATABASE() AS selected_database, @@port AS server_port, @@hostname AS server_hostname, @@server_uuid AS server_uuid, CURRENT_USER() AS authenticated_user',
                [],
                false,
            )
            ->andReturn((object) [
                'selected_database' => $target['selected_database'],
                'server_port' => $target['server_port'],
                'server_hostname' => $target['server_hostname'],
                'server_uuid' => $target['server_uuid'],
                'authenticated_user' => $target['authenticated_user'],
            ]);

        return $connection;
    }

    /**
     * @param  array{selected_database: string, server_port: int, server_hostname: string, server_uuid: string, authenticated_user: string, connection_status: string}  $target
     */
    private function assertWriteTargetIsRejected(array $target): void
    {
        try {
            app(ManualTestAccountProvisioner::class)
                ->assertTestingWriteTarget($this->mockWriteTargetConnection($target));
            $this->fail('Expected the write target to be rejected.');
        } catch (DomainException $exception) {
            $this->assertStringContainsString('effective write connection', $exception->getMessage());
        }
    }

    private function createTestingSchema(): Connection
    {
        $connection = DB::connection('mysql_testing');

        Schema::connection('mysql_testing')->create('roles', function (Blueprint $table): void {
            $table->id();
            $table->string('name')->unique();
            $table->string('display_name');
        });

        Schema::connection('mysql_testing')->create('divisions', function (Blueprint $table): void {
            $table->id();
            $table->string('code')->unique();
            $table->string('name')->unique();
            $table->boolean('is_active')->nullable()->default(true);
        });

        Schema::connection('mysql_testing')->create('users', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('role_id')->constrained();
            $table->string('username')->unique();
            $table->string('password');
            $table->string('name');
            $table->string('email')->nullable();
            $table->foreignId('division_id')->nullable()->constrained()->nullOnDelete();
            $table->boolean('is_active')->nullable()->default(true);
        });

        return $connection;
    }

    /**
     * @return array<string, mixed>
     */
    private function mysqlTestingConfig(array $overrides = []): array
    {
        return array_merge([
            'driver' => 'mysql',
            'database' => 'lazismu_assessment_testing',
            'host' => '127.0.0.1',
            'port' => '3306',
            'username' => 'lazismu_test_user',
            'password' => bin2hex(random_bytes(24)),
            'url' => null,
            'unix_socket' => '',
        ], $overrides);
    }

    /**
     * @return array<string, string>
     */
    private function passwords(): array
    {
        return [
            'sda' => bin2hex(random_bytes(16)),
            'kadiv' => bin2hex(random_bytes(16)),
            'manager' => bin2hex(random_bytes(16)),
        ];
    }
}
