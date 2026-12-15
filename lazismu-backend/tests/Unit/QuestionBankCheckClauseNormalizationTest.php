<?php

namespace Tests\Unit;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use ReflectionClass;
use ReflectionMethod;

/**
 * Pembaca definisi CHECK pada migrasi 2026_11_22_000001 harus mengenali definisi
 * yang didukung (lama dan target) apa pun introducer charset-nya, dan menolak
 * apa pun yang tidak dikenal. Hanya parsing teks; tidak butuh database.
 *
 * Fixture tests/Fixtures/mysql_check_clauses.json adalah keluaran
 * information_schema.CHECK_CONSTRAINTS dari MySQL sungguhan (8.0) untuk DDL yang
 * dimuat dengan klien berkarakter utf8mb4, cp850 (konsol Windows) dan latin1.
 */
class QuestionBankCheckClauseNormalizationTest extends TestCase
{
    private const MIGRATION = __DIR__.'/../../database/migrations/2026_11_22_000001_correct_question_bank_check_constraints.php';

    private const PAIRS = [
        'qv' => ['DRIFTED_QV_RESPONSE_SCALE', 'TARGET_QV_RESPONSE_SCALE'],
        'aqs' => ['DRIFTED_AQS_SNAPSHOT_SHAPE', 'TARGET_AQS_SNAPSHOT_SHAPE'],
        'aa' => ['DRIFTED_AA_SHAPE', 'TARGET_AA_SHAPE'],
    ];

    private object $migration;

    protected function setUp(): void
    {
        $this->migration = require self::MIGRATION;
    }

    private function normalize(string $clause): string
    {
        return (new ReflectionMethod($this->migration, 'normalizeCheckClause'))
            ->invoke($this->migration, $clause);
    }

    private function constant(string $name): string
    {
        return (new ReflectionClass($this->migration))->getConstants()[$name];
    }

    private function isInvalid(string $normalized): bool
    {
        return str_starts_with($normalized, "\0invalid:");
    }

    /** Mengganti literal polos 'SCORE'/'TEXT' dengan bentuk ber-introducer seperti dicetak MySQL. */
    private function withIntroducer(string $sql, string $charset): string
    {
        return preg_replace("/'(SCORE|TEXT)'/", "_{$charset}\\\\'\$1\\\\'", $sql);
    }

    public static function constraints(): array
    {
        return array_map(fn (string $key) => [$key], array_keys(self::PAIRS));
    }

    #[DataProvider('constraints')]
    public function test_literal_without_introducer_is_recognised(string $key): void
    {
        [$drift, $target] = self::PAIRS[$key];

        $this->assertFalse($this->isInvalid($this->normalize($this->constant($drift))));
        $this->assertFalse($this->isInvalid($this->normalize($this->constant($target))));
        $this->assertNotSame(
            $this->normalize($this->constant($drift)),
            $this->normalize($this->constant($target)),
            'Definisi lama dan target harus dapat dibedakan.'
        );
    }

    #[DataProvider('constraints')]
    public function test_utf8mb4_introducer_matches_the_same_definition(string $key): void
    {
        $this->assertIntroducerMatches($key, 'utf8mb4');
    }

    #[DataProvider('constraints')]
    public function test_cp850_introducer_matches_the_same_definition(string $key): void
    {
        $this->assertIntroducerMatches($key, 'cp850');
    }

    #[DataProvider('constraints')]
    public function test_other_ascii_compatible_charsets_match_too(string $key): void
    {
        foreach (['latin1', 'utf8mb3', 'utf8', 'ascii', 'cp437', 'cp852', 'cp1250', 'cp1252'] as $charset) {
            $this->assertIntroducerMatches($key, $charset);
        }
    }

    private function assertIntroducerMatches(string $key, string $charset): void
    {
        [$drift, $target] = self::PAIRS[$key];

        foreach ([$drift, $target] as $name) {
            $plain = $this->constant($name);
            $this->assertSame(
                $this->normalize($plain),
                $this->normalize($this->withIntroducer($plain, $charset)),
                "{$name} dengan introducer _{$charset} harus sama dengan literal polos."
            );
        }

        $this->assertNotSame(
            $this->normalize($this->withIntroducer($this->constant($drift), $charset)),
            $this->normalize($this->withIntroducer($this->constant($target), $charset)),
        );
    }

