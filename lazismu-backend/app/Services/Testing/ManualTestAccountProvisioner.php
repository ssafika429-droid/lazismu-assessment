<?php

namespace App\Services\Testing;

use DomainException;
use Illuminate\Database\Connection;
use Illuminate\Support\Facades\Hash;
use InvalidArgumentException;

class ManualTestAccountProvisioner
{
    private const TEST_DATABASE = 'lazismu_assessment_testing';

    private const TEST_HOST = '127.0.0.1';

    private const TEST_PORT = '3306';

    private const TEST_USERNAME = 'lazismu_test_user';

    private const TEST_SERVER_HOSTNAME = 'LAPTOP-P5BFOQNS';

    private const TEST_SERVER_UUID = '9af7701b-d1aa-11f0-af0b-0a0027000004';

    public const ROLES = [
        'sda' => [
            'display_name' => 'SDA / Penilai',
            'username' => 'qa-sda',
            'email' => 'qa-sda@example.test',
            'name' => 'Akun Uji SDA',
        ],
        'kadiv' => [
            'display_name' => 'Kepala Divisi',
            'username' => 'qa-kadiv',
            'email' => 'qa-kadiv@example.test',
            'name' => 'Akun Uji Kadiv',
        ],
        'manager' => [
            'display_name' => 'Manager Eksekutif',
            'username' => 'qa-manager',
            'email' => 'qa-manager@example.test',
            'name' => 'Akun Uji Manager',
        ],
    ];

    private const TEST_DIVISION_CODE = 'LAZISMU-QA';

    private const TEST_DIVISION_NAME = 'Divisi Testing Lazismu';

    /**
     * @param  array<string, mixed>  $configuration
     */
    public static function assertApprovedConfiguration(array $configuration): void
    {
        foreach (['read', 'write'] as $connectionType) {
            if (array_key_exists($connectionType, $configuration)) {
                throw new DomainException('Read/write connection overrides are not allowed for manual testing account preparation.');
            }
        }

        if (($configuration['driver'] ?? null) !== 'mysql'
            || ($configuration['database'] ?? null) !== self::TEST_DATABASE
            || ($configuration['host'] ?? null) !== self::TEST_HOST
            || (string) ($configuration['port'] ?? '') !== self::TEST_PORT
            || ($configuration['username'] ?? null) !== self::TEST_USERNAME
            || ($configuration['url'] ?? null) !== null
            || ($configuration['unix_socket'] ?? '') !== ''
            || (string) ($configuration['password'] ?? '') === '') {
            throw new DomainException('mysql_testing does not match the approved local testing target.');
        }
    }

    public function assertTestingWriteTarget(Connection $connection): void
    {
        self::assertApprovedConfiguration($connection->getConfig());

        if ($connection->getDriverName() !== 'mysql') {
            throw new DomainException('The mysql_testing connection is not a MySQL connection.');
        }

        $writePdo = $connection->getPdo();
        $connectionStatus = $writePdo?->getAttribute(\PDO::ATTR_CONNECTION_STATUS);
        $actual = $connection->selectOne(
            'SELECT DATABASE() AS selected_database, @@port AS server_port, @@hostname AS server_hostname, @@server_uuid AS server_uuid, CURRENT_USER() AS authenticated_user',
            [],
            false,
        );
        $actualUsername = explode('@', (string) ($actual->authenticated_user ?? ''), 2)[0];

        if (($actual->selected_database ?? null) !== self::TEST_DATABASE
            || (int) ($actual->server_port ?? 0) !== (int) self::TEST_PORT
            || $actualUsername !== self::TEST_USERNAME
            || ($actual->server_hostname ?? null) !== self::TEST_SERVER_HOSTNAME
            || ($actual->server_uuid ?? null) !== self::TEST_SERVER_UUID
            || ! is_string($connectionStatus)
            || trim($connectionStatus) !== self::TEST_HOST.' via TCP/IP'
            || $writePdo !== $connection->getPdo()) {
            throw new DomainException('The effective write connection is not the approved testing target.');
        }
    }

    public function assertCanPrepare(Connection $connection): void
    {
        $usernames = array_column(self::ROLES, 'username');
        $emails = array_column(self::ROLES, 'email');

        if ($connection->table('users')
            ->whereIn('username', $usernames)
            ->orWhereIn('email', $emails)
            ->exists()) {
            throw new DomainException('A reserved testing username or email is already in use. No existing account was changed.');
        }

        $divisionByCode = $connection->table('divisions')
            ->where('code', self::TEST_DIVISION_CODE)
            ->first();
        $divisionByName = $connection->table('divisions')
            ->where('name', self::TEST_DIVISION_NAME)
            ->first();

        if ($divisionByCode === null && $divisionByName === null) {
            return;
        }

        if ($divisionByCode === null
            || $divisionByName === null
            || (int) $divisionByCode->id !== (int) $divisionByName->id
            || ! (bool) $divisionByCode->is_active) {
            throw new DomainException('The reserved testing division identifier conflicts with existing data. No existing division was changed.');
        }
    }

    /**
     * @param  array<string, string>  $passwords
     */
    public function prepare(Connection $connection, array $passwords): void
    {
        $this->assertTestingWriteTarget($connection);

        if (array_diff(array_keys(self::ROLES), array_keys($passwords)) !== []
            || array_diff(array_keys($passwords), array_keys(self::ROLES)) !== []) {
            throw new InvalidArgumentException('A password is required for each testing account.');
        }

        foreach ($passwords as $password) {
            if (strlen($password) < 12) {
                throw new InvalidArgumentException('Testing account passwords must be at least 12 characters.');
            }
        }

        $connection->transaction(function () use ($connection, $passwords): void {
            $this->assertTestingWriteTarget($connection);
            $this->assertCanPrepare($connection);

            $roleIds = [];

            foreach (self::ROLES as $role => $account) {
                $roleId = $connection->table('roles')->where('name', $role)->value('id');

                if ($roleId === null) {
                    $roleId = $connection->table('roles')->insertGetId([
                        'name' => $role,
                        'display_name' => $account['display_name'],
                    ]);
                }

                $roleIds[$role] = (int) $roleId;
            }

            $divisionId = $connection->table('divisions')
                ->where('code', self::TEST_DIVISION_CODE)
                ->value('id');

            if ($divisionId === null) {
                $divisionId = $connection->table('divisions')->insertGetId([
                    'code' => self::TEST_DIVISION_CODE,
                    'name' => self::TEST_DIVISION_NAME,
                    'is_active' => true,
                ]);
            }

            foreach (self::ROLES as $role => $account) {
                $connection->table('users')->insert([
                    'role_id' => $roleIds[$role],
                    'username' => $account['username'],
                    'password' => Hash::make($passwords[$role]),
                    'name' => $account['name'],
                    'email' => $account['email'],
                    'division_id' => $role === 'kadiv' ? (int) $divisionId : null,
                    'is_active' => true,
                ]);
            }
        });
    }
}
