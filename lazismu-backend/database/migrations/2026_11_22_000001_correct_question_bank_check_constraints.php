<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const DRIFTED_QV_RESPONSE_SCALE = "
        ((response_type = 'SCORE'
          AND scale_min IS NOT NULL
          AND scale_max IS NOT NULL
          AND scale_min < scale_max)
         OR
         (response_type = 'TEXT'
          AND scale_min IS NULL
          AND scale_max IS NULL))
    ";

    private const TARGET_QV_RESPONSE_SCALE = "
        ((response_type = 'SCORE'
          AND scale_min IS NOT NULL
          AND scale_max IS NOT NULL
          AND scale_min >= 0
          AND scale_max > 0
          AND scale_min < scale_max)
         OR
         (response_type = 'TEXT'
          AND scale_min IS NULL
          AND scale_max IS NULL))
    ";

    private const DRIFTED_AQS_SNAPSHOT_SHAPE = "
        ((response_type_snapshot = 'SCORE'
          AND question_scale_min_snapshot IS NOT NULL
          AND question_scale_max_snapshot IS NOT NULL
          AND question_scale_min_snapshot < question_scale_max_snapshot
          AND indicator_id IS NOT NULL
          AND indicator_code_snapshot IS NOT NULL
          AND indicator_name_snapshot IS NOT NULL
          AND indicator_scale_min_snapshot IS NOT NULL
          AND indicator_scale_max_snapshot IS NOT NULL
          AND indicator_weight_snapshot IS NOT NULL
          AND indicator_scale_min_snapshot < indicator_scale_max_snapshot)
         OR
         (response_type_snapshot = 'TEXT'
          AND question_scale_min_snapshot IS NULL
          AND question_scale_max_snapshot IS NULL
          AND (
              (indicator_id IS NULL
               AND indicator_code_snapshot IS NULL
               AND indicator_name_snapshot IS NULL
               AND indicator_scale_min_snapshot IS NULL
               AND indicator_scale_max_snapshot IS NULL
               AND indicator_weight_snapshot IS NULL)
              OR
              (indicator_id IS NOT NULL
               AND indicator_code_snapshot IS NOT NULL
               AND indicator_name_snapshot IS NOT NULL
               AND indicator_scale_min_snapshot IS NOT NULL
               AND indicator_scale_max_snapshot IS NOT NULL
               AND indicator_weight_snapshot IS NOT NULL
               AND indicator_scale_min_snapshot < indicator_scale_max_snapshot))))
    ";

    private const TARGET_AQS_SNAPSHOT_SHAPE = "
        ((response_type_snapshot = 'SCORE'
          AND question_scale_min_snapshot IS NOT NULL
          AND question_scale_max_snapshot IS NOT NULL
          AND question_scale_min_snapshot >= 0
          AND question_scale_max_snapshot > 0
          AND question_scale_min_snapshot < question_scale_max_snapshot
          AND indicator_id IS NOT NULL
          AND indicator_code_snapshot IS NOT NULL
          AND indicator_name_snapshot IS NOT NULL
          AND indicator_scale_min_snapshot IS NOT NULL
          AND indicator_scale_max_snapshot IS NOT NULL
          AND indicator_scale_min_snapshot >= 0
          AND indicator_scale_max_snapshot > 0
          AND indicator_weight_snapshot IS NOT NULL
          AND indicator_scale_min_snapshot < indicator_scale_max_snapshot)
         OR
         (response_type_snapshot = 'TEXT'
          AND question_scale_min_snapshot IS NULL
          AND question_scale_max_snapshot IS NULL
          AND (
              (indicator_id IS NULL
               AND indicator_code_snapshot IS NULL
               AND indicator_name_snapshot IS NULL
               AND indicator_scale_min_snapshot IS NULL
               AND indicator_scale_max_snapshot IS NULL
               AND indicator_weight_snapshot IS NULL)
              OR
              (indicator_id IS NOT NULL
               AND indicator_code_snapshot IS NOT NULL
               AND indicator_name_snapshot IS NOT NULL
               AND indicator_scale_min_snapshot IS NOT NULL
               AND indicator_scale_max_snapshot IS NOT NULL
               AND indicator_scale_min_snapshot >= 0
               AND indicator_scale_max_snapshot > 0
               AND indicator_weight_snapshot IS NOT NULL
               AND indicator_scale_min_snapshot < indicator_scale_max_snapshot))))
    ";

    private const DRIFTED_AA_SHAPE = "
        ((response_type = 'SCORE'
          AND score_value IS NOT NULL
          AND text_value IS NULL)
         OR
         (response_type = 'TEXT'
          AND score_value IS NULL
          AND text_value IS NOT NULL))
    ";

    private const TARGET_AA_SHAPE = "
        ((response_type = 'SCORE'
          AND score_value IS NOT NULL
          AND score_value >= 0
          AND text_value IS NULL)
         OR
         (response_type = 'TEXT'
          AND score_value IS NULL
          AND text_value IS NOT NULL))
    ";

    public function up(): void
    {
        $this->assertMySqlAndSupportedTables();
        $this->assertCurrentConstraints();
        $this->assertHistoricalDataIsValid();

        $this->replaceConstraint(
            'question_versions',
            'ck_qv_response_scale',
            self::DRIFTED_QV_RESPONSE_SCALE,
            self::TARGET_QV_RESPONSE_SCALE,
        );

        $this->replaceConstraint(
            'assessment_question_snapshots',
            'ck_aqs_snapshot_shape',
            self::DRIFTED_AQS_SNAPSHOT_SHAPE,
            self::TARGET_AQS_SNAPSHOT_SHAPE,
        );

        $this->replaceConstraint(
            'assessment_answers',
            'ck_aa_shape',
            self::DRIFTED_AA_SHAPE,
            self::TARGET_AA_SHAPE,
        );
    }

    public function down(): void
    {
        $this->assertMySqlAndSupportedTables();
        $this->assertRollbackConstraints();

        $this->restoreConstraint(
            'question_versions',
            'ck_qv_response_scale',
            self::TARGET_QV_RESPONSE_SCALE,
            self::DRIFTED_QV_RESPONSE_SCALE,
        );

        $this->restoreConstraint(
            'assessment_question_snapshots',
            'ck_aqs_snapshot_shape',
            self::TARGET_AQS_SNAPSHOT_SHAPE,
            self::DRIFTED_AQS_SNAPSHOT_SHAPE,
        );

        $this->restoreConstraint(
            'assessment_answers',
            'ck_aa_shape',
            self::TARGET_AA_SHAPE,
            self::DRIFTED_AA_SHAPE,
        );
    }

    private function assertMySqlAndSupportedTables(): void
    {
        if (DB::connection()->getDriverName() !== 'mysql') {
            throw new RuntimeException(
                'Migration 2026_11_22_000001_correct_question_bank_check_constraints requires MySQL.'
            );
        }

        $required = [
            'question_versions' => [
                'response_type',
                'scale_min',
                'scale_max',
            ],
            'assessment_question_snapshots' => [
                'response_type_snapshot',
                'question_scale_min_snapshot',
                'question_scale_max_snapshot',
                'indicator_id',
                'indicator_code_snapshot',
                'indicator_name_snapshot',
                'indicator_scale_min_snapshot',
                'indicator_scale_max_snapshot',
                'indicator_weight_snapshot',
            ],
            'assessment_answers' => [
                'response_type',
                'score_value',
                'text_value',
            ],
        ];

        foreach ($required as $table => $columns) {
            if (! $this->tableExists($table)) {
                throw new RuntimeException("Migration 2026_11_22_000001: table [{$table}] is missing.");
            }

            foreach ($columns as $column) {
                if (! $this->columnExists($table, $column)) {
                    throw new RuntimeException(
                        "Migration 2026_11_22_000001: column [{$table}.{$column}] is missing."
                    );
                }
            }
        }
    }

    private function assertCurrentConstraints(): void
    {
        $this->assertKnownConstraint(
            'question_versions',
            'ck_qv_response_scale',
            self::DRIFTED_QV_RESPONSE_SCALE,
            self::TARGET_QV_RESPONSE_SCALE,
        );

        $this->assertKnownConstraint(
            'assessment_question_snapshots',
            'ck_aqs_snapshot_shape',
            self::DRIFTED_AQS_SNAPSHOT_SHAPE,
            self::TARGET_AQS_SNAPSHOT_SHAPE,
        );

        $this->assertKnownConstraint(
            'assessment_answers',
            'ck_aa_shape',
            self::DRIFTED_AA_SHAPE,
            self::TARGET_AA_SHAPE,
        );
    }

    private function assertRollbackConstraints(): void
    {
        $this->assertKnownConstraint(
            'question_versions',
            'ck_qv_response_scale',
            self::DRIFTED_QV_RESPONSE_SCALE,
            self::TARGET_QV_RESPONSE_SCALE,
        );

        $this->assertKnownConstraint(
            'assessment_question_snapshots',
            'ck_aqs_snapshot_shape',
            self::DRIFTED_AQS_SNAPSHOT_SHAPE,
            self::TARGET_AQS_SNAPSHOT_SHAPE,
        );

        $this->assertKnownConstraint(
            'assessment_answers',
            'ck_aa_shape',
            self::DRIFTED_AA_SHAPE,
            self::TARGET_AA_SHAPE,
        );
    }

    private function assertKnownConstraint(
        string $table,
        string $constraint,
        string $knownDrift,
        string $target,
    ): void {
        $row = DB::selectOne(
            'SELECT tc.ENFORCED AS enforced, cc.CHECK_CLAUSE AS clause
             FROM information_schema.TABLE_CONSTRAINTS tc
             JOIN information_schema.CHECK_CONSTRAINTS cc
               ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA
              AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
             WHERE tc.CONSTRAINT_SCHEMA = DATABASE()
               AND tc.TABLE_NAME = ?
               AND tc.CONSTRAINT_NAME = ?
               AND tc.CONSTRAINT_TYPE = \'CHECK\'',
            [$table, $constraint],
        );

        if ($row === null) {
            throw new RuntimeException(
                "Migration 2026_11_22_000001: CHECK [{$table}.{$constraint}] is missing."
            );
        }

        if (strtoupper((string) $row->enforced) !== 'YES') {
            throw new RuntimeException(
                "Migration 2026_11_22_000001: CHECK [{$table}.{$constraint}] is not ENFORCED."
            );
        }

        $actual = $this->normalizeCheckClause((string) $row->clause);
        $drifted = $this->normalizeCheckClause($knownDrift);
        $targetNormalized = $this->normalizeCheckClause($target);

        if ($actual !== $drifted && $actual !== $targetNormalized) {
            throw new RuntimeException(
                "Migration 2026_11_22_000001: CHECK [{$table}.{$constraint}] has an unknown definition."
            );
        }
    }

    private function assertHistoricalDataIsValid(): void
    {
        $invalidQuestionVersions = DB::selectOne(
            'SELECT COUNT(*) AS aggregate
             FROM question_versions
             WHERE
               (response_type = \'SCORE\' AND (
                   scale_min IS NULL
                   OR scale_max IS NULL
                   OR scale_min < 0
                   OR scale_max <= 0
                   OR scale_min >= scale_max
               ))
               OR
               (response_type = \'TEXT\' AND (
                   scale_min IS NOT NULL
                   OR scale_max IS NOT NULL
               ))
               OR
               (response_type IS NULL OR response_type NOT IN (\'SCORE\', \'TEXT\'))'
        );

        if ((int) $invalidQuestionVersions->aggregate !== 0) {
            throw new RuntimeException(
                'Migration 2026_11_22_000001: question_versions has invalid historical rows; no data was changed.'
            );
        }

        $invalidSnapshots = DB::selectOne(
            'SELECT COUNT(*) AS aggregate
             FROM assessment_question_snapshots
             WHERE
               (response_type_snapshot = \'SCORE\' AND (
                   question_scale_min_snapshot IS NULL
                   OR question_scale_max_snapshot IS NULL
                   OR question_scale_min_snapshot < 0
                   OR question_scale_max_snapshot <= 0
                   OR question_scale_min_snapshot >= question_scale_max_snapshot
                   OR indicator_id IS NULL
                   OR indicator_code_snapshot IS NULL
                   OR indicator_name_snapshot IS NULL
                   OR indicator_scale_min_snapshot IS NULL
                   OR indicator_scale_max_snapshot IS NULL
                   OR indicator_scale_min_snapshot < 0
                   OR indicator_scale_max_snapshot <= 0
                   OR indicator_scale_min_snapshot >= indicator_scale_max_snapshot
                   OR indicator_weight_snapshot IS NULL
               ))
               OR
               (response_type_snapshot = \'TEXT\' AND (
                   question_scale_min_snapshot IS NOT NULL
                   OR question_scale_max_snapshot IS NOT NULL
                   OR (
                       indicator_id IS NULL
                       AND (
                           indicator_code_snapshot IS NOT NULL
                           OR indicator_name_snapshot IS NOT NULL
                           OR indicator_scale_min_snapshot IS NOT NULL
                           OR indicator_scale_max_snapshot IS NOT NULL
                           OR indicator_weight_snapshot IS NOT NULL
                       )
                   )
                   OR (
                       indicator_id IS NOT NULL
                       AND (
                           indicator_code_snapshot IS NULL
                           OR indicator_name_snapshot IS NULL
                           OR indicator_scale_min_snapshot IS NULL
                           OR indicator_scale_max_snapshot IS NULL
                           OR indicator_scale_min_snapshot < 0
                           OR indicator_scale_max_snapshot <= 0
                           OR indicator_scale_min_snapshot >= indicator_scale_max_snapshot
                           OR indicator_weight_snapshot IS NULL
                       )
                   )
               ))
               OR
               (response_type_snapshot IS NULL
                OR response_type_snapshot NOT IN (\'SCORE\', \'TEXT\'))'
        );

        if ((int) $invalidSnapshots->aggregate !== 0) {
            throw new RuntimeException(
                'Migration 2026_11_22_000001: assessment_question_snapshots has invalid historical rows; no data was changed.'
            );
        }

        $invalidAnswers = DB::selectOne(
            'SELECT COUNT(*) AS aggregate
             FROM assessment_answers
             WHERE
               (response_type = \'SCORE\' AND (
                   score_value IS NULL
                   OR score_value < 0
                   OR text_value IS NOT NULL
               ))
               OR
               (response_type = \'TEXT\' AND (
                   score_value IS NOT NULL
                   OR text_value IS NULL
               ))
               OR
               (response_type IS NULL OR response_type NOT IN (\'SCORE\', \'TEXT\'))'
        );

        if ((int) $invalidAnswers->aggregate !== 0) {
            throw new RuntimeException(
                'Migration 2026_11_22_000001: assessment_answers has invalid historical rows; no data was changed.'
            );
        }
    }

    private function replaceConstraint(
        string $table,
        string $constraint,
        string $knownDrift,
        string $target,
    ): void {
        $row = DB::selectOne(
            'SELECT cc.CHECK_CLAUSE AS clause
             FROM information_schema.TABLE_CONSTRAINTS tc
             JOIN information_schema.CHECK_CONSTRAINTS cc
               ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA
              AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
             WHERE tc.CONSTRAINT_SCHEMA = DATABASE()
               AND tc.TABLE_NAME = ?
               AND tc.CONSTRAINT_NAME = ?
               AND tc.CONSTRAINT_TYPE = \'CHECK\'',
            [$table, $constraint],
        );

        if ($row === null) {
            throw new RuntimeException(
                "Migration 2026_11_22_000001: [$table.$constraint] disappeared before DDL."
            );
        }

        $actual = $this->normalizeCheckClause((string) $row->clause);
        $targetNormalized = $this->normalizeCheckClause($target);

        if ($actual === $targetNormalized) {
            return;
        }

        if ($actual !== $this->normalizeCheckClause($knownDrift)) {
            throw new RuntimeException(
                "Migration 2026_11_22_000001: [$table.$constraint] is not the known drifted or target definition."
            );
        }

        $this->executeAlter(
            "ALTER TABLE `{$table}`
             DROP CHECK `{$constraint}`,
             ADD CONSTRAINT `{$constraint}` CHECK ({$target})",
            'replace CHECK',
            $table,
            $constraint,
        );
    }

    private function restoreConstraint(
        string $table,
        string $constraint,
        string $target,
        string $drift,
    ): void {
        $row = DB::selectOne(
            'SELECT cc.CHECK_CLAUSE AS clause
             FROM information_schema.TABLE_CONSTRAINTS tc
             JOIN information_schema.CHECK_CONSTRAINTS cc
               ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA
              AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
             WHERE tc.CONSTRAINT_SCHEMA = DATABASE()
               AND tc.TABLE_NAME = ?
               AND tc.CONSTRAINT_NAME = ?
               AND tc.CONSTRAINT_TYPE = \'CHECK\'',
            [$table, $constraint],
        );

        if ($row === null) {
            throw new RuntimeException(
                "Migration 2026_11_22_000001 rollback: [$table.$constraint] is missing."
            );
        }

        $actual = $this->normalizeCheckClause((string) $row->clause);
        $targetNormalized = $this->normalizeCheckClause($target);

        if ($actual === $this->normalizeCheckClause($drift)) {
            return;
        }

        if ($actual !== $targetNormalized) {
            throw new RuntimeException(
                "Migration 2026_11_22_000001 rollback: [$table.$constraint] is not target or known drift."
            );
        }

        $this->executeAlter(
            "ALTER TABLE `{$table}`
             DROP CHECK `{$constraint}`,
             ADD CONSTRAINT `{$constraint}` CHECK ({$drift})",
            'restore drifted CHECK',
            $table,
            $constraint,
        );
    }

    private function executeAlter(
        string $sql,
        string $stage,
        string $table,
        string $constraint,
    ): void {
        try {
            DB::statement($sql);
        } catch (Throwable $exception) {
            [$sqlState, $nativeCode] = $this->errorDetails($exception);

            throw new RuntimeException(
                "Migration 2026_11_22_000001 failed at stage [{$stage}] "
                ."for table [{$table}] constraint [{$constraint}] "
                ."SQLSTATE [{$sqlState}] native code [{$nativeCode}].",
                0,
                $exception,
            );
        }
    }

    private function tableExists(string $table): bool
    {
        return (bool) DB::scalar(
            'SELECT EXISTS(
                SELECT 1
                FROM information_schema.TABLES
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = ?
                  AND TABLE_TYPE = \'BASE TABLE\'
            )',
            [$table],
        );
    }

    private function columnExists(string $table, string $column): bool
    {
        return (bool) DB::scalar(
            'SELECT EXISTS(
                SELECT 1
                FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = ?
                  AND COLUMN_NAME = ?
            )',
            [$table, $column],
        );
    }

    private function normalizeCheckClause(string $clause): string
    {
        $tokens = $this->tokenizeCheckClause($clause);
        if ($tokens === null) {
            return "\0invalid:".base64_encode($clause);
        }

        $index = 0;
        $expression = $this->parseCheckOrExpression($tokens, $index);

        if ($expression === null || $index !== count($tokens)) {
            return "\0invalid:".base64_encode($clause);
        }

        return serialize($expression);
    }

    private function tokenizeCheckClause(string $clause): ?array
    {
        $tokens = [];
        $length = strlen($clause);
        $index = 0;

        while ($index < $length) {
            $character = $clause[$index];

            if (preg_match('/\s/', $character) === 1) {
                $index++;
                continue;
            }

            $metadataLiteralMatched = false;
            foreach (['SCORE', 'TEXT'] as $literal) {
                $metadataLiteral = "_utf8mb4\\'{$literal}\\'";
                if (substr($clause, $index, strlen($metadataLiteral)) === $metadataLiteral) {
                    $tokens[] = ['literal', $literal];
                    $index += strlen($metadataLiteral);
                    $metadataLiteralMatched = true;
                    break;
                }
            }
            if ($metadataLiteralMatched) {
                continue;
            }

            if ($character === "'") {
                $index++;
                $value = '';
                $closed = false;

                while ($index < $length) {
                    $character = $clause[$index];

                    if ($character === '\\') {
                        return null;
                    }

                    if ($character === "'") {
                        if ($index + 1 < $length && $clause[$index + 1] === "'") {
                            $value .= "'";
                            $index += 2;
                            continue;
                        }

                        $closed = true;
                        $index++;
                        break;
                    }

                    $value .= $character;
                    $index++;
                }

                if (! $closed) {
                    return null;
                }

                $tokens[] = ['literal', $value];
                continue;
            }

            if ($character === '`') {
                $index++;
                $identifier = '';
                $closed = false;

                while ($index < $length) {
                    $character = $clause[$index];

                    if ($character === '`') {
                        if ($index + 1 < $length && $clause[$index + 1] === '`') {
                            $identifier .= '`';
                            $index += 2;
                            continue;
                        }

                        $closed = true;
                        $index++;
                        break;
                    }

                    $identifier .= $character;
                    $index++;
                }

                if (! $closed) {
                    return null;
                }

                $tokens[] = ['identifier', strtoupper($identifier)];
                continue;
            }

            if (preg_match('/\G[A-Za-z_][A-Za-z0-9_$]*/', $clause, $matches, 0, $index) === 1) {
                $word = strtoupper($matches[0]);
                $type = in_array($word, ['AND', 'OR', 'IS', 'NOT', 'NULL'], true)
                    ? 'keyword'
                    : 'identifier';
                $tokens[] = [$type, $word];
                $index += strlen($matches[0]);
                continue;
            }

            if (preg_match('/\G[0-9]+(?:\.[0-9]+)?/', $clause, $matches, 0, $index) === 1) {
                $tokens[] = ['number', $matches[0]];
                $index += strlen($matches[0]);
                continue;
            }

            $operator = substr($clause, $index, 2);
            if (in_array($operator, ['<=', '>=', '<>', '!='], true)) {
                $tokens[] = ['operator', $operator];
                $index += 2;
                continue;
            }

            if (str_contains('=<>', $character)) {
                $tokens[] = ['operator', $character];
                $index++;
                continue;
            }

            if ($character === '(' || $character === ')') {
                $tokens[] = ['parenthesis', $character];
                $index++;
                continue;
            }

            return null;
        }

        return $tokens;
    }

    private function parseCheckOrExpression(array $tokens, int &$index): ?array
    {
        $expression = $this->parseCheckAndExpression($tokens, $index);
        if ($expression === null) {
            return null;
        }

        while (($tokens[$index][0] ?? null) === 'keyword'
            && ($tokens[$index][1] ?? null) === 'OR') {
            $index++;
            $right = $this->parseCheckAndExpression($tokens, $index);
            if ($right === null) {
                return null;
            }

            $expression = ['or', $expression, $right];
        }

        return $expression;
    }

    private function parseCheckAndExpression(array $tokens, int &$index): ?array
    {
        $expression = $this->parseCheckPredicate($tokens, $index);
        if ($expression === null) {
            return null;
        }

        while (($tokens[$index][0] ?? null) === 'keyword'
            && ($tokens[$index][1] ?? null) === 'AND') {
            $index++;
            $right = $this->parseCheckPredicate($tokens, $index);
            if ($right === null) {
                return null;
            }

            $expression = ['and', $expression, $right];
        }

        return $expression;
    }

    private function parseCheckPredicate(array $tokens, int &$index): ?array
    {
        $left = $this->parseCheckPrimary($tokens, $index);
        if ($left === null) {
            return null;
        }

        if (($tokens[$index][0] ?? null) === 'keyword'
            && ($tokens[$index][1] ?? null) === 'IS') {
            $index++;
            $negated = ($tokens[$index][0] ?? null) === 'keyword'
                && ($tokens[$index][1] ?? null) === 'NOT';
            if ($negated) {
                $index++;
            }

            if (($tokens[$index][0] ?? null) !== 'keyword'
                || ($tokens[$index][1] ?? null) !== 'NULL') {
                return null;
            }

            $index++;
            return ['is_null', $left, $negated];
        }

        if (($tokens[$index][0] ?? null) === 'operator') {
            $operator = $tokens[$index][1];
            $index++;
            $right = $this->parseCheckPrimary($tokens, $index);
            if ($right === null) {
                return null;
            }

            return ['comparison', $operator, $left, $right];
        }

        if (in_array($left[0], ['and', 'or', 'comparison', 'is_null'], true)) {
            return $left;
        }

        return null;
    }

    private function parseCheckPrimary(array $tokens, int &$index): ?array
    {
        if (($tokens[$index][0] ?? null) === 'parenthesis'
            && ($tokens[$index][1] ?? null) === '(') {
            $index++;
            $expression = $this->parseCheckOrExpression($tokens, $index);
            if ($expression === null
                || ($tokens[$index][0] ?? null) !== 'parenthesis'
                || ($tokens[$index][1] ?? null) !== ')') {
                return null;
            }

            $index++;
            return $expression;
        }

        $token = $tokens[$index] ?? null;
        if ($token === null) {
            return null;
        }

        if (in_array($token[0], ['identifier', 'literal', 'number'], true)) {
            $index++;
            return ['value', $token[0], $token[1]];
        }

        if ($token[0] === 'keyword' && $token[1] === 'NULL') {
            $index++;
            return ['value', 'null', null];
        }

        return null;
    }

    private function errorDetails(Throwable $exception): array
    {
        $sqlState = '';
        $nativeCode = '';
        $current = $exception;
        $seen = [];

        while ($current !== null) {
            $objectId = spl_object_id($current);
            if (isset($seen[$objectId])) {
                break;
            }
            $seen[$objectId] = true;

            if ($current instanceof PDOException) {
                $errorInfo = $current->errorInfo ?? null;
                if (is_array($errorInfo)) {
                    $sqlState = (string) ($errorInfo[0] ?? '');
                    $nativeCode = (string) ($errorInfo[1] ?? '');
                    break;
                }
            }

            $current = $current->getPrevious();
        }

        return [$sqlState, $nativeCode];
    }
};