    public static function fixtureCases(): array
    {
        $fixture = json_decode(
            file_get_contents(__DIR__.'/../Fixtures/mysql_check_clauses.json'),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        $cases = [];
        foreach ($fixture as $charset => $byConstraint) {
            foreach ($byConstraint as $key => $states) {
                foreach ($states as $state => $clause) {
                    $cases["{$charset} {$key} {$state}"] = [$charset, $key, $state, $clause];
                }
            }
        }

        return $cases;
    }

    #[DataProvider('fixtureCases')]
    public function test_clause_exactly_as_stored_by_mysql_is_recognised(
        string $charset,
        string $key,
        string $state,
        string $clause,
    ): void {
        $this->assertStringContainsString("_{$charset}\\'", $clause, 'Fixture harus memuat introducer asli.');

        [$drift, $target] = self::PAIRS[$key];
        $expected = $state === 'drift' ? $drift : $target;
        $other = $state === 'drift' ? $target : $drift;

        $actual = $this->normalize($clause);
        $this->assertFalse($this->isInvalid($actual));
        $this->assertSame($this->normalize($this->constant($expected)), $actual);
        $this->assertNotSame($this->normalize($this->constant($other)), $actual);
    }

    public static function unknownClauses(): array
    {
        return [
            'charset di luar daftar' => ["(`response_type` = _koi8r\\'SCORE\\')"],
            'charset multibyte tak dikenal' => ["(`response_type` = _sjis\\'SCORE\\')"],
            'introducer biner' => ["(`response_type` = _binary\\'SCORE\\')"],
            'introducer dengan nilai lain' => ["(`response_type` = _cp850\\'OTHER\\')"],
            'introducer dengan nilai huruf kecil' => ["(`response_type` = _cp850\\'score\\')"],
            'introducer dengan kutip tak seimbang' => ["(`response_type` = _cp850\\'SCORE')"],
            'literal tak tertutup' => ["(`response_type` = _cp850\\'SCORE"],
            'backslash pada literal polos' => ["(`response_type` = 'SC\\ORE')"],
            'fungsi tak dikenal' => ["(LOWER(`response_type`) = 'SCORE')"],
            'karakter tak dikenal' => ["(`response_type` = 'SCORE';)"],
            'kurung tak seimbang' => ["((`response_type` = 'SCORE')"],
        ];
    }

    #[DataProvider('unknownClauses')]
    public function test_unrecognised_expression_is_rejected(string $clause): void
    {
        $this->assertTrue($this->isInvalid($this->normalize($clause)), $clause);
    }

    #[DataProvider('constraints')]
    public function test_modified_but_well_formed_definition_matches_neither_known_form(string $key): void
    {
        [$drift, $target] = self::PAIRS[$key];
        $known = [
            $this->normalize($this->constant($drift)),
            $this->normalize($this->constant($target)),
        ];

        $variants = [
            'literal diubah' => str_replace("'SCORE'", "'SKOR'", $this->constant($target)),
            'ambang diubah' => str_replace('>= 0', '>= 1', $this->constant($target)),
            'syarat tambahan' => '('.$this->constant($target).' OR 1 = 1)',
            'predikat diubah' => preg_replace('/ IS NOT NULL/', ' IS NULL', $this->constant($drift), 1),
            'introducer tanpa literal' => '(response_type = _cp850)',
        ];

        foreach ($variants as $name => $clause) {
            $normalized = $this->normalize($clause);
            $this->assertNotContains($normalized, $known, $name);
        }
    }

    public function test_whitespace_and_letter_case_differences_do_not_matter(): void
    {
        $clause = "(((`response_type` = _cp850\\'SCORE\\') and (`score_value` is not null) and (`score_value` >= 0) and (`text_value` is null)) or ((`response_type` = _cp850\\'TEXT\\') and (`score_value` is null) and (`text_value` is not null)))";
        $expected = $this->normalize($this->constant('TARGET_AA_SHAPE'));

        $this->assertSame($expected, $this->normalize($clause));
        $this->assertSame($expected, $this->normalize(str_replace(' ', "\n\t ", $clause)));
        $this->assertSame($expected, $this->normalize(str_replace('`', '', $clause)));
    }
}
