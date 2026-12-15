<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use ReflectionClass;
use ReflectionMethod;

/**
 * Pemeriksaan BACA-SAJA untuk tiga CHECK Question Bank yang diubah migrasi
 * 2026_11_22_000001, lewat koneksi PDO Laravel yang sebenarnya.
 *
 * Hanya SELECT pada information_schema; sesi diatur READ ONLY. Tidak menjalankan
 * migrasi, tidak mengubah skema/data/catatan migrasi, tidak mencetak kredensial.
 * Memakai pembaca definisi yang SAMA dengan migrasi, sehingga hasilnya
 * sama dengan pemeriksaan awal (preflight) migrasi tersebut.
 */
class InspectQuestionBankChecks extends Command
{
    protected $signature = 'question-bank:inspect-checks {--connection= : Nama koneksi database (default: koneksi aktif)}';

    protected $description = 'Baca-saja: tampilkan tiga CHECK Question Bank (termasuk introducer charset) dan apakah migrasi 2026_11_22_000001 mengenalinya';

    private const MIGRATION = '2026_11_22_000001_correct_question_bank_check_constraints.php';

    private const CHECKS = [
        ['question_versions', 'ck_qv_response_scale', 'DRIFTED_QV_RESPONSE_SCALE', 'TARGET_QV_RESPONSE_SCALE'],
        ['assessment_question_snapshots', 'ck_aqs_snapshot_shape', 'DRIFTED_AQS_SNAPSHOT_SHAPE', 'TARGET_AQS_SNAPSHOT_SHAPE'],
        ['assessment_answers', 'ck_aa_shape', 'DRIFTED_AA_SHAPE', 'TARGET_AA_SHAPE'],
    ];

    public function handle(): int
    {
        $connection = DB::connection($this->option('connection') ?: null);

        if ($connection->getDriverName() !== 'mysql') {
            $this->error('Perintah ini hanya untuk koneksi MySQL.');

            return self::FAILURE;
        }

        $connection->getPdo()->exec('SET SESSION TRANSACTION READ ONLY');

        $migration = require database_path('migrations/'.self::MIGRATION);
        $constants = (new ReflectionClass($migration))->getConstants();
        $normalize = new ReflectionMethod($migration, 'normalizeCheckClause');

        $info = $connection->selectOne(
            'SELECT VERSION() AS version, DATABASE() AS db,
                    @@session.character_set_client AS cs_client,
                    @@session.character_set_connection AS cs_connection'
        );
        $this->line("Server {$info->version}; database {$info->db}; PDO charset client={$info->cs_client}, connection={$info->cs_connection}");

        $rows = [];
        $allKnown = true;

        foreach (self::CHECKS as [$table, $name, $drift, $target]) {
            $row = $connection->selectOne(
                'SELECT tc.ENFORCED AS enforced, cc.CHECK_CLAUSE AS clause
                 FROM information_schema.TABLE_CONSTRAINTS tc
                 JOIN information_schema.CHECK_CONSTRAINTS cc
                   ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA
                  AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
                 WHERE tc.CONSTRAINT_SCHEMA = DATABASE()
                   AND tc.TABLE_NAME = ?
                   AND tc.CONSTRAINT_NAME = ?
                   AND tc.CONSTRAINT_TYPE = \'CHECK\'',
                [$table, $name],
            );

            if ($row === null) {
                $rows[] = ["{$table}.{$name}", '-', '-', 'HILANG'];
                $allKnown = false;

                continue;
            }

            preg_match_all('/_([a-z0-9]+)\\\\?\'/', (string) $row->clause, $found);
            $introducers = array_values(array_unique($found[1])) ?: ['(tanpa)'];

            $actual = $normalize->invoke($migration, (string) $row->clause);
            $status = match (true) {
                $actual === $normalize->invoke($migration, $constants[$target]) => 'target',
                $actual === $normalize->invoke($migration, $constants[$drift]) => 'lama (akan diganti)',
                default => 'TIDAK DIKENAL',
            };

            if ($status === 'TIDAK DIKENAL' || strtoupper((string) $row->enforced) !== 'YES') {
                $allKnown = false;
            }

            $rows[] = ["{$table}.{$name}", strtoupper((string) $row->enforced), implode(',', $introducers), $status];
        }

        $this->table(['CHECK', 'ENFORCED', 'Introducer di server', 'Dikenali migrasi sebagai'], $rows);
        $this->line($allKnown
            ? 'Semua CHECK dikenali dan ENFORCED. Preflight migrasi akan lolos untuk bagian ini.'
            : 'Ada CHECK yang hilang, tidak ENFORCED, atau tidak dikenal. Migrasi akan berhenti sebelum ALTER pertama.');

        return $allKnown ? self::SUCCESS : self::FAILURE;
    }
}
