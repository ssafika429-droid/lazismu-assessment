<?php

namespace App\Services\Account;

use App\Models\AuditLog;
use App\Models\Employee;
use App\Models\Role;
use App\Models\User;
use App\Support\DeadlockRetry;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\QueryException;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

/**
 * Pengelolaan akun oleh SDA. Identitas orang selalu berasal dari tabel employees dan
 * TIDAK PERNAH ditulis oleh service ini; akun hanya menautkannya lewat users.employee_id.
 *
 * Prinsip:
 *  - satu pegawai satu akun dijamin UNIQUE users.employee_id (validasi di sini hanya
 *    untuk pesan yang ramah dan menangani balapan permintaan);
 *  - password sementara tidak pernah disimpan polos, tidak pernah masuk audit_logs,
 *    dan hanya dikembalikan satu kali oleh create/resetAccess;
 *  - menonaktifkan, mengubah peran, dan mereset akses mencabut semua token dan sesi lama;
 *  - akun tidak pernah dihapus (riwayat asesmen merujuk ke users).
 */
final class AccountService
{
    /** @var list<string> */
    public const ROLES = ['sda', 'kadiv', 'manager'];

    private const PASSWORD_LENGTH = 14;

    /**
     * @param  array{search?: ?string, role?: ?string, status?: ?string, linked?: ?string, per_page?: ?int}  $filters
     */
    public function list(User $actor, array $filters): LengthAwarePaginator
    {
        $this->authorizeSda($actor);

        $search = trim((string) ($filters['search'] ?? ''));
        $perPage = max(1, min(50, (int) ($filters['per_page'] ?? 15)));

        return User::query()
            ->with(['role:id,name,display_name', 'division:id,code,name', 'employee:id,employee_code,name,position,status,division_id'])
            ->when($search !== '', function (Builder $query) use ($search): void {
                $like = '%'.$this->escapeLike($search).'%';
                $query->where(function (Builder $inner) use ($like): void {
                    $inner->where('username', 'like', $like)
                        ->orWhere('name', 'like', $like)
                        ->orWhereHas('employee', fn (Builder $employee) => $employee
                            ->where('employee_code', 'like', $like)
                            ->orWhere('name', 'like', $like));
                });
            })
            ->when(in_array($filters['role'] ?? null, self::ROLES, true), fn (Builder $query) => $query
                ->whereHas('role', fn (Builder $role) => $role->where('name', $filters['role'])))
            ->when(($filters['status'] ?? null) === 'active', fn (Builder $query) => $query->where('is_active', true))
            ->when(($filters['status'] ?? null) === 'inactive', fn (Builder $query) => $query->where('is_active', false))
            ->when(($filters['linked'] ?? null) === 'yes', fn (Builder $query) => $query->whereNotNull('employee_id'))
            ->when(($filters['linked'] ?? null) === 'no', fn (Builder $query) => $query->whereNull('employee_id'))
            ->orderBy('name')
            ->orderBy('id')
            ->paginate($perPage);
    }

    /**
     * Pencarian identitas di tabel employees (kode atau nama), lengkap dengan info akun bila sudah ada.
     */
    public function searchEmployees(User $actor, string $search, int $perPage = 15): LengthAwarePaginator
    {
        $this->authorizeSda($actor);

        $search = trim($search);
        $like = '%'.$this->escapeLike($search).'%';

        return Employee::query()
            ->with([
                'division:id,code,name',
                'account:id,employee_id,username,is_active,role_id',
                'account.role:id,name,display_name',
            ])
            ->when($search !== '', fn (Builder $query) => $query->where(function (Builder $inner) use ($like): void {
                $inner->where('employee_code', 'like', $like)->orWhere('name', 'like', $like);
            }))
            ->orderBy('name')
            ->orderBy('id')
            ->paginate(max(1, min(50, $perPage)));
    }

