<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Schema;
use RuntimeException;
use Symfony\Component\Process\Process;
use Tests\TestCase;

class MySqlPasswordResetConcurrencyTest extends TestCase
{
    private const DATABASE = 'lazismu_assessment_testing';

    private const USERNAME = 'lazismu_test_user';

    private array $fixtureEmails = [];

    /**
     * @var list<Process>
     */
    private array $workers = [];

    private string $barrierDirectory;

    private bool $safeToClean = false;

    protected function setUp(): void
    {
        parent::setUp();

        $this->assertIsolatedMySqlTarget();
        $this->assertFixtureTables();

        $this->barrierDirectory = sys_get_temp_dir().DIRECTORY_SEPARATOR.'lazismu-mysql-reset-'.bin2hex(random_bytes(12));

        if (! mkdir($this->barrierDirectory, 0700)) {
            throw new RuntimeException('Unable to create the private concurrency test barrier directory.');
        }

        $this->safeToClean = true;
    }

    protected function tearDown(): void
    {
        $cleanupFailure = null;

        foreach ($this->workers as $worker) {
            try {
                $this->stopWorker($worker);
            } catch (\Throwable $exception) {
                $cleanupFailure ??= $exception;
            }
        }

        if ($this->safeToClean && $this->fixtureEmails !== []) {
            try {
                DB::connection('mysql_testing')
                    ->table('password_reset_tokens')
                    ->whereIn('email', $this->fixtureEmails)
                    ->delete();
            } catch (\Throwable $exception) {
                $cleanupFailure ??= $exception;
            }

            try {
                DB::connection('mysql_testing')
                    ->table('users')
                    ->whereIn('email', $this->fixtureEmails)
                    ->delete();
            } catch (\Throwable $exception) {
                $cleanupFailure ??= $exception;
            }
        }

        try {
            $this->removeBarrierDirectory();
        } catch (\Throwable $exception) {
            $cleanupFailure ??= $exception;
        } finally {
            parent::tearDown();
        }

        if ($cleanupFailure !== null) {
            throw new RuntimeException(
                'One or more MySQL concurrency test resources could not be cleaned up.',
                previous: $cleanupFailure,
            );
        }
    }

    public function test_concurrent_forgot_requests_keep_the_successful_token(): void
    {
        $user = $this->createFixtureUser();
        $holder = null;
        $contender = null;

        try {
            $holder = $this->startWorker('forgot-holder', 'forgot-block', $user->email);
            $contender = $this->startWorker('forgot-contender', 'forgot-normal', $user->email);
            $this->startContenderAfterHolderLocks(
                $holder,
                $contender,
                'forgot-holder-mail-entered',
                $user->email,
                (string) $user->getKey(),
            );
            $this->signal('forgot-holder-release-mail');

            $holderResult = $this->finishWorker($holder);
            $contenderResult = $this->finishWorker($contender);
        } finally {
            $this->signal('forgot-holder-release-mail');
            $this->stopWorker($holder);
            $this->stopWorker($contender);
        }

        $this->assertSame(200, $holderResult['status']);
        $this->assertSame(200, $contenderResult['status']);
        $this->assertIsString($holderResult['token']);
        $this->assertTrue(Password::broker()->tokenExists($user, $holderResult['token']));
        $this->assertSame(1, DB::table('password_reset_tokens')->where('email', $user->email)->count());
    }

