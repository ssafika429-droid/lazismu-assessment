<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreAssessmentPromotionRequest;
use App\Models\Assessment;
use App\Models\PromotionDetail;
use App\Models\User;
use App\Services\Assessment\AssessmentPromotionService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssessmentPromotionController extends Controller
{
    public function show(Request $request, Assessment $assessment): JsonResponse
    {
        $assessment = $this->visibleAssessments($request->user())
            ->with(['promotionDetail.currentDivision:id,code,name', 'promotionDetail.proposedDivision:id,code,name'])
            ->findOrFail($assessment->id);

        return response()->json([
            'message' => 'Data jabatan tujuan berhasil diambil.',
            'data' => $assessment->promotionDetail === null ? null : $this->payload($assessment->promotionDetail),
        ]);
    }

    public function update(
        StoreAssessmentPromotionRequest $request,
        Assessment $assessment,
        AssessmentPromotionService $service,
    ): JsonResponse {
        $detail = $service->save($request->user(), $assessment->id, $request->safe()->all());
        $detail->load('currentDivision:id,code,name', 'proposedDivision:id,code,name');

        return response()->json([
            'message' => 'Jabatan tujuan berhasil disimpan.',
            'data' => $this->payload($detail),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(PromotionDetail $detail): array
    {
        $division = fn ($model): ?array => $model === null ? null : ['id' => $model->id, 'code' => $model->code, 'name' => $model->name];

        return [
            'current_position' => $detail->current_position,
            'proposed_position' => $detail->proposed_position,
            'current_division' => $division($detail->currentDivision),
            'proposed_division' => $division($detail->proposedDivision),
            'recommendation' => $detail->recommendation,
        ];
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
