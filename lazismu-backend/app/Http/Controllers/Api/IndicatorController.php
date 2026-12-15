<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreIndicatorRequest;
use App\Http\Requests\Api\UpdateIndicatorRequest;
use App\Http\Resources\Api\IndicatorResource;
use App\Models\AssessmentType;
use App\Models\Indicator;
use App\Models\User;
use App\Services\QuestionBank\QuestionBankIndicatorService;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class IndicatorController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'assessment_type' => ['sometimes', 'required', 'string', Rule::in(AssessmentType::CODES)],
        ]);

        $indicators = Indicator::query()
            ->with('assessmentType:id,code,name')
            ->where('is_active', true)
            ->when(
                isset($filters['assessment_type']),
                fn (Builder $query) => $query->whereHas(
                    'assessmentType',
                    fn (Builder $typeQuery) => $typeQuery->where('code', $filters['assessment_type']),
                ),
            )
            ->orderBy('assessment_type_id')
            ->orderBy('display_order')
            ->orderBy('id')
            ->get();

        return IndicatorResource::collection($indicators)
            ->additional(['message' => 'Daftar indikator berhasil diambil.']);
    }

    public function store(
        StoreIndicatorRequest $request,
        QuestionBankIndicatorService $service,
    ): JsonResponse {
        $indicator = $service->create($this->actor($request), $request->validated());

        return response()->json([
            'message' => 'Indikator berhasil ditambahkan.',
            'data' => IndicatorResource::make($indicator),
        ], Response::HTTP_CREATED);
    }

    public function update(
        UpdateIndicatorRequest $request,
        Indicator $indicator,
        QuestionBankIndicatorService $service,
    ): JsonResponse {
        $indicator = $service->update(
            $this->actor($request),
            $indicator,
            $request->safe()->only([
                'name',
                'description',
                'weight',
                'scale_min',
                'scale_max',
                'display_order',
            ]),
        );

        return response()->json([
            'message' => 'Indikator berhasil diperbarui.',
            'data' => IndicatorResource::make($indicator),
        ]);
    }

    public function destroy(
        Request $request,
        Indicator $indicator,
        QuestionBankIndicatorService $service,
    ): JsonResponse {
        $service->deactivate($this->actor($request), $indicator);

        return response()->json([
            'message' => 'Indikator berhasil dinonaktifkan. Riwayat asesmen tetap dipertahankan.',
        ]);
    }

    private function actor(Request $request): User
    {
        $actor = $request->user();

        if (! $actor instanceof User) {
            throw new AuthenticationException;
        }

        return $actor;
    }
}