    public function test_forgot_request_after_a_failed_delivery_can_create_a_valid_token(): void
    {
        $user = $this->createFixtureUser();
        $failingHolder = null;
        $contender = null;

        try {
            $failingHolder = $this->startWorker('forgot-failing-holder', 'forgot-fail-block', $user->email);
            $contender = $this->startWorker('forgot-after-failure', 'forgot-normal', $user->email);
            $this->startContenderAfterHolderLocks(
                $failingHolder,
                $contender,
                'forgot-failing-holder-mail-entered',
                $user->email,
                (string) $user->getKey(),
            );
            $this->signal('forgot-failing-holder-release-mail');

            $failureResult = $this->finishWorker($failingHolder);
            $successResult = $this->finishWorker($contender);
        } finally {
            $this->signal('forgot-failing-holder-release-mail');
            $this->stopWorker($failingHolder);
            $this->stopWorker($contender);
        }

        $this->assertSame(200, $failureResult['status']);
        $this->assertSame(200, $successResult['status']);
        $this->assertIsString($failureResult['token']);
        $this->assertIsString($successResult['token']);
        $this->assertFalse(Password::broker()->tokenExists($user, $failureResult['token']));
        $this->assertTrue(Password::broker()->tokenExists($user, $successResult['token']));
        $this->assertSame(1, DB::table('password_reset_tokens')->where('email', $user->email)->count());
    }

    public function test_only_one_parallel_reset_request_can_consume_a_token(): void
    {
        $user = $this->createFixtureUser();
        $token = Password::broker()->createToken($user);
        $holder = null;
        $contender = null;

        try {
            $holder = $this->startWorker(
                'reset-holder',
                'reset-block',
                $user->email,
                'mysql-reset-password-one',
                $token,
            );
            $contender = $this->startWorker(
                'reset-contender',
                'reset-normal',
                $user->email,
                'mysql-reset-password-two',
                $token,
            );
            $this->startContenderAfterHolderLocks(
                $holder,
                $contender,
                'reset-holder-event-entered',
                $user->email,
                (string) $user->getKey(),
            );
            $this->signal('reset-holder-release-event');

            $holderResult = $this->finishWorker($holder);
            $contenderResult = $this->finishWorker($contender);
        } finally {
            $this->signal('reset-holder-release-event');
            $this->stopWorker($holder);
            $this->stopWorker($contender);
        }

        $this->assertSame(200, $holderResult['status']);
        $this->assertSame(422, $contenderResult['status']);
        $this->assertTrue(Hash::check('mysql-reset-password-one', $user->fresh()->password));
        $this->assertFalse(Hash::check('mysql-reset-password-two', $user->fresh()->password));
        $this->assertFalse(Password::broker()->tokenExists($user, $token));
        $this->assertSame(0, DB::table('password_reset_tokens')->where('email', $user->email)->count());
    }

    private function assertIsolatedMySqlTarget(): void
    {
        if (env('MYSQL_CONCURRENCY_TESTS_ENABLED') !== '1'
            || config('database.default') !== 'mysql_testing') {
            $this->markTestSkipped(
                'MySQL concurrency tests only run with phpunit.mysql.xml: php vendor/bin/phpunit --configuration phpunit.mysql.xml.',
            );
        }

        if (app()->environment() !== 'testing') {
            throw new RuntimeException('MySQL concurrency tests require APP_ENV=testing.');
        }

        if (DB::getDefaultConnection() !== 'mysql_testing'
            || config('database.default') !== 'mysql_testing') {
            throw new RuntimeException('MySQL concurrency tests require mysql_testing as the default connection.');
        }

        $configuration = config('database.connections.mysql_testing');
        $database = (string) ($configuration['database'] ?? '');

        if (str_contains($database, 'lazismu_assessment') && ! str_ends_with($database, '_testing')) {
            throw new RuntimeException('Refusing to use a Lazismu database without the required _testing suffix.');
        }

        if (($configuration['driver'] ?? null) !== 'mysql'
            || ($configuration['host'] ?? null) !== '127.0.0.1'
            || (string) ($configuration['port'] ?? '') !== '3306'
            || $database !== self::DATABASE
            || ($configuration['username'] ?? null) !== self::USERNAME
            || ($configuration['url'] ?? null) !== null) {
            throw new RuntimeException('The mysql_testing connection does not match the fixed local test target.');
        }

        if ((string) ($configuration['password'] ?? '') === '') {
            throw new RuntimeException('Set MYSQL_TESTING_PASSWORD in the ignored .env.testing file before connecting.');
        }

        if (! is_string(config('app.key')) || config('app.key') === '') {
            throw new RuntimeException('Set a dedicated APP_KEY in the ignored .env.testing file before starting workers.');
        }

        try {
            $actual = DB::connection('mysql_testing')->selectOne(
                'SELECT DATABASE() AS selected_database, @@port AS server_port, CURRENT_USER() AS authenticated_user'
            );
        } catch (\Throwable) {
            throw new RuntimeException('Unable to validate the actual mysql_testing connection; no test writes were attempted.');
        }

        $actualUsername = explode('@', (string) ($actual->authenticated_user ?? ''), 2)[0];

        if (($actual->selected_database ?? null) !== self::DATABASE
            || (int) ($actual->server_port ?? 0) !== 3306
            || $actualUsername !== self::USERNAME) {
            throw new RuntimeException('The actual MySQL connection does not match the isolated testing database and account.');
        }
    }

