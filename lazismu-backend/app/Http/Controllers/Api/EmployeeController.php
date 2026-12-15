<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreEmployeeRequest;
use App\Http\Requests\Api\UpdateEmployeeRequest;
use App\Http\Resources\Api\EmployeeOptionResource;
use App\Http\Resources\Api\EmployeeResource;
use App\Models\Employee;
use App\Models\EmployeeStatusHistory;
use App\Models\User;
use App\Support\AssessmentParticipantScope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class EmployeeController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['sometimes', 'string', 'max:100'],
            'division_id' => ['sometimes', 'integer', 'min:1', 'exists:divisions,id'],
            'status' => ['sometimes', 'string', 'max:50'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);
        $user = $request->user();
        $role = $user->role()->value('name');
        $this->ensureKadivHasAssignedDivision($user, $role);

        if (
            $role === 'kadiv'
            && isset($filters['division_id'])
            && (int) $filters['division_id'] !== (int) $user->division_id
        ) {
            abort(Response::HTTP_NOT_FOUND);
        }

        $employees = Employee::query()
            ->with('division:id,code,name')
            ->when(
                $role === 'kadiv',
                fn (Builder $query) => $query->where('division_id', $user->division_id),
            )
            ->when(isset($filters['division_id']), fn (Builder $query) => $query->where('division_id', $filters['division_id']))
            ->when(isset($filters['status']), fn (Builder $query) => $query->where('status', $filters['status']))
            ->when(isset($filters['search']), function (Builder $query) use ($filters): void {
                $term = '%'.$filters['search'].'%';
                $query->where(function (Builder $searchQuery) use ($term): void {
                    $searchQuery
                        ->where('employee_code', 'like', $term)
                        ->orWhere('name', 'like', $term)
                        ->orWhere('position', 'like', $term)
                        ->orWhere('email', 'like', $term)
                        ->orWhere('education', 'like', $term);
                });
            })
            ->orderBy('id')
            ->paginate($filters['per_page'] ?? 15)
            ->withQueryString();

        return EmployeeResource::collection($employees)
            ->additional(['message' => 'Daftar employee berhasil diambil.']);
    }

    public function count(): JsonResponse
    {
        return response()->json([
            'data' => ['total' => Employee::query()->count()],
        ]);
    }

    public function options(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['sometimes', 'string', 'max:100'],
            'assessment_type' => [
                'sometimes',
                'string',
                Rule::in(array_keys(AssessmentParticipantScope::STATUSES_BY_TYPE)),
            ],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $employees = Employee::query()
            ->when(
                isset($filters['assessment_type']),
                fn (Builder $query) => $query->whereIn(
                    'status',
                    AssessmentParticipantScope::statusesFor($filters['assessment_type']),
                ),
            )
            ->select([
                'id',
                'employee_code',
                'name',
                'position',
                'division_id',
                'status',
                'education',
                'created_at',
                'updated_at',
            ])
            ->with('division:id,name')
            ->when(isset($filters['search']), function (Builder $query) use ($filters): void {
                $term = '%'.$filters['search'].'%';
                $query->where(function (Builder $searchQuery) use ($term): void {
                    $searchQuery
                        ->where('employee_code', 'like', $term)
                        ->orWhere('name', 'like', $term)
                        ->orWhere('position', 'like', $term)
                        ->orWhere('email', 'like', $term)
                        ->orWhere('education', 'like', $term);
                });
            })
            ->orderBy('id')
            ->paginate($filters['per_page'] ?? 100)
            ->withQueryString();

        return EmployeeOptionResource::collection($employees)
            ->additional(['message' => 'Daftar opsi employee berhasil diambil.']);
    }

    public function show(Request $request, Employee $employee): JsonResponse
    {
        $user = $request->user();
        $user->loadMissing('role');

        $query = $this->visibleEmployees($user)->with('division:id,code,name');

        if (in_array($user->role?->name, ['sda', 'kadiv'], true)) {
            $query->with([
                'statusHistories' => fn ($query) => $query
                    ->with('changedBy:id,name')
                    ->orderByDesc('changed_at')
                    ->orderByDesc('id'),
            ]);
        }

        $employee = $query->findOrFail($employee->id);

        return response()->json([
            'message' => 'Detail employee berhasil diambil.',
            'data' => EmployeeResource::make($employee),
        ]);
    }

    public function store(StoreEmployeeRequest $request): JsonResponse
    {
        $employee = DB::transaction(function () use ($request): Employee {
            $employee = new Employee;
            $employee->fill($request->safe()->only([
                'employee_code',
                'name',
                'position',
                'division_id',
                'start_date',
                'phone',
                'email',
                'education',
                'gender',
                'notes',
            ]));
            $employee->status = $request->validated('status');
            $employee->created_by = $request->user()->id;
            $employee->save();

            $this->recordStatusChange(
                $employee,
                null,
                $employee->status,
                'Status awal saat data employee dibuat.',
                $request->user(),
            );

            return $employee;
        });

        $employee->load(['division:id,code,name', 'statusHistories.changedBy:id,name']);

        return response()->json([
            'message' => 'Employee berhasil dibuat.',
            'data' => EmployeeResource::make($employee),
        ], Response::HTTP_CREATED);
    }

    public function update(UpdateEmployeeRequest $request, Employee $employee): JsonResponse
    {
        $employee = DB::transaction(function () use ($request, $employee): Employee {
            $employee = Employee::query()->lockForUpdate()->findOrFail($employee->id);
            $oldStatus = $employee->status;
            $data = $request->safe()->only([
                'employee_code',
                'name',
                'position',
                'division_id',
                'start_date',
                'phone',
                'email',
                'education',
                'gender',
                'notes',
            ]);

            $employee->fill($data);

            if ($request->exists('status')) {
                $employee->status = $request->validated('status');
            }

            $employee->save();

            if ($employee->status !== $oldStatus) {
                if (blank($request->validated('status_change_reason'))) {
                    throw ValidationException::withMessages([
                        'status_change_reason' => 'Alasan perubahan status wajib diisi.',
                    ]);
                }

                $this->recordStatusChange(
                    $employee,
                    $oldStatus,
                    $employee->status,
                    $request->validated('status_change_reason'),
                    $request->user(),
                );
            }

            return $employee;
        });

        $employee->load([
            'division:id,code,name',
            'statusHistories' => fn ($query) => $query
                ->with('changedBy:id,name')
                ->orderByDesc('changed_at')
                ->orderByDesc('id'),
        ]);

        return response()->json([
            'message' => 'Employee berhasil diperbarui.',
            'data' => EmployeeResource::make($employee),
        ]);
    }

    public function destroy(Employee $employee): JsonResponse
    {
        return response()->json([
            'message' => 'Employee tidak dapat dihapus karena memiliki atau dapat memiliki data historis. Perbarui status employee melalui endpoint update.',
        ], Response::HTTP_CONFLICT);
    }

    private function visibleEmployees(User $user): Builder
    {
        $role = $user->role?->name ?? $user->role()->value('name');
        $this->ensureKadivHasAssignedDivision($user, $role);

        return Employee::query()->when(
            $role === 'kadiv',
            fn (Builder $query) => $query->where('division_id', $user->division_id),
        );
    }

    private function recordStatusChange(
        Employee $employee,
        ?string $oldStatus,
        string $newStatus,
        ?string $reason,
        User $actor,
    ): void {
        $history = new EmployeeStatusHistory;
        $history->forceFill([
            'employee_id' => $employee->id,
            'old_status' => $oldStatus,
            'new_status' => $newStatus,
            'reason' => $reason,
            'changed_by' => $actor->id,
        ])->save();
    }
}
