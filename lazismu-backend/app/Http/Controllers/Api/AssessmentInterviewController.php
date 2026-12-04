<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreAssessmentInterviewRequest;
use App\Http\Resources\Api\AssessmentInterviewResource;
use App\Models\Assessment;
use App\Models\User;
use App\Services\Assessment\AssessmentService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssessmentInterviewController extends Controller
{
    public function show(Request $request, Assessment $assessment): JsonResponse
    {
        $assessment = $this->visibleAssessments($request->user())
            ->with('interview')
            ->findOrFail($assessment->id);

        return response()->json([
            'message' => 'Data wawancara asesmen berhasil diambil.',
            'data' => $assessment->interview === null
                ? null
                : AssessmentInterviewResource::make($assessment->interview),
        ]);
    }

    public function update(
        StoreAssessmentInterviewRequest $request,
        Assessment $assessment,
        AssessmentService $assessmentService,
    ): JsonResponse {
        $interview = $assessmentService->saveInterview(
            $request->user(),
            $assessment->id,
            $request->safe()->only(StoreAssessmentInterviewRequest::FIELDS),
        );

        return response()->json([
            'message' => 'Data wawancara asesmen berhasil disimpan.',
            'data' => AssessmentInterviewResource::make($interview),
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