    private function assertFixtureTables(): void
    {
        $schema = Schema::connection('mysql_testing');

        foreach (['roles', 'users', 'password_reset_tokens'] as $table) {
            if (! $schema->hasTable($table)) {
                throw new RuntimeException(
                    "The MySQL concurrency test database must be provisioned with the [{$table}] table; tests do not create schema objects.",
                );
            }
        }

        foreach (['users', 'password_reset_tokens'] as $table) {
            $engine = DB::connection('mysql_testing')->selectOne(
                'SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?',
                [$table],
            );

            if (($engine->ENGINE ?? null) !== 'InnoDB') {
                throw new RuntimeException("The {$table} concurrency fixture must use InnoDB.");
            }
        }

        $requiredColumns = [
            'roles' => ['id', 'name'],
            'users' => ['id', 'role_id', 'username', 'name', 'email', 'password', 'created_at', 'updated_at'],
            'password_reset_tokens' => ['email', 'token', 'created_at'],
        ];

        foreach ($requiredColumns as $table => $required) {
            if (array_diff($required, $schema->getColumnListing($table)) !== []) {
                throw new RuntimeException("The {$table} table is missing required fixture columns.");
            }
        }

        $this->safeToClean = true;
    }

    private function createFixtureUser(): User
    {
        $this->assertFixtureCleanupPrivileges();

        $email = 'mysql-concurrency-'.bin2hex(random_bytes(10)).'@example.test';
        $this->fixtureEmails[] = $email;
        $roleId = DB::connection('mysql_testing')
            ->table('roles')
            ->where('name', 'sda')
            ->value('id');

        if ($roleId === null) {
            throw new RuntimeException('The MySQL concurrency test database must include the SDA role.');
        }

        $id = DB::connection('mysql_testing')
            ->table('users')
            ->insertGetId([
                'role_id' => $roleId,
                'username' => 'concurrency-test-'.bin2hex(random_bytes(6)),
                'name' => 'Concurrency Test',
                'email' => $email,
                'password' => Hash::make('old-test-password'),
                'created_at' => now(),
                'updated_at' => now(),
            ]);

        return User::query()->findOrFail($id);
    }

    private function assertFixtureCleanupPrivileges(): void
    {
        foreach (['password_reset_tokens', 'users'] as $table) {
            try {
                $deletedRows = DB::connection('mysql_testing')
                    ->table($table)
                    ->whereRaw('1 = 0')
                    ->delete();
            } catch (QueryException $exception) {
                if ((int) ($exception->errorInfo[1] ?? 0) !== 1142) {
                    throw $exception;
                }

                $this->markTestSkipped(
                    'MySQL concurrency tests require DELETE privileges on users and password_reset_tokens before creating fixtures.',
                );
            }

            if ($deletedRows !== 0) {
                throw new RuntimeException('The empty fixture cleanup privilege check unexpectedly matched rows.');
            }
        }
    }