    /**
     * @return array{user: User, password: string, email_copied: bool}
     */
    public function create(User $actor, int $employeeId, string $role): array
    {
        $actor = $this->authorizeSda($actor);
        $roleModel = $this->roleOrFail($role);
        $password = $this->generatePassword();

        /** @var array{user: User, email_copied: bool} $result */
        $result = $this->guardUnique(fn () => DeadlockRetry::transaction(function () use ($actor, $employeeId, $roleModel, $password): array {
            $employee = Employee::query()->lockForUpdate()->find($employeeId);

            if ($employee === null) {
                throw ValidationException::withMessages(['employee_id' => 'Data karyawan tidak ditemukan.']);
            }

            $existing = User::query()->where('employee_id', $employee->id)->lockForUpdate()->first();

            if ($existing !== null) {
                throw new ConflictHttpException('Karyawan ini sudah memiliki akun ('.$existing->username.'). Satu karyawan hanya boleh memiliki satu akun.');
            }

            $username = (string) $employee->employee_code;

            if ($this->loginIdentifierTaken($username)) {
                throw new ConflictHttpException('Kode karyawan '.$username.' sudah dipakai sebagai username atau email akun lain. Hubungi administrator database untuk menyelaraskannya.');
            }

            // Email dipakai untuk pemulihan password dan sebagai identitas login. Email pegawai hanya
            // disalin bila tidak bentrok dengan username/email akun lain (users.email belum UNIQUE).
            $email = $this->normalizedEmail($employee->email);
            $emailCopied = $email !== null && ! $this->loginIdentifierTaken($email);

            $user = new User;
            $user->forceFill([
                'role_id' => $roleModel->id,
                'username' => $username,
                'name' => $employee->name,
                'email' => $emailCopied ? $email : null,
                'password' => $password,
                'division_id' => $roleModel->name === 'kadiv' ? $employee->division_id : null,
                'employee_id' => $employee->id,
                'is_active' => true,
                'must_change_password' => true,
            ])->save();

            $this->writeAudit($actor, 'ACCOUNT_CREATE', $user->id, null, $this->auditShape($user, $roleModel->name, $employee));

            return ['user' => $user, 'email_copied' => $emailCopied];
        }));

        return ['user' => $this->fresh($result['user']), 'password' => $password, 'email_copied' => $result['email_copied']];
    }

    /**
     * Menautkan akun lama ke employees. Tidak mengubah password, nama, email, divisi, maupun peran.
     */
    public function link(User $actor, User $account, int $employeeId): User
    {
        $actor = $this->authorizeSda($actor);

        $linked = $this->guardUnique(fn () => DeadlockRetry::transaction(function () use ($actor, $account, $employeeId): User {
            $employee = Employee::query()->lockForUpdate()->find($employeeId);

            if ($employee === null) {
                throw ValidationException::withMessages(['employee_id' => 'Data karyawan tidak ditemukan.']);
            }

            $locked = User::query()->with('role')->lockForUpdate()->findOrFail($account->id);

            if ($locked->employee_id !== null) {
                throw new ConflictHttpException('Akun ini sudah tertaut ke data karyawan.');
            }

            $owner = User::query()->where('employee_id', $employee->id)->lockForUpdate()->first();

            if ($owner !== null) {
                throw new ConflictHttpException('Karyawan ini sudah memiliki akun ('.$owner->username.'). Satu karyawan hanya boleh memiliki satu akun.');
            }

            $locked->forceFill(['employee_id' => $employee->id])->save();

            $this->writeAudit(
                $actor,
                'ACCOUNT_LINK',
                $locked->id,
                ['employee_id' => null],
                ['employee_id' => $employee->id, 'employee_code' => $employee->employee_code, 'username' => $locked->username],
            );

            return $locked;
        }));

        return $this->fresh($linked);
    }

