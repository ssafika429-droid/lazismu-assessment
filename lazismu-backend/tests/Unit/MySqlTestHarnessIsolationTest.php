<?php

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;
use SimpleXMLElement;
use Symfony\Component\Process\Process;

class MySqlTestHarnessIsolationTest extends TestCase
{
    public function test_default_phpunit_suite_is_forced_to_sqlite_memory(): void
    {
        $configuration = $this->loadConfiguration('phpunit.xml');
        $environment = $this->environment($configuration);

        $this->assertSame('tests/bootstrap.php', (string) $configuration['bootstrap']);
        $this->assertSame('sqlite', $environment['DB_CONNECTION']['value']);
        $this->assertSame(':memory:', $environment['DB_DATABASE']['value']);
        $this->assertSame('', $environment['DB_URL']['value']);
        $this->assertSame('192.0.2.1', $environment['DB_HOST']['value']);
        $this->assertSame('1', $environment['DB_PORT']['value']);
        $this->assertSame('isolated', $environment['DB_USERNAME']['value']);
        $this->assertSame('', $environment['DB_PASSWORD']['value']);
        $this->assertSame('192.0.2.1', $environment['MYSQL_TESTING_HOST']['value']);
        $this->assertSame('1', $environment['MYSQL_TESTING_PORT']['value']);
        $this->assertSame('isolated', $environment['MYSQL_TESTING_USERNAME']['value']);
        $this->assertSame('', $environment['MYSQL_TESTING_PASSWORD']['value']);

        foreach ([
            'DB_CONNECTION',
            'DB_DATABASE',
            'DB_URL',
            'DB_HOST',
            'DB_PORT',
            'DB_USERNAME',
            'DB_PASSWORD',
            'MYSQL_TESTING_HOST',
            'MYSQL_TESTING_PORT',
            'MYSQL_TESTING_USERNAME',
            'MYSQL_TESTING_PASSWORD',
        ] as $name) {
            $this->assertSame('true', $environment[$name]['force'], "{$name} must override process/.env values.");
        }

        $excludes = $configuration->xpath('/phpunit/testsuites/testsuite/exclude');
        $this->assertNotFalse($excludes);
        $this->assertEqualsCanonicalizing([
            'tests/Feature/MySqlPasswordResetConcurrencyTest.php',
            'tests/Feature/MySqlQuestionBankCheckConstraintTest.php',
        ], array_map('strval', $excludes));
    }

    public function test_each_mysql_suite_uses_isolated_bootstrap_and_fixed_testing_target(): void
    {
        $targets = [
            'phpunit.mysql.xml' => [
                'connection' => 'mysql_testing',
                'database' => 'lazismu_assessment_testing',
                'test' => 'tests/Feature/MySqlPasswordResetConcurrencyTest.php',
            ],
            'phpunit.question-bank.mysql.xml' => [
                'connection' => 'mysql_question_bank_testing',
                'database' => 'lazismu_question_bank_testing',
                'test' => 'tests/Feature/MySqlQuestionBankCheckConstraintTest.php',
            ],
        ];

        foreach ($targets as $file => $target) {
            $configuration = $this->loadConfiguration($file);
            $environment = $this->environment($configuration);
            $suiteFiles = $configuration->xpath('/phpunit/testsuites/testsuite/file');

            $this->assertSame('tests/bootstrap.php', (string) $configuration['bootstrap'], $file);
            $this->assertNotFalse($suiteFiles);
            $this->assertSame([$target['test']], array_map('strval', $suiteFiles));
            $this->assertSame('testing', $environment['APP_ENV']['value']);
            $this->assertSame($target['connection'], $environment['DB_CONNECTION']['value']);
            $this->assertSame($target['database'], $environment['DB_DATABASE']['value']);
            $this->assertNotSame('lazismu_assessment', $environment['DB_DATABASE']['value']);
            $this->assertSame('127.0.0.1', $environment['DB_HOST']['value']);
            $this->assertSame('3306', $environment['DB_PORT']['value']);
            $this->assertSame('lazismu_test_user', $environment['DB_USERNAME']['value']);
            $this->assertSame('', $environment['DB_URL']['value']);
            $this->assertSame('', $environment['DB_PASSWORD']['value']);
            $this->assertSame('127.0.0.1', $environment['MYSQL_TESTING_HOST']['value']);
            $this->assertSame('3306', $environment['MYSQL_TESTING_PORT']['value']);
            $this->assertSame('lazismu_test_user', $environment['MYSQL_TESTING_USERNAME']['value']);

            foreach ([
                'APP_ENV',
                'DB_CONNECTION',
                'DB_DATABASE',
                'DB_HOST',
                'DB_PORT',
                'DB_USERNAME',
                'DB_PASSWORD',
                'DB_URL',
                'MYSQL_TESTING_HOST',
                'MYSQL_TESTING_PORT',
                'MYSQL_TESTING_USERNAME',
            ] as $name) {
                $this->assertSame('true', $environment[$name]['force'], "{$file} must force {$name}.");
            }
        }
    }