    private function startWorker(
        string $workerId,
        string $mode,
        string $email,
        ?string $password = null,
        ?string $token = null,
    ): Process {
        $process = new Process(
            [PHP_BINARY, '-r', $this->workerScript()],
            base_path(),
            [
                'APP_ENV' => 'testing',
                'APP_KEY' => (string) config('app.key'),
                'MAIL_MAILER' => 'array',
                'MAIL_URL' => '',
                'DB_CONNECTION' => 'mysql_testing',
                'DB_URL' => '',
                'DB_HOST' => '127.0.0.1',
                'DB_PORT' => '3306',
                'DB_DATABASE' => self::DATABASE,
                'DB_USERNAME' => self::USERNAME,
                'DB_PASSWORD' => '',
                'DB_SOCKET' => '',
                'MYSQL_TESTING_HOST' => '127.0.0.1',
                'MYSQL_TESTING_PORT' => '3306',
                'MYSQL_TESTING_DATABASE' => self::DATABASE,
                'MYSQL_TESTING_USERNAME' => self::USERNAME,
                'MYSQL_TESTING_PASSWORD' => (string) config('database.connections.mysql_testing.password'),
                'MYSQL_CONCURRENCY_TESTS_ENABLED' => '1',
                'MYSQL_CONCURRENCY_WORKER' => '1',
                'MYSQL_WORKER_ID' => $workerId,
                'MYSQL_WORKER_MODE' => $mode,
                'MYSQL_WORKER_EMAIL' => $email,
                'MYSQL_WORKER_PASSWORD' => $password ?? '',
                'MYSQL_WORKER_TOKEN' => $token ?? '',
                'MYSQL_BARRIER_DIRECTORY' => $this->barrierDirectory,
            ],
        );
        $process->setTimeout(45);
        $process->start();
        $this->workers[] = $process;

        return $process;
    }

