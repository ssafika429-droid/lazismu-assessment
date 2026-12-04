<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\DivisionReportResource;
use App\Models\Assessment;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class ReportController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'search' => ['sometimes', 'string', 'max:100'],
            'assessment_type_code' => ['sometimes', 'string', 'exists:assessment_types,code'],
            'status' => [
                'sometimes',
                'string',
                Rule::in([
                    'DRAFT',
                    'DIAJUKAN',
                    'REVIEW_KADIV',
                    'REVIEW_MANAGER',
                    'PERLU_REVISI',
                    'DISETUJUI',
                    'DITOLAK',
                    'SELESAI',
                ]),
            ],
        ]);

        /** @var User $user */
        $user = $request->user();
        $divisionId = $user->division_id;
        $role = $user->role()->value('name');

        $this->ensureKadivHasAssignedDivision($user, $role);

        $assessments = Assessment::query()
            ->when(isset($filters['assessment_type_code']), fn (Builder $query) => $query->whereHas(
                'assessmentType',
                fn (Builder $query) => $query->where('code', $filters['assessment_type_code']),
            ))
            ->when(isset($filters['status']), fn (Builder $query) => $query->where('status', $filters['status']))
            ->when(isset($filters['search']), function (Builder $query) use ($filters): void {
                $search = $filters['search'];

                $query->where(function (Builder $query) use ($search): void {
                    $query->where('assessment_code', 'like', "%{$search}%")
                        ->orWhereHas('employee', fn (Builder $query) => $query
                            ->where('name', 'like', "%{$search}%")
                            ->orWhere('employee_code', 'like', "%{$search}%")
                            ->orWhere('position', 'like', "%{$search}%")
                            ->orWhereHas('division', fn (Builder $query) => $query
                                ->where('name', 'like', "%{$search}%")))
                        ->orWhereHas('promotionDetail', fn (Builder $query) => $query
                            ->where('current_position', 'like', "%{$search}%")
                            ->orWhere('proposed_position', 'like', "%{$search}%")
                            ->orWhereHas('currentDivision', fn (Builder $query) => $query
                                ->where('name', 'like', "%{$search}%"))
                            ->orWhereHas('proposedDivision', fn (Builder $query) => $query
                                ->where('name', 'like', "%{$search}%")));
                });
            })
            ->when($role === 'kadiv', fn (Builder $query) => $query->whereHas(
                'employee',
                fn (Builder $query) => $query->where('division_id', $divisionId),
            ))
            ->with([
                'employee:id,employee_code,name,position,division_id,created_at,updated_at',
                'employee.division:id,code,name',
                'assessmentType:id,code,name',
                'attendance:assessment_id,attendance_percentage',
                'promotionDetail.currentDivision:id,code,name',
                'promotionDetail.proposedDivision:id,code,name',
                'reviews' => fn (HasMany $query) => $query
                    ->orderByDesc('reviewed_at')
                    ->orderByDesc('id'),
            ])
            ->orderByDesc('id')
            ->paginate((int) ($filters['per_page'] ?? 15))
            ->withQueryString();

        return DivisionReportResource::collection($assessments)
            ->additional(['message' => 'Laporan asesmen berhasil diambil.']);
    }
}