    public function test_test_bootstrap_isolates_and_cleans_each_process_config_cache(): void
    {
        $paths = [];
        $workerPath = dirname(__DIR__, 2)
            .DIRECTORY_SEPARATOR
            .'tests'
            .DIRECTORY_SEPARATOR
            .'Feature'
            .DIRECTORY_SEPARATOR
            .'MySqlPasswordResetConcurrencyTest.php';
        $workerSource = file_get_contents($workerPath);

        $this->assertNotFalse($workerSource);
        $this->assertStringContainsString("base_path('tests/bootstrap.php')", $workerSource);
        $this->assertStringContainsString('require __TEST_BOOTSTRAP__;', $workerSource);

        try {
            foreach ([1, 2] as $run) {
                $initialCachePath = sys_get_temp_dir()
                    .DIRECTORY_SEPARATOR
                    .'lazismu-stale-config-'
                    .bin2hex(random_bytes(8))
                    .'.php';
                $process = $this->runBootstrapProcess($initialCachePath);
                $cachePath = trim($process->getOutput());
                $paths[] = $cachePath;

                $this->assertNotSame($initialCachePath, $cachePath);
                $this->assertStringStartsWith(
                    sys_get_temp_dir().DIRECTORY_SEPARATOR.'lazismu-phpunit-config-',
                    $cachePath,
                );
                $this->assertFileDoesNotExist($cachePath);
            }

            $this->assertNotSame($paths[0], $paths[1]);
        } finally {
            foreach ($paths as $path) {
                if (is_file($path) && ! is_link($path) && ! unlink($path)) {
                    throw new \RuntimeException('Unable to clean a generated PHPUnit config-cache test file.');
                }
            }
        }
    }

    private function runBootstrapProcess(string $initialCachePath): Process
    {
        $bootstrapPath = dirname(__DIR__, 2)
            .DIRECTORY_SEPARATOR
            .'tests'
            .DIRECTORY_SEPARATOR
            .'bootstrap.php';
        $script = str_replace(
            '__BOOTSTRAP__',
            var_export($bootstrapPath, true),
            <<<'PHP'
            require __BOOTSTRAP__;
            $cachePath = getenv('APP_CONFIG_CACHE');

            if (! is_string($cachePath)
                || file_put_contents($cachePath, '<?php return [];') === false) {
                exit(1);
            }

            echo $cachePath;
            PHP,
        );
        $process = new Process(
            [PHP_BINARY, '-r', $script],
            dirname(__DIR__, 2),
            ['APP_CONFIG_CACHE' => $initialCachePath],
        );
        $process->run();

        $this->assertTrue($process->isSuccessful(), $process->getErrorOutput());

        return $process;
    }

    private function loadConfiguration(string $file): SimpleXMLElement
    {
        $path = dirname(__DIR__, 2).DIRECTORY_SEPARATOR.$file;
        $configuration = simplexml_load_file($path);

        $this->assertInstanceOf(SimpleXMLElement::class, $configuration, "Unable to parse {$file}.");

        return $configuration;
    }

    /**
     * @return array<string, array{value: string, force: string}>
     */
    private function environment(SimpleXMLElement $configuration): array
    {
        $environment = [];

        foreach ($configuration->xpath('/phpunit/php/env') as $entry) {
            $environment[(string) $entry['name']] = [
                'value' => (string) $entry['value'],
                'force' => (string) $entry['force'],
            ];
        }

        return $environment;
    }
}