    private function workerScript(): string
    {
        $testBootstrap = var_export(base_path('tests/bootstrap.php'), true);
        $bootstrap = var_export(base_path('bootstrap/app.php'), true);

        return str_replace(
            ['__TEST_BOOTSTRAP__', '__BOOTSTRAP__'],
            [$testBootstrap, $bootstrap],
            <<<'PHP'
            require __TEST_BOOTSTRAP__;

            try {
                $app = require __BOOTSTRAP__;
                $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

                if (app()->environment() !== 'testing'
                    || env('MYSQL_CONCURRENCY_TESTS_ENABLED') !== '1'
                    || ! is_string(getenv('APP_KEY'))
                    || getenv('APP_KEY') === ''
                    || ! hash_equals((string) config('app.key'), (string) getenv('APP_KEY'))
                    || Illuminate\Support\Facades\DB::getDefaultConnection() !== 'mysql_testing'
                    || config('database.default') !== 'mysql_testing') {
                    throw new RuntimeException('Worker failed the testing environment guard.');
                }

                $configuration = config('database.connections.mysql_testing');
                $database = (string) ($configuration['database'] ?? '');

                if (str_contains($database, 'lazismu_assessment') && ! str_ends_with($database, '_testing')) {
                    throw new RuntimeException('Worker rejected a non-testing Lazismu database name.');
                }

                if (($configuration['driver'] ?? null) !== 'mysql'
                    || ($configuration['host'] ?? null) !== '127.0.0.1'
                    || (string) ($configuration['port'] ?? '') !== '3306'
                    || $database !== 'lazismu_assessment_testing'
                    || ($configuration['username'] ?? null) !== 'lazismu_test_user'
                    || ($configuration['url'] ?? null) !== null) {
                    throw new RuntimeException('Worker connection configuration is not the fixed testing target.');
                }

                if ((string) ($configuration['password'] ?? '') === '') {
                    throw new RuntimeException('Worker requires the test-only MySQL password.');
                }

                $actual = Illuminate\Support\Facades\DB::connection('mysql_testing')->selectOne(
                    'SELECT DATABASE() AS selected_database, @@port AS server_port, CURRENT_USER() AS authenticated_user'
                );
                $actualUsername = explode('@', (string) ($actual->authenticated_user ?? ''), 2)[0];

                if (($actual->selected_database ?? null) !== 'lazismu_assessment_testing'
                    || (int) ($actual->server_port ?? 0) !== 3306
                    || $actualUsername !== 'lazismu_test_user') {
                    throw new RuntimeException('Worker actual connection is not the isolated testing target.');
                }

                $mode = (string) getenv('MYSQL_WORKER_MODE');
                $workerId = (string) getenv('MYSQL_WORKER_ID');
                $barrierDirectory = (string) getenv('MYSQL_BARRIER_DIRECTORY');
                $signal = static function (string $name) use ($barrierDirectory): void {
                    file_put_contents($barrierDirectory.DIRECTORY_SEPARATOR.$name, 'ready', LOCK_EX);
                };
                $waitFor = static function (string $name) use ($barrierDirectory): void {
                    $deadline = microtime(true) + 35;
                    $path = $barrierDirectory.DIRECTORY_SEPARATOR.$name;

                    while (! is_file($path)) {
                        if (microtime(true) >= $deadline) {
                            throw new RuntimeException('Worker barrier timed out.');
                        }

                        usleep(10000);
                    }
                };

                $connectionId = (int) Illuminate\Support\Facades\DB::connection('mysql_testing')
                    ->selectOne('SELECT CONNECTION_ID() AS connection_id')
                    ->connection_id;
                file_put_contents(
                    $barrierDirectory.DIRECTORY_SEPARATOR.'connection-'.$workerId,
                    (string) $connectionId,
                    LOCK_EX,
                );

                if (str_starts_with($mode, 'forgot-')) {
                    $capturedToken = null;

                    Illuminate\Support\Facades\Notification::extend('mail', static function () use (
                        &$capturedToken,
                        $mode,
                        $workerId,
                        $signal,
                        $waitFor,
                    ): object {
                        return new class($capturedToken, $mode, $workerId, $signal, $waitFor)
                        {
                            private mixed $capturedToken;

                            public function __construct(
                                mixed &$capturedToken,
                                private string $mode,
                                private string $workerId,
                                private \Closure $signal,
                                private \Closure $waitFor,
                            ) {
                                $this->capturedToken = &$capturedToken;
                            }

                            public function send($notifiable, $notification): void
                            {
                                $this->capturedToken = $notification->token;

                                if ($this->mode === 'forgot-block' || $this->mode === 'forgot-fail-block') {
                                    ($this->signal)($this->workerId.'-mail-entered');
                                    ($this->waitFor)($this->workerId.'-release-mail');
                                }

                                if ($this->mode === 'forgot-fail-block') {
                                    throw new Symfony\Component\Mailer\Exception\TransportException('Test transport failure.');
                                }
                            }
                        };
                    });
                }

                if ($mode === 'reset-block') {
                    Illuminate\Support\Facades\Event::listen(
                        Illuminate\Auth\Events\PasswordReset::class,
                        static function () use ($workerId, $signal, $waitFor): void {
                            $signal($workerId.'-event-entered');
                            $waitFor($workerId.'-release-event');
                        },
                    );
                }

                $signal('ready-'.$workerId);
                $waitFor('go-'.$workerId);

                $email = (string) getenv('MYSQL_WORKER_EMAIL');
                $payload = ['email' => $email];
                $path = '/api/forgot-password';

                if (str_starts_with($mode, 'reset-')) {
                    $path = '/api/reset-password';
                    $password = (string) getenv('MYSQL_WORKER_PASSWORD');
                    $payload = [
                        'email' => $email,
                        'token' => (string) getenv('MYSQL_WORKER_TOKEN'),
                        'password' => $password,
                        'password_confirmation' => $password,
                    ];
                }

                $request = Illuminate\Http\Request::create(
                    $path,
                    'POST',
                    [],
                    [],
                    [],
                    [
                        'CONTENT_TYPE' => 'application/json',
                        'HTTP_ACCEPT' => 'application/json',
                        'REMOTE_ADDR' => '127.0.0.1',
                    ],
                    json_encode($payload, JSON_THROW_ON_ERROR),
                );
                $httpKernel = $app->make(Illuminate\Contracts\Http\Kernel::class);
                $response = $httpKernel->handle($request);
                $httpKernel->terminate($request, $response);

                echo json_encode([
                    'status' => $response->getStatusCode(),
                    'token' => $capturedToken ?? null,
                ], JSON_THROW_ON_ERROR);
            } catch (Throwable $exception) {
                $message = $exception->getMessage();
                foreach ([
                    getenv('APP_KEY'),
                    getenv('MYSQL_TESTING_PASSWORD'),
                    getenv('MYSQL_WORKER_TOKEN'),
                    getenv('MYSQL_WORKER_PASSWORD'),
                    getenv('MYSQL_WORKER_EMAIL'),
                ] as $secret) {
                    if (is_string($secret) && $secret !== '') {
                        $message = str_replace($secret, '[REDACTED]', $message);
                    }
                }

                $message = preg_replace('/(?i)(token|password|app[_-]?key)\s*([:=])\s*[^\s,;]+/', '$1$2[REDACTED]', $message);
                $message = preg_replace('/[A-Za-z0-9+\/=_-]{32,}/', '[REDACTED]', $message);

                fwrite(STDERR, json_encode([
                    'exception_class' => $exception::class,
                    'exception_message' => $message,
                ], JSON_THROW_ON_ERROR));
                exit(1);
            }
            PHP,
        );
    }

