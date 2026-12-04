<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreAssessmentTestRequest;
use App\Http\Resources\Api\AssessmentTestResource;
use App\Models\Assessment;
use App\Models\User;
use App\Services\Assessment\AssessmentService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssessmentTestController extends Controller
{
    public function show(Request $request, Assessment $assessment): JsonResponse
    {
        $assessment = $this->visibleAssessments($request->user())
            ->with('tests')
            ->findOrFail($assessment->id);

        return response()->json([
            'message' => 'Data tes asesmen berhasil diambil.',
            'data' => $assessment->tests === null
                ? null
                : AssessmentTestResource::make($assessment->tests),
        ]);
    }

    public function update(
        StoreAssessmentTestRequest $request,
        Assessment $assessment,
        AssessmentService $assessmentService,
    ): JsonResponse {
        $tests = $assessmentService->saveTests(
            $request->user(),
            $assessment->id,
            $request->safe()->only(StoreAssessmentTestRequest::FIELDS),
        );

        return response()->json([
            'message' => 'Data tes asesmen berhasil disimpan.',
            'data' => AssessmentTestResource::make($tests),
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
}
