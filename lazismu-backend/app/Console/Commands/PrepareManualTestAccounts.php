<?php

namespace App\Console\Commands;

use App\Services\Testing\ManualTestAccountProvisioner;
use Illuminate\Console\Command;
use Illuminate\Database\Connection;
use Illuminate\Support\Facades\DB;
use Throwable;

class PrepareManualTestAccounts extends Command
{
    protected $signature = 'testing:prepare-accounts';

    protected $description = 'Prepare isolated manual-test accounts in the Lazismu testing database';

    public function handle(ManualTestAccountProvisioner $provisioner): int
    {
        if (! $this->laravel->environment('testing')) {
            $this->error('Refusing to prepare accounts outside the testing environment.');

            return self::FAILURE;
        }

        if (config('database.default') !== 'mysql_testing') {
            $this->error('Refusing to prepare accounts unless mysql_testing is the default connection.');

            return self::FAILURE;
        }

        $configuration = config('database.connections.mysql_testing');

        try {
            if (! is_array($configuration)) {
                throw new \DomainException('The mysql_testing configuration is invalid.');
            }

            ManualTestAccountProvisioner::assertApprovedConfiguration($configuration);
        } catch (\DomainException) {
            $this->error('Refusing to prepare accounts because mysql_testing does not match the approved local testing target.');

            return self::FAILURE;
        }

        try {
            $connection = DB::connection('mysql_testing');

            if (! $connection instanceof Connection) {
                throw new \DomainException('The mysql_testing connection is invalid.');
            }

            $provisioner->assertTestingWriteTarget($connection);
        } catch (\DomainException) {
            $this->error('The actual database connection is not the approved testing target. No accounts were changed.');

            return self::FAILURE;
        } catch (Throwable) {
            $this->error('Unable to verify the mysql_testing database target. No accounts were changed.');

            return self::FAILURE;
        }

        try {
            $provisioner->assertCanPrepare($connection);
        } catch (\DomainException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        } catch (Throwable) {
            $this->error('Unable to validate testing account identifiers. No accounts were changed.');

            return self::FAILURE;
        }

        $passwords = [];

        foreach (ManualTestAccountProvisioner::ROLES as $role => $account) {
            $password = $this->secret("Password for {$account['username']} (minimum 12 characters)");
            $confirmation = $this->secret("Confirm password for {$account['username']}");

            if (! is_string($password)
                || strlen($password) < 12
                || ! is_string($confirmation)
                || ! hash_equals($password, $confirmation)) {
                $this->error('Password input was invalid or did not match. No accounts were changed.');

                return self::FAILURE;
            }

            $passwords[$role] = $password;
        }

        try {
            $provisioner->prepare($connection, $passwords);
        } catch (\DomainException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        } catch (Throwable) {
            $this->error('Account preparation failed. All changes were rolled back; credentials were not displayed.');

            return self::FAILURE;
        }

        $this->info('Prepared three manual-test accounts in lazismu_assessment_testing.');
        $this->line('Credentials are not displayed. Store the passwords securely for the test session.');

        return self::SUCCESS;
    }
}