    private function startContenderAfterHolderLocks(
        Process $holder,
        Process $contender,
        string $holderLockedSignal,
        string $fixtureEmail,
        string $fixtureUserId,
    ): void {
        $holderId = $this->workerId($holder);
        $contenderId = $this->workerId($contender);

        $this->waitForSignal('ready-'.$holderId, $holder);
        $this->waitForSignal('ready-'.$contenderId, $contender);
        $this->signal('go-'.$holderId);
        $this->waitForSignal($holderLockedSignal, $holder);
        $this->signal('go-'.$contenderId);
        $this->waitForMySqlRowLockWait($contender, $holder, $fixtureEmail, $fixtureUserId);
    }

    private function workerId(Process $worker): string
    {
        return (string) $worker->getEnv()['MYSQL_WORKER_ID'];
    }

    private function waitForSignal(string $signal, Process $worker, int $timeoutSeconds = 30): void
    {
        $path = $this->barrierDirectory.DIRECTORY_SEPARATOR.$signal;
        $deadline = microtime(true) + $timeoutSeconds;

        while (! is_file($path)) {
            if (! $worker->isRunning()) {
                throw new RuntimeException(
                    'A MySQL concurrency worker exited before reaching its synchronization point. '.$this->workerFailureDetails($worker),
                );
            }

            if (microtime(true) >= $deadline) {
                throw new RuntimeException('A MySQL concurrency synchronization point timed out.');
            }

            usleep(10000);
        }
    }

