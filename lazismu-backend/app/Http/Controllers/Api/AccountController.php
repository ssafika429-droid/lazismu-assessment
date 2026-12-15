<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\AccountResource;
use App\Models\Employee;
use App\Models\User;
use App\Services\Account\AccountService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Validation\Rule;

/**
 * Kelola Akun (khusus SDA; dijaga middleware role:sda dan dicek ulang di AccountService).
 */
class AccountController extends Controller
{
    public function __construct(private readonly AccountService $accounts) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'role' => ['nullable', Rule::in(AccountService::ROLES)],
            'status' => ['nullable', Rule::in(['active', 'inactive'])],
            'linked' => ['nullable', Rule::in(['yes', 'no'])],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $page = $this->accounts->list($request->user(), $filters);

        return response()->json([
            'data' => AccountResource::collection($page->getCollection())->resolve($request),
            'meta' => $this->meta($page),
        ]);
    }

    /**
     * Pencarian identitas karyawan untuk dipilih SDA (kode karyawan atau nama).
     */
    public function employees(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $page = $this->accounts->searchEmployees($request->user(), (string) ($validated['search'] ?? ''), (int) ($validated['per_page'] ?? 15));

        return response()->json([
            'data' => $page->getCollection()->map(fn (Employee $employee): array => [
                'id' => $employee->id,
                'employee_code' => $employee->employee_code,
                'name' => $employee->name,
                'position' => $employee->position,
                'status' => $employee->status,
                'division' => $employee->division === null ? null : ['id' => $employee->division->id, 'name' => $employee->division->name],
                'account' => $employee->account === null ? null : [
                    'id' => $employee->account->id,
                    'username' => $employee->account->username,
                    'is_active' => (bool) $employee->account->is_active,
                    'role' => $employee->account->role?->display_name,
                ],
            ])->values(),
            'meta' => $this->meta($page),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'employee_id' => ['required', 'integer', 'min:1'],
            'role' => ['required', 'string', Rule::in(AccountService::ROLES)],
        ]);

        $result = $this->accounts->create($request->user(), (int) $validated['employee_id'], $validated['role']);

        return $this->withSecret([
            'message' => 'Akun berhasil dibuat. Catat password sementara; password tidak akan ditampilkan lagi.',
            'data' => (new AccountResource($result['user']))->resolve($request),
            'temporary_password' => $result['password'],
            'email_copied' => $result['email_copied'],
        ], 201);
    }

    public function link(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate(['employee_id' => ['required', 'integer', 'min:1']]);

        return $this->account($request, $this->accounts->link($request->user(), $user, (int) $validated['employee_id']), 'Akun berhasil ditautkan ke data karyawan.');
    }

    public function unlink(Request $request, User $user): JsonResponse
    {
        return $this->account($request, $this->accounts->unlink($request->user(), $user), 'Tautan akun ke data karyawan dilepas.');
    }

    public function updateRole(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate(['role' => ['required', 'string', Rule::in(AccountService::ROLES)]]);

        return $this->account($request, $this->accounts->changeRole($request->user(), $user, $validated['role']), 'Peran akun diperbarui. Pengguna harus masuk kembali.');
    }

    public function resetAccess(Request $request, User $user): JsonResponse
    {
        $result = $this->accounts->resetAccess($request->user(), $user);

        return $this->withSecret([
            'message' => 'Akses direset. Catat password sementara; password tidak akan ditampilkan lagi.',
            'data' => (new AccountResource($result['user']))->resolve($request),
            'temporary_password' => $result['password'],
        ]);
    }

    public function deactivate(Request $request, User $user): JsonResponse
    {
        return $this->account($request, $this->accounts->deactivate($request->user(), $user), 'Akun dinonaktifkan. Riwayat asesmen tetap tersimpan.');
    }

    public function activate(Request $request, User $user): JsonResponse
    {
        return $this->account($request, $this->accounts->activate($request->user(), $user), 'Akun diaktifkan kembali.');
    }

    private function account(Request $request, User $user, string $message): JsonResponse
    {
        return response()->json([
            'message' => $message,
            'data' => (new AccountResource($user))->resolve($request),
        ]);
    }

    /**
     * Respons yang memuat password sementara tidak boleh disimpan cache apa pun.
     *
     * @param  array<string, mixed>  $payload
     */
    private function withSecret(array $payload, int $status = 200): JsonResponse
    {
        return response()->json($payload, $status)->withHeaders([
            'Cache-Control' => 'no-store, private',
            'Pragma' => 'no-cache',
        ]);
    }

    /**
     * @return array<string, int>
     */
    private function meta(LengthAwarePaginator $page): array
    {
        return [
            'current_page' => $page->currentPage(),
            'last_page' => $page->lastPage(),
            'per_page' => $page->perPage(),
            'total' => $page->total(),
        ];
    }
}
