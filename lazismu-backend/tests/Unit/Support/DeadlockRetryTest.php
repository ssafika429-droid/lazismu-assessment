<?php

namespace Tests\Unit\Support;

use App\Support\DeadlockRetry;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use PDOException;
use RuntimeException;
use Tests\TestCase;

class DeadlockRetryTest extends TestCase
{
    public function test_deadlock_retries_a_limited_number_of_new_transactions(): void
    {
        $runs = 0;
        $commits = 0;
        $deadlock = $this->queryException('mysql', '40001', 1213, 'Deadlock found');

        DB::shouldReceive('transaction')
            ->times(3)
            ->andReturnUsing(function (callable $callback) use (&$runs, $deadlock): mixed {
                $runs++;

                if ($runs < 3) {
                    throw $deadlock;
                }

                return $callback();
            });

        $result = DeadlockRetry::transaction(function () use (&$commits): string {
            $commits++;
            return 'committed';
        });

        $this->assertSame('committed', $result);
        $this->assertSame(3, $runs);
        $this->assertSame(1, $commits);
    }

    public function test_lock_wait_timeout_does_not_retry(): void
    {
        $timeout = $this->queryException('mysql', 'HY000', 1205, 'Lock wait timeout exceeded');

        DB::shouldReceive('transaction')
            ->once()
            ->andThrow($timeout);

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('Lock wait timeout exceeded');

        DeadlockRetry::transaction(fn (): true => true);
    }

    public function test_non_deadlock_error_does_not_retry(): void
    {
        $failure = $this->queryException('mysql', 'HY000', 2006, 'MySQL server has gone away');

        DB::shouldReceive('transaction')
            ->once()
            ->andThrow($failure);

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('MySQL server has gone away');

        DeadlockRetry::transaction(fn (): true => true);
    }

    public function test_retry_exhaustion_forwards_the_deadlock_error(): void
    {
        $deadlock = $this->queryException('mysql', '40001', 1213, 'Deadlock found');

        DB::shouldReceive('transaction')
            ->times(3)
            ->andThrow($deadlock);

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('Deadlock found');

        DeadlockRetry::transaction(fn (): true => true);
    }

    public function test_lock_wait_timeout_and_validation_are_not_classified_as_deadlocks(): void
    {
        $timeout = $this->queryException('mysql', 'HY000', 1205, 'Lock wait timeout exceeded');
        $validation = new RuntimeException('The given data was invalid');
        $deadlockMessage = new RuntimeException('deadlock detected');

        $this->assertFalse(DeadlockRetry::isRecognizedDeadlock(
            $timeout,
        ));
        $this->assertFalse(DeadlockRetry::isRecognizedDeadlock(
            $validation,
        ));
        $this->assertFalse(DeadlockRetry::isRecognizedDeadlock(
            $deadlockMessage,
        ));
    }

    public function test_deadlock_message_with_unrecognized_error_code_does_not_retry(): void
    {
        $failure = $this->queryException('mysql', 'HY000', 999, 'deadlock detected');

        $this->assertFalse(DeadlockRetry::isRecognizedDeadlock($failure));

        DB::shouldReceive('transaction')
            ->once()
            ->andThrow($failure);

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('deadlock detected');

        DeadlockRetry::transaction(fn (): true => true);
    }

    public function test_runtime_exception_with_deadlock_message_does_not_retry(): void
    {
        $failure = new RuntimeException('deadlock detected');

        DB::shouldReceive('transaction')
            ->once()
            ->andThrow($failure);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('deadlock detected');

        DeadlockRetry::transaction(fn (): true => true);
    }

    public function test_mysql_error_1213_is_recognized(): void
    {
        $deadlock = $this->queryException('mysql', '40001', 1213, 'Deadlock found');

        $this->assertTrue(DeadlockRetry::isRecognizedDeadlock($deadlock));
    }

    public function test_mysql_error_1205_is_not_recognized(): void
    {
        $timeout = $this->queryException('mysql', 'HY000', 1205, 'Lock wait timeout exceeded');

        $this->assertFalse(DeadlockRetry::isRecognizedDeadlock($timeout));
    }

    public function test_postgresql_sqlstate_40p01_is_recognized(): void
    {
        $deadlock = $this->queryException('pgsql', '40P01', 0, 'deadlock detected');
        $transactions = 0;

        $this->assertTrue(DeadlockRetry::isRecognizedDeadlock($deadlock));

        DB::shouldReceive('transaction')
            ->twice()
            ->andReturnUsing(function (callable $callback) use (&$transactions, $deadlock): mixed {
                $transactions++;

                if ($transactions === 1) {
                    throw $deadlock;
                }

                return $callback();
            });

        $this->assertSame('committed', DeadlockRetry::transaction(
            fn (): string => 'committed',
        ));
        $this->assertSame(2, $transactions);
    }

    public function test_mysql_sqlstate_40p01_without_driver_code_1213_does_not_retry(): void
    {
        $failure = $this->queryException('mysql', '40P01', 0, 'deadlock detected');

        $this->assertFalse(DeadlockRetry::isRecognizedDeadlock($failure));

        DB::shouldReceive('transaction')
            ->once()
            ->andThrow($failure);

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('deadlock detected');

        DeadlockRetry::transaction(fn (): true => true);
    }

    public function test_postgresql_driver_code_1213_without_sqlstate_40p01_does_not_retry(): void
    {
        $failure = $this->queryException('pgsql', 'HY000', 1213, 'deadlock detected');

        $this->assertFalse(DeadlockRetry::isRecognizedDeadlock($failure));

        DB::shouldReceive('transaction')
            ->once()
            ->andThrow($failure);

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('deadlock detected');

        DeadlockRetry::transaction(fn (): true => true);
    }