    private function waitForMySqlRowLockWait(
        Process $waitingWorker,
        Process $lockHolder,
        string $fixtureEmail,
        string $fixtureUserId,
    ): void {
        $waitingConnectionId = $this->workerConnectionId($waitingWorker);
        $holderConnectionId = $this->workerConnectionId($lockHolder);
        $deadline = microtime(true) + 20;

        do {
            if (! $waitingWorker->isRunning() || ! $lockHolder->isRunning()) {
                throw new RuntimeException('A worker exited before MySQL reported the expected row-lock wait.');
            }

            try {
                $waits = DB::connection('mysql_testing')->select(
                    <<<'SQL'
                    SELECT
                        requesting_thread.PROCESSLIST_ID AS waiter_connection_id,
                        blocking_thread.PROCESSLIST_ID AS blocker_connection_id,
                        requesting_lock.OBJECT_SCHEMA AS requesting_schema,
                        requesting_lock.OBJECT_NAME AS requesting_table,
                        requesting_lock.INDEX_NAME AS requesting_index,
                        requesting_lock.LOCK_TYPE AS requesting_lock_type,
                        requesting_lock.LOCK_STATUS AS requesting_lock_status,
                        requesting_lock.LOCK_DATA AS requesting_lock_data,
                        blocking_lock.OBJECT_SCHEMA AS blocking_schema,
                        blocking_lock.OBJECT_NAME AS blocking_table,
                        blocking_lock.INDEX_NAME AS blocking_index,
                        blocking_lock.LOCK_TYPE AS blocking_lock_type,
                        blocking_lock.LOCK_STATUS AS blocking_lock_status,
                        blocking_lock.LOCK_DATA AS blocking_lock_data
                    FROM performance_schema.data_lock_waits AS lock_wait
                    INNER JOIN performance_schema.data_locks AS requesting_lock
                        ON requesting_lock.ENGINE = lock_wait.ENGINE
                        AND requesting_lock.ENGINE_LOCK_ID = lock_wait.REQUESTING_ENGINE_LOCK_ID
                    INNER JOIN performance_schema.data_locks AS blocking_lock
                        ON blocking_lock.ENGINE = lock_wait.ENGINE
                        AND blocking_lock.ENGINE_LOCK_ID = lock_wait.BLOCKING_ENGINE_LOCK_ID
                    INNER JOIN performance_schema.threads AS requesting_thread
                        ON requesting_thread.THREAD_ID = lock_wait.REQUESTING_THREAD_ID
                    INNER JOIN performance_schema.threads AS blocking_thread
                        ON blocking_thread.THREAD_ID = lock_wait.BLOCKING_THREAD_ID
                    WHERE requesting_thread.PROCESSLIST_ID = ?
                        AND blocking_thread.PROCESSLIST_ID = ?
                        AND requesting_lock.OBJECT_SCHEMA = DATABASE()
                        AND blocking_lock.OBJECT_SCHEMA = DATABASE()
                        AND requesting_lock.OBJECT_NAME = 'users'
                        AND blocking_lock.OBJECT_NAME = 'users'
                    SQL,
                    [$waitingConnectionId, $holderConnectionId],
                );
            } catch (\Throwable) {
                throw new RuntimeException(
                    'Cannot inspect performance_schema.data_lock_waits/data_locks; refusing to claim row-lock contention was verified.',
                );
            }

            if ($waits !== []) {
                $wait = $waits[0];
                $requestLockData = (string) ($wait->requesting_lock_data ?? '');
                $blockingLockData = (string) ($wait->blocking_lock_data ?? '');
                $fixtureLockDataMatches = str_contains($requestLockData, $fixtureEmail)
                    || str_contains($requestLockData, $fixtureUserId);

                if ((int) $wait->waiter_connection_id !== $waitingConnectionId
                    || (int) $wait->blocker_connection_id !== $holderConnectionId
                    || $wait->requesting_schema !== self::DATABASE
                    || $wait->blocking_schema !== self::DATABASE
                    || $wait->requesting_table !== 'users'
                    || $wait->blocking_table !== 'users'
                    || $wait->requesting_lock_type !== 'RECORD'
                    || $wait->blocking_lock_type !== 'RECORD'
                    || $wait->requesting_lock_status !== 'WAITING'
                    || $wait->blocking_lock_status !== 'GRANTED'
                    || $wait->requesting_index === null
                    || $wait->requesting_index !== $wait->blocking_index
                    || $requestLockData === ''
                    || $requestLockData !== $blockingLockData
                    || ! $fixtureLockDataMatches) {
                    throw new RuntimeException(
                        'performance_schema reported a lock wait that does not match the expected fixture row and worker pair.',
                    );
                }

                return;
            }

            usleep(50000);
        } while (microtime(true) < $deadline);

        throw new RuntimeException('MySQL did not report the expected row-lock wait; the test will not treat this as a concurrency pass.');
    }