    /**
     * Melepas tautan yang salah. Akun, peran, dan riwayat asesmen tidak berubah.
     */
    public function unlink(User $actor, User $account): User
    {
        $actor = $this->authorizeSda($actor);

        $unlinked = DeadlockRetry::transaction(function () use ($actor, $account): User {
            $locked = User::query()->lockForUpdate()->findOrFail($account->id);

            if ($locked->employee_id === null) {
                return $locked;
            }

            $old = ['employee_id' => $locked->employee_id, 'username' => $locked->username];
            $locked->forceFill(['employee_id' => null])->save();
            $this->writeAudit($actor, 'ACCOUNT_UNLINK', $locked->id, $old, ['employee_id' => null]);

            return $locked;
        });

        return $this->fresh($unlinked);
    }

    public function changeRole(User $actor, User $account, string $role): User
    {
        $actor = $this->authorizeSda($actor);
        $roleModel = $this->roleOrFail($role);

        $changed = DeadlockRetry::transaction(function () use ($actor, $account, $roleModel): User {
            $locked = User::query()->with(['role', 'employee'])->lockForUpdate()->findOrFail($account->id);

            if ($locked->id === $actor->id) {
                throw new ConflictHttpException('Anda tidak dapat mengubah peran akun Anda sendiri.');
            }

            if ($locked->role_id === $roleModel->id) {
                throw ValidationException::withMessages(['role' => 'Peran akun sudah '.$roleModel->display_name.'.']);
            }

            if ($locked->role?->name === 'sda' && $locked->is_active) {
                $this->ensureNotLastActiveSda($locked);
            }

            $divisionId = $locked->division_id;

            if ($roleModel->name === 'kadiv') {
                $divisionId = $locked->employee?->division_id ?? $locked->division_id;

                if ($divisionId === null) {
                    throw ValidationException::withMessages(['role' => 'Peran Kadiv memerlukan divisi. Tautkan akun ke data karyawan yang memiliki divisi terlebih dahulu.']);
                }
            }

            $old = ['role' => $locked->role?->name, 'division_id' => $locked->division_id];
            $locked->forceFill(['role_id' => $roleModel->id, 'division_id' => $divisionId])->save();
            $this->revokeAccess($locked);
            $this->writeAudit($actor, 'ACCOUNT_ROLE_CHANGE', $locked->id, $old, ['role' => $roleModel->name, 'division_id' => $divisionId]);

            return $locked;
        });

        return $this->fresh($changed);
    }

    /**
     * @return array{user: User, password: string}
     */
    public function resetAccess(User $actor, User $account): array
    {
        $actor = $this->authorizeSda($actor);
        $password = $this->generatePassword();

        $reset = DeadlockRetry::transaction(function () use ($actor, $account, $password): User {
            $locked = User::query()->lockForUpdate()->findOrFail($account->id);

            if ($locked->id === $actor->id) {
                throw new ConflictHttpException('Gunakan menu ganti password untuk akun Anda sendiri.');
            }

            $locked->forceFill(['password' => $password, 'must_change_password' => true])->save();
            $this->revokeAccess($locked);
            $this->writeAudit($actor, 'ACCOUNT_RESET_ACCESS', $locked->id, null, ['username' => $locked->username, 'must_change_password' => true]);

            return $locked;
        });

        return ['user' => $this->fresh($reset), 'password' => $password];
    }

    public function deactivate(User $actor, User $account): User
    {
        $actor = $this->authorizeSda($actor);

        $deactivated = DeadlockRetry::transaction(function () use ($actor, $account): User {
            $locked = User::query()->with('role')->lockForUpdate()->findOrFail($account->id);

            if ($locked->id === $actor->id) {
                throw new ConflictHttpException('Anda tidak dapat menonaktifkan akun Anda sendiri.');
            }

            if (! $locked->is_active) {
                return $locked;
            }

            if ($locked->role?->name === 'sda') {
                $this->ensureNotLastActiveSda($locked);
            }

            $locked->forceFill(['is_active' => false])->save();
            $this->revokeAccess($locked);
            $this->writeAudit($actor, 'ACCOUNT_DEACTIVATE', $locked->id, ['is_active' => true], ['is_active' => false, 'username' => $locked->username]);

            return $locked;
        });

        return $this->fresh($deactivated);
    }

