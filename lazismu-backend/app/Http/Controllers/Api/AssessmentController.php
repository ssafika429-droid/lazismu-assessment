<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\IndexAssessmentRequest;
use App\Http\Requests\Api\StoreAssessmentQuestionAnswersRequest;
use App\Http\Requests\Api\StoreAssessmentRequest;
use App\Http\Resources\Api\AssessmentResource;
use App\Models\Assessment;
use App\Models\User;
use App\Services\Assessment\AssessmentAnswerService;
use App\Services\Assessment\AssessmentService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\Response;

class AssessmentController extends Controller
{
    public function index(IndexAssessmentRequest $request): AnonymousResourceCollection
    {
        $filters = $request->validated();
        $assessments = $this->visibleAssessments($request->user())
            ->with([
                'employee:id,employee_code,name,position,status,division_id,created_at,updated_at',
                'employee.division:id,code,name',
                'assessmentType:id,code,name',
                'period:id,name,start_date,end_date',
                'attendance',
                'promotionDetail.currentDivision:id,name',
                'promotionDetail.proposedDivision:id,name',
                'reviews' => fn ($query) => $query->with('reviewer:id,name')->orderBy('id'),
            ])
            ->when(
                isset($filters['employee_id']),
                fn (Builder $query) => $query->where('employee_id', $filters['employee_id']),
            )
            ->when(
                isset($filters['assessment_type_id']),
                fn (Builder $query) => $query->where('assessment_type_id', $filters['assessment_type_id']),
            )
            ->when(
                isset($filters['assessment_type']),
                fn (Builder $query) => $query->whereHas(
                    'assessmentType',
                    fn (Builder $typeQuery) => $typeQuery->where('code', $filters['assessment_type']),
                ),
            )
            ->when(
                array_key_exists('assessment_period_id', $filters),
                fn (Builder $query) => $query->where('assessment_period_id', $filters['assessment_period_id']),
            )
            ->when(isset($filters['status']), fn (Builder $query) => $query->where('status', $filters['status']))
            ->when(
                isset($filters['search']),
                function (Builder $query) use ($filters): void {
                    $term = '%'.$filters['search'].'%';
                    $query->where(function (Builder $searchQuery) use ($term): void {
                        $searchQuery
                            ->where('assessment_code', 'like', $term)
                            ->orWhereHas('employee', fn (Builder $employeeQuery) => $employeeQuery
                                ->where('name', 'like', $term)
                                ->orWhere('employee_code', 'like', $term)
                                ->orWhere('position', 'like', $term)
                                ->orWhereHas('division', fn (Builder $divisionQuery) => $divisionQuery
                                    ->where('name', 'like', $term)));
                    });
                },
            )
            ->orderByDesc('id')
            ->paginate($filters['per_page'] ?? 15)
            ->withQueryString();

        return AssessmentResource::collection($assessments)
            ->additional(['message' => 'Daftar asesmen berhasil diambil.']);
    }

    public function show(Request $request, Assessment $assessment): JsonResponse
    {
        $assessment = $this->visibleAssessments($request->user())
            ->with($this->detailRelations($request->user()))
            ->findOrFail($assessment->id);

        return response()->json([
            'message' => 'Detail asesmen berhasil diambil.',
            'data' => AssessmentResource::make($assessment),
        ]);
    }

    public function questionnaire(Request $request, Assessment $assessment): JsonResponse
    {
        $assessment = $this->visibleAssessments($request->user())
            ->with(['questionSnapshots' => $this->questionSnapshotsQuery()])
            ->findOrFail($assessment->id);

        return response()->json([
            'message' => 'Questionnaire asesmen berhasil diambil.',
            'data' => AssessmentResource::make($assessment),
        ]);
    }