    private function workerConnectionId(Process $worker): int
    {
        $path = $this->barrierDirectory.DIRECTORY_SEPARATOR.'connection-'.$this->workerId($worker);
        $connectionId = is_file($path) ? file_get_contents($path) : false;

        if (! is_string($connectionId) || ! ctype_digit($connectionId)) {
            throw new RuntimeException('A worker did not report a valid MySQL CONNECTION_ID().');
        }

        return (int) $connectionId;
    }

    private function signal(string $name): void
    {
        if (isset($this->barrierDirectory)) {
            file_put_contents($this->barrierDirectory.DIRECTORY_SEPARATOR.$name, 'release', LOCK_EX);
        }
    }

    /**
     * @return array{status: int, token: ?string}
     */
    private function finishWorker(Process $worker): array
    {
        $worker->wait();

        if (! $worker->isSuccessful()) {
            throw new RuntimeException('A MySQL concurrency worker failed. '.$this->workerFailureDetails($worker));
        }

        $result = json_decode($worker->getOutput(), true);

        if (! is_array($result) || ! is_int($result['status'] ?? null)) {
            throw new RuntimeException('A MySQL concurrency worker returned an invalid result.');
        }

        return [
            'status' => $result['status'],
            'token' => is_string($result['token'] ?? null) ? $result['token'] : null,
        ];
    }

    private function workerFailureDetails(Process $worker): string
    {
        $environment = $worker->getEnv();
        $sanitize = static function (string $output) use ($environment): string {
            foreach ([
                $environment['APP_KEY'] ?? '',
                $environment['MYSQL_TESTING_PASSWORD'] ?? '',
                $environment['MYSQL_WORKER_TOKEN'] ?? '',
                $environment['MYSQL_WORKER_PASSWORD'] ?? '',
                $environment['MYSQL_WORKER_EMAIL'] ?? '',
            ] as $secret) {
                if (is_string($secret) && $secret !== '') {
                    $output = str_replace($secret, '[REDACTED]', $output);
                }
            }

            $output = preg_replace('/(?i)(token|password|app[_-]?key|mysql_testing_password)\s*([:=])\s*[^\s,;"\']+/', '$1$2[REDACTED]', $output);
            $output = preg_replace('/"token"\s*:\s*"[^"]*"/i', '"token":"[REDACTED]"', $output);
            $output = preg_replace('/[A-Za-z0-9+\/=_-]{32,}/', '[REDACTED]', $output);

            return trim(substr($output, 0, 2000));
        };

        $exitCode = $worker->getExitCode();
        $stdout = $sanitize($worker->getOutput());
        $stderr = $sanitize($worker->getErrorOutput());

        return sprintf(
            'exit_code=%s; stdout=%s; stderr=%s',
            $exitCode === null ? 'unavailable' : (string) $exitCode,
            $stdout === '' ? '[empty]' : $stdout,
            $stderr === '' ? '[empty]' : $stderr,
        );
    }

    private function stopWorker(?Process $worker): void
    {
        if ($worker?->isRunning()) {
            $worker->stop(1);
        }
    }

    private function removeBarrierDirectory(): void
    {
        if (! isset($this->barrierDirectory) || ! is_dir($this->barrierDirectory)) {
            return;
        }

        foreach (new \DirectoryIterator($this->barrierDirectory) as $entry) {
            if ($entry->isFile() || $entry->isLink()) {
                unlink($entry->getPathname());
            }
        }

        rmdir($this->barrierDirectory);
    }
}
