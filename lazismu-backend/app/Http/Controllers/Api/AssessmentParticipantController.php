<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Assessment;
use App\Models\AssessmentType;
use App\Models\Employee;
use App\Support\AssessmentParticipantScope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Daftar peserta penilaian yang dihitung otomatis dari data master karyawan.
 *
 * Endpoint ini hanya membaca data. Karyawan yang statusnya sesuai cakupan jenis
 * penilaian langsung tampil sebagai peserta; assessment baru dibuat saat SDA
 * memulai penilaian melalui endpoint assessment yang sudah ada.
 */
class AssessmentParticipantController extends Controller
{
    public const STATE_NOT_STARTED = 'not_started';

    public const STATE_IN_PROGRESS = 'in_progress';

    public const STATE_FINISHED = 'finished';

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'assessment_type' => [
                'required',
                'string',
                Rule::in(array_keys(AssessmentParticipantScope::STATUSES_BY_TYPE)),
            ],
            'state' => [
                'sometimes',
                'string',
                Rule::in([self::STATE_NOT_STARTED, self::STATE_IN_PROGRESS, self::STATE_FINISHED]),
            ],
            'search' => ['sometimes', 'string', 'max:100'],
            'division_id' => ['sometimes', 'integer', 'min:1', 'exists:divisions,id'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $type = AssessmentType::query()
            ->where('code', $filters['assessment_type'])
            ->first(['id', 'code', 'name', 'is_active']);
        $statuses = AssessmentParticipantScope::statusesFor($filters['assessment_type']);
        $typeId = $type === null ? null : (int) $type->id;

        $scope = fn (): Builder => $this->scopeQuery($statuses, $filters);

        $summary = [
            'total' => $scope()->count(),
            self::STATE_NOT_STARTED => $this->applyState($scope(), self::STATE_NOT_STARTED, $typeId)->count(),
            self::STATE_IN_PROGRESS => $this->applyState($scope(), self::STATE_IN_PROGRESS, $typeId)->count(),
            self::STATE_FINISHED => $this->applyState($scope(), self::STATE_FINISHED, $typeId)->count(),
        ];

        $query = $scope()
            ->with('division:id,code,name')
            ->when(
                $typeId !== null,
                fn (Builder $employees) => $employees->with([
                    'assessments' => fn ($assessments) => $assessments
                        ->where('assessment_type_id', $typeId)
                        ->orderByDesc('id')
                        ->select([
                            'id',
                            'assessment_code',
                            'employee_id',
                            'assessment_type_id',
                            'assessment_period_id',
                            'status',
                            'created_at',
                            'submitted_at',
                            'completed_at',
                        ]),
                ]),
            );

        if (isset($filters['state'])) {
            $query = $this->applyState($query, $filters['state'], $typeId);
        }

        $page = $query
            ->orderBy('name')
            ->orderBy('id')
            ->paginate($filters['per_page'] ?? 15)
            ->withQueryString();

        $items = $page->getCollection()->map(
            fn (Employee $employee): array => $this->participantData($employee, $typeId),
        )->values();

        return response()->json([
            'data' => $items,
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
            ],
            'scope' => [
                'assessment_type' => $type === null ? [
                    'id' => null,
                    'code' => $filters['assessment_type'],
                    'name' => null,
                    'is_active' => false,
                ] : [
                    'id' => (int) $type->id,
                    'code' => $type->code,
                    'name' => $type->name,
                    'is_active' => (bool) $type->is_active,
                ],
                'employee_statuses' => $statuses,
                // Assessment hanya dapat dimulai jika jenis asesmen ada, aktif, dan termasuk kontrak schema.
                'assessment_available' => $type !== null
                    && (bool) $type->is_active
                    && in_array($type->code, AssessmentType::CODES, true),
            ],
            'summary' => $summary,
            'message' => 'Daftar peserta penilaian berhasil diambil.',
        ]);
    }

    /**
     * @param  list<string>  $statuses
     * @param  array<string, mixed>  $filters
     */
    private function scopeQuery(array $statuses, array $filters): Builder
    {
        return Employee::query()
            ->whereIn('status', $statuses)
            ->when(
                isset($filters['division_id']),
                fn (Builder $query) => $query->where('division_id', $filters['division_id']),
            )
            ->when(isset($filters['search']), function (Builder $query) use ($filters): void {
                $term = '%'.$filters['search'].'%';
                $query->where(function (Builder $searchQuery) use ($term): void {
                    $searchQuery
                        ->where('employee_code', 'like', $term)
                        ->orWhere('name', 'like', $term)
                        ->orWhere('position', 'like', $term);
                });
            });
    }

    private function applyState(Builder $query, string $state, ?int $typeId): Builder
    {
        if ($typeId === null) {
            return $state === self::STATE_NOT_STARTED ? $query : $query->whereRaw('1 = 0');
        }

        $ofType = fn ($assessments) => $assessments->where('assessment_type_id', $typeId);
        $final = AssessmentParticipantScope::FINAL_ASSESSMENT_STATUSES;

        return match ($state) {
            self::STATE_NOT_STARTED => $query->whereDoesntHave('assessments', $ofType),
            self::STATE_IN_PROGRESS => $query->whereHas(
                'assessments',
                fn ($assessments) => $ofType($assessments)->whereNotIn('status', $final),
            ),
            self::STATE_FINISHED => $query
                ->whereHas('assessments', $ofType)
                ->whereDoesntHave(
                    'assessments',
                    fn ($assessments) => $ofType($assessments)->whereNotIn('status', $final),
                ),
        };
    }

    /**
     * @return array<string, mixed>
     */
    private function participantData(Employee $employee, ?int $typeId): array
    {
        $assessments = $typeId === null || ! $employee->relationLoaded('assessments')
            ? collect()
            : $employee->assessments;
        $final = AssessmentParticipantScope::FINAL_ASSESSMENT_STATUSES;
        $active = $assessments->first(
            fn (Assessment $assessment): bool => ! in_array($assessment->status, $final, true),
        );
        $current = $active ?? $assessments->first();

        $state = $assessments->isEmpty()
            ? self::STATE_NOT_STARTED
            : ($active !== null ? self::STATE_IN_PROGRESS : self::STATE_FINISHED);

        return [
            'employee' => [
                'id' => (int) $employee->id,
                'employee_code' => $employee->employee_code,
                'name' => $employee->name,
                'position' => $employee->position,
                'status' => $employee->status,
                'division' => $employee->division === null ? null : [
                    'id' => (int) $employee->division->id,
                    'name' => $employee->division->name,
                ],
            ],
            'state' => $state,
            'assessment_count' => $assessments->count(),
            'current_assessment' => $current === null ? null : [
                'id' => (int) $current->id,
                'assessment_code' => $current->assessment_code,
                'status' => $current->status,
                'assessment_period_id' => $current->assessment_period_id === null
                    ? null
                    : (int) $current->assessment_period_id,
                'created_at' => $current->created_at?->toISOString(),
                'submitted_at' => $current->submitted_at?->toISOString(),
                'completed_at' => $current->completed_at?->toISOString(),
            ],
        ];
    }
}
