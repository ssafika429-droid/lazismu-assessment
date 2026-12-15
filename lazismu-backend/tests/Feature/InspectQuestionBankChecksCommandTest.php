<?php

namespace Tests\Feature;

use Tests\TestCase;

class InspectQuestionBankChecksCommandTest extends TestCase
{
    public function test_command_refuses_non_mysql_connections_without_touching_anything(): void
    {
        $this->artisan('question-bank:inspect-checks')
            ->expectsOutputToContain('hanya untuk koneksi MySQL')
            ->assertExitCode(1);
    }
}
