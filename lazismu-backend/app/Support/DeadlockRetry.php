<?php

namespace App\Support;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Throwable;

final class DeadlockRetry
{
    private const MAX_ATTEMPTS = 3;

    public static function transaction(callable $callback): mixed
    {
        for ($attempt = 1; $attempt <= self::MAX_ATTEMPTS; $attempt++) {
            try {
                return DB::transaction($callback);
            } catch (Throwable $exception) {
                if ($attempt === self::MAX_ATTEMPTS || ! self::isRecognizedDeadlock($exception)) {
                    throw $exception;
                }
            }
        }

        throw new \LogicException('Unreachable deadlock retry state.');
    }

    public static function isRecognizedDeadlock(Throwable $exception): bool
    {
        $seen = [];
        $current = $exception;

        while ($current !== null) {
            $objectId = spl_object_id($current);

            if (isset($seen[$objectId])) {
                break;
            }

            $seen[$objectId] = true;

            if (self::classifiesSingleException($current)) {
                return true;
            }

            $current = $current->getPrevious();
        }

        return false;
    }

    private static function classifiesSingleException(Throwable $exception): bool
    {
        if (! $exception instanceof QueryException) {
            return false;
        }

        $connectionName = $exception->getConnectionName();
        $driver = config("database.connections.{$connectionName}.driver");
        $errorInfo = $exception->errorInfo ?? null;

        if (! is_array($errorInfo)) {
            return false;
        }

        $sqlState = strtoupper((string) ($errorInfo[0] ?? ''));
        $driverCode = (int) ($errorInfo[1] ?? 0);

        if ($sqlState === '23000' || $driverCode === 1062) {
            return false;
        }

        if ($driver === 'mysql') {
            return $driverCode === 1213;
        }

        if ($driver === 'pgsql') {
            return $sqlState === '40P01';
        }

        return false;
    }
}
