<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreAssessmentAttendanceRequest;
use App\Http\Resources\Api\AssessmentAttendanceResource;
use App\Models\Assessment;
use App\Models\User;
use App\Services\Assessment\AssessmentAttendanceService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssessmentAttendanceController extends Controller
{
    public function show(Request $request, Assessment $assessment): JsonResponse
    {
        $assessment = $this->visibleAssessments($request->user())
            ->with('attendance')
            ->findOrFail($assessment->id);

        return response()->json([
            'message' => 'Data attendance asesmen berhasil diambil.',
            'data' => $assessment->attendance === null
                ? null
                : AssessmentAttendanceResource::make($assessment->attendance),
        ]);
    }

    public function update(
        StoreAssessmentAttendanceRequest $request,
        Assessment $assessment,
        AssessmentAttendanceService $attendanceService,
    ): JsonResponse {
        $attendance = $attendanceService->save(
            $request->user(),
            $assessment->id,
            $request->safe()->all(),
        );

        return response()->json([
            'message' => 'Data attendance asesmen berhasil disimpan.',
            'data' => AssessmentAttendanceResource::make($attendance),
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