    public function updateQuestionAnswers(
        StoreAssessmentQuestionAnswersRequest $request,
        Assessment $assessment,
        AssessmentAnswerService $answerService,
    ): JsonResponse {
        $data = $request->validated();
        $assessment = $answerService->save(
            $request->user(),
            $assessment->id,
            $data['answers'],
            $data['revision_reason'] ?? null,
        );
        $assessment->load(['questionSnapshots' => $this->questionSnapshotsQuery()]);

        return response()->json([
            'message' => 'Jawaban asesmen berhasil disimpan.',
            'data' => AssessmentResource::make($assessment),
        ]);
    }

    public function store(StoreAssessmentRequest $request, AssessmentService $assessmentService): JsonResponse
    {
        $assessment = $assessmentService->create(
            $request->user(),
            $request->safe()->only(['employee_id', 'assessment_type_id', 'assessment_period_id']),
        );
        $assessment->load($this->detailRelations($request->user()));

        return response()->json([
            'message' => 'Asesmen berhasil dibuat.',
            'data' => AssessmentResource::make($assessment),
        ], Response::HTTP_CREATED);
    }

    public function destroy(Request $request, Assessment $assessment, AssessmentService $assessmentService): JsonResponse
    {
        $assessmentService->deleteDraft($request->user(), $assessment->id);

        return response()->json([
            'message' => 'Draft asesmen berhasil dihapus.',
        ]);
    }

    /**
     * Ringkasan jumlah asesmen (total, per status, per jenis) dalam satu permintaan,
     * dengan cakupan yang sama dengan daftar asesmen (Kadiv hanya divisinya sendiri).
     * Menggantikan belasan permintaan hitung per_page=1 dari dashboard.
     */
    public function summary(Request $request): JsonResponse
    {
        $base = $this->visibleAssessments($request->user());

        $byStatus = (clone $base)
            ->selectRaw('assessments.status as status, COUNT(*) as total')
            ->groupBy('assessments.status')
            ->pluck('total', 'status')
            ->map(fn ($total): int => (int) $total)
            ->all();

        $byType = (clone $base)
            ->join('assessment_types', 'assessment_types.id', '=', 'assessments.assessment_type_id')
            ->selectRaw('assessment_types.code as code, COUNT(*) as total')
            ->groupBy('assessment_types.code')
            ->pluck('total', 'code')
            ->map(fn ($total): int => (int) $total)
            ->all();

        return response()->json([
            'message' => 'Ringkasan asesmen berhasil diambil.',
            'data' => [
                'total' => array_sum($byStatus),
                'by_status' => $byStatus,
                'by_type' => $byType,
            ],
        ]);
    }

    private function visibleAssessments(User $user): Builder
    {
        $role = $user->role()->value('name');
        $this->ensureKadivHasAssignedDivision($user, $role);

        return Assessment::query()->when(
            $role === 'kadiv',
            fn (Builder $query) => $query->whereHas(
                'employee',
                fn (Builder $employeeQuery) => $employeeQuery->where('division_id', $user->division_id),
            ),
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function detailRelations(User $user): array
    {
        $relations = [
            'employee:id,employee_code,name,position,status,division_id,created_at,updated_at',
            'employee.division:id,code,name',
            'assessmentType:id,code,name',
            'period:id,name,start_date,end_date',
            'scores' => fn ($query) => $query
                ->with('indicator:id,indicator_code,name')
                ->orderBy('id'),
            'questionSnapshots' => $this->questionSnapshotsQuery(),
            'attendance',
            'promotionDetail.currentDivision:id,name',
            'promotionDetail.proposedDivision:id,name',
            'interview',
            'reviews' => fn ($query) => $query->with('reviewer:id,name')->orderBy('id'),
        ];

        if ($user->role()->value('name') !== 'manager') {
            $relations[] = 'tests';
            $relations['histories'] = fn ($query) => $query
                ->with('performer:id,name')
                ->orderBy('id');
        }

        return $relations;
    }

    private function questionSnapshotsQuery(): \Closure
    {
        return fn ($query) => $query
            ->with('answer')
            ->orderBy('display_order_snapshot')
            ->orderBy('id');
    }
}