    public function activate(User $actor, User $account): User
    {
        $actor = $this->authorizeSda($actor);

        $activated = DeadlockRetry::transaction(function () use ($actor, $account): User {
            $locked = User::query()->lockForUpdate()->findOrFail($account->id);

            if ($locked->is_active) {
                return $locked;
            }

            $locked->forceFill(['is_active' => true])->save();
            $this->writeAudit($actor, 'ACCOUNT_ACTIVATE', $locked->id, ['is_active' => false], ['is_active' => true, 'username' => $locked->username]);

            return $locked;
        });

        return $this->fresh($activated);
    }

    /**
     * Pengguna mengganti password sendiri (termasuk password sementara). Token lain dicabut.
     */
    public function changeOwnPassword(User $user, string $newPassword, ?int $keepTokenId): void
    {
        DeadlockRetry::transaction(function () use ($user, $newPassword, $keepTokenId): void {
            $locked = User::query()->lockForUpdate()->findOrFail($user->id);
            $wasTemporary = (bool) ($locked->getAttributes()['must_change_password'] ?? false);

            $attributes = ['password' => $newPassword];

            if (array_key_exists('must_change_password', $locked->getAttributes())) {
                $attributes['must_change_password'] = false;
            }

            $locked->forceFill($attributes)->save();
            $locked->tokens()->when($keepTokenId !== null, fn ($query) => $query->where('id', '!=', $keepTokenId))->delete();
            $this->writeAudit($locked, 'ACCOUNT_PASSWORD_CHANGE', $locked->id, null, ['username' => $locked->username, 'was_temporary' => $wasTemporary]);
        });
    }

    public function generatePassword(): string
    {
        $sets = [
            'ABCDEFGHJKLMNPQRSTUVWXYZ',
            'abcdefghijkmnopqrstuvwxyz',
            '23456789',
            '!@#$%*?-',
        ];
        $all = implode('', $sets);
        $characters = array_map(fn (string $set): string => $set[random_int(0, strlen($set) - 1)], $sets);

        while (count($characters) < self::PASSWORD_LENGTH) {
            $characters[] = $all[random_int(0, strlen($all) - 1)];
        }

        for ($index = count($characters) - 1; $index > 0; $index--) {
            $swap = random_int(0, $index);
            [$characters[$index], $characters[$swap]] = [$characters[$swap], $characters[$index]];
        }

        return implode('', $characters);
    }

    private function authorizeSda(User $actor): User
    {
        $current = User::query()->with('role')->find($actor->getKey());

        if (! $current?->is_active) {
            throw new AuthorizationException('Akun tidak aktif.');
        }

        if ($current->role?->name !== 'sda') {
            throw new AuthorizationException('Hanya SDA yang dapat mengelola akun.');
        }

        $this->ensureAccountSchema();

        return $current;
    }

    /**
     * Kelola Akun memerlukan kolom hasil migrasi 2026_12_11_000001. Bila database belum
     * dimigrasi, beri pesan yang jelas alih-alih galat SQL (HTTP 500) yang membingungkan.
     */
    private function ensureAccountSchema(): void
    {
        foreach (['employee_id', 'must_change_password'] as $column) {
            if (! Schema::hasColumn('users', $column)) {
                throw new ConflictHttpException('Database belum diperbarui untuk Kelola Akun (kolom users.'.$column.' belum ada). Minta administrator menjalankan migrasi database, lalu muat ulang halaman.');
            }
        }
    }

    private function roleOrFail(string $role): Role
    {
        $model = in_array($role, self::ROLES, true) ? Role::query()->where('name', $role)->first() : null;

        if ($model === null) {
            throw ValidationException::withMessages(['role' => 'Peran harus salah satu dari SDA, Kadiv, atau Manager.']);
        }

        return $model;
    }