    public function test_other_database_driver_does_not_retry_deadlock_metadata(): void
    {
        $failure = $this->queryException('sqlite', 'HY000', 1213, 'deadlock detected');

        $this->assertFalse(DeadlockRetry::isRecognizedDeadlock($failure));

        DB::shouldReceive('transaction')
            ->once()
            ->andThrow($failure);

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('deadlock detected');

        DeadlockRetry::transaction(fn (): true => true);
    }

    public function test_pdo_exception_without_query_connection_context_does_not_retry(): void
    {
        $failure = new PDOException('deadlock detected');
        $failure->errorInfo = ['HY000', 1213, 'deadlock detected'];

        $this->assertFalse(DeadlockRetry::isRecognizedDeadlock($failure));

        DB::shouldReceive('transaction')
            ->once()
            ->andThrow($failure);

        $this->expectException(PDOException::class);
        $this->expectExceptionMessage('deadlock detected');

        DeadlockRetry::transaction(fn (): true => true);
    }

    public function test_query_exception_code_without_driver_error_info_does_not_retry(): void
    {
        $connectionName = 'deadlock_retry_mysql_without_error_info';
        config(["database.connections.{$connectionName}.driver" => 'mysql']);
        $failure = new QueryException(
            $connectionName,
            'select 1',
            [],
            new RuntimeException('deadlock detected', 1213),
        );

        $this->assertFalse(DeadlockRetry::isRecognizedDeadlock($failure));

        DB::shouldReceive('transaction')
            ->once()
            ->andThrow($failure);

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('deadlock detected');

        DeadlockRetry::transaction(fn (): true => true);
    }

    public function test_exception_chain_does_not_retry_inner_metadata_for_another_driver(): void
    {
        $failure = $this->queryException('pgsql', 'HY000', 1213, 'deadlock detected');
        $wrapped = new RuntimeException('Transaction failed.', 0, $failure);

        $this->assertFalse(DeadlockRetry::isRecognizedDeadlock($wrapped));

        DB::shouldReceive('transaction')
            ->once()
            ->andThrow($wrapped);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('Transaction failed.');

        DeadlockRetry::transaction(fn (): true => true);
    }

    public function test_generic_sqlstate_40001_is_not_recognized(): void
    {
        $serializationFailure = $this->queryException('pgsql', '40001', 0, 'serialization failure');

        $this->assertFalse(DeadlockRetry::isRecognizedDeadlock($serializationFailure));
    }

    public function test_mysql_sqlstate_40001_without_driver_code_1213_does_not_retry(): void
    {
        $serializationFailure = $this->queryException('mysql', '40001', 0, 'serialization failure');

        $this->assertFalse(DeadlockRetry::isRecognizedDeadlock($serializationFailure));

        DB::shouldReceive('transaction')
            ->once()
            ->andThrow($serializationFailure);

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('serialization failure');

        DeadlockRetry::transaction(fn (): true => true);
    }

    public function test_generic_sqlstate_40001_does_not_retry_transaction(): void
    {
        $serializationFailure = $this->queryException('pgsql', '40001', 0, 'serialization failure');

        DB::shouldReceive('transaction')
            ->once()
            ->andThrow($serializationFailure);

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('serialization failure');

        DeadlockRetry::transaction(fn (): true => true);
    }

    public function test_unique_constraint_is_not_recognized(): void
    {
        $uniqueConstraint = $this->queryException('mysql', '23000', 1062, 'Duplicate entry');

        $this->assertFalse(DeadlockRetry::isRecognizedDeadlock($uniqueConstraint));
    }

    public function test_unique_constraint_does_not_retry_transaction(): void
    {
        $uniqueConstraint = $this->queryException('mysql', '23000', 1062, 'Duplicate entry');

        DB::shouldReceive('transaction')
            ->once()
            ->andThrow($uniqueConstraint);

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('Duplicate entry');

        DeadlockRetry::transaction(fn (): true => true);
    }

    public function test_exception_chain_containing_deadlock_is_recognized(): void
    {
        $deadlock = $this->queryException('mysql', 'HY000', 1213, 'Deadlock found');
        $wrapped = new RuntimeException('Service operation failed', 0, $deadlock);

        $this->assertTrue(DeadlockRetry::isRecognizedDeadlock($wrapped));
    }

    public function test_exception_chain_without_deadlock_is_not_recognized(): void
    {
        $failure = $this->queryException('mysql', 'HY000', 2006, 'Server has gone away');
        $wrapped = new RuntimeException('Service operation failed', 0, $failure);

        $this->assertFalse(DeadlockRetry::isRecognizedDeadlock($wrapped));
    }

    public function test_successful_callback_is_not_executed_again(): void
    {
        $callbackRuns = 0;

        DB::shouldReceive('transaction')
            ->once()
            ->andReturnUsing(function (callable $callback): mixed {
                return $callback();
            });

        $result = DeadlockRetry::transaction(function () use (&$callbackRuns): string {
            $callbackRuns++;
            return 'success';
        });

        $this->assertSame('success', $result);
        $this->assertSame(1, $callbackRuns);
    }

    private function queryException(
        string $driver,
        string $sqlState,
        int $driverCode,
        string $message,
    ): QueryException {
        $connectionName = 'deadlock_retry_'.$driver;
        config(["database.connections.{$connectionName}.driver" => $driver]);

        $pdo = new PDOException($message);
        $pdo->errorInfo = [$sqlState, $driverCode, $message];

        return new QueryException(
            $connectionName,
            'select 1',
            [],
            $pdo,
        );
    }
}