    /**
     * Akun SDA aktif terakhir tidak boleh dinonaktifkan atau diturunkan perannya
     * (kalau tidak, tidak ada lagi yang dapat mengelola akun).
     */
    private function ensureNotLastActiveSda(User $account): void
    {
        $sdaRoleId = Role::query()->where('name', 'sda')->value('id');

        $activeIds = User::query()
            ->where('role_id', $sdaRoleId)
            ->where('is_active', true)
            ->orderBy('id')
            ->lockForUpdate()
            ->pluck('id')
            ->map(fn ($id): int => (int) $id);

        if ($activeIds->count() === 1 && $activeIds->first() === (int) $account->id) {
            throw new ConflictHttpException('Ini adalah akun SDA aktif terakhir. Buat atau aktifkan akun SDA lain terlebih dahulu.');
        }
    }

    /**
     * Mencabut token API dan sesi web yang sudah ada, sehingga akun yang dinonaktifkan,
     * diubah perannya, atau direset tidak dapat memakai kredensial lamanya.
     */
    private function revokeAccess(User $user): void
    {
        $user->tokens()->delete();

        if (Schema::hasTable('sessions') && Schema::hasColumn('sessions', 'user_id')) {
            DB::table('sessions')->where('user_id', $user->id)->delete();
        }
    }

    private function loginIdentifierTaken(string $value): bool
    {
        $lower = mb_strtolower($value);

        return User::query()
            ->where(function (Builder $query) use ($lower): void {
                $query->whereRaw('LOWER(username) = ?', [$lower])->orWhereRaw('LOWER(email) = ?', [$lower]);
            })
            ->exists();
    }

    private function normalizedEmail(?string $email): ?string
    {
        $email = trim((string) $email);

        return $email === '' || filter_var($email, FILTER_VALIDATE_EMAIL) === false ? null : $email;
    }

    private function escapeLike(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }

    private function fresh(User $user): User
    {
        return User::query()
            ->with(['role:id,name,display_name', 'division:id,code,name', 'employee:id,employee_code,name,position,status,division_id'])
            ->findOrFail($user->id);
    }

    /**
     * @return array<string, mixed>
     */
    private function auditShape(User $user, string $role, Employee $employee): array
    {
        // Sengaja tanpa password maupun hash-nya.
        return [
            'username' => $user->username,
            'role' => $role,
            'employee_id' => $employee->id,
            'employee_code' => $employee->employee_code,
            'division_id' => $user->division_id,
            'is_active' => true,
            'must_change_password' => true,
        ];
    }

    /**
     * @param  array<string, mixed>|null  $oldData
     * @param  array<string, mixed>|null  $newData
     */
    private function writeAudit(User $actor, string $action, int $recordId, ?array $oldData, ?array $newData): void
    {
        (new AuditLog)->forceFill([
            'user_id' => $actor->id,
            'action' => $action,
            'table_name' => 'users',
            'record_id' => $recordId,
            'old_data' => $oldData,
            'new_data' => $newData,
            'ip_address' => request()?->ip(),
            'user_agent' => request()?->userAgent(),
        ])->save();
    }

    /**
     * Pelanggaran UNIQUE dari balapan dua permintaan diubah menjadi 409 yang ramah.
     *
     * @template T
     *
     * @param  callable(): T  $callback
     * @return T
     */
    private function guardUnique(callable $callback): mixed
    {
        try {
            return $callback();
        } catch (QueryException $exception) {
            if (in_array((string) $exception->getCode(), ['23000', '23505'], true)) {
                throw new ConflictHttpException('Data bentrok dengan akun yang sudah ada. Satu karyawan hanya boleh memiliki satu akun dan username harus unik.');
            }

            throw $exception;
        }
    }
}
