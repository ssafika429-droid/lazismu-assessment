<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\CorrectAssessmentScoreRequest;
use App\Http\Requests\Api\StoreAssessmentScoreRequest;
use App\Http\Resources\Api\AssessmentScoreResource;
use App\Http\Resources\Api\AssessmentScoringResource;
use App\Models\Assessment;
use App\Models\AssessmentScore;
use App\Models\AuditLog;
use App\Models\Indicator;
use App\Models\User;
use App\Services\Assessment\AssessmentScoringService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class AssessmentScoreController extends Controller
{
    public function index(Request $request, Assessment $assessment): JsonResponse
    {
        $assessment = $this->visibleAssessments($request->user())
            ->findOrFail($assessment->id);
        $questionSnapshots = $assessment->questionSnapshots()->orderBy('id')->get();
        $scoresQuery = $assessment->scores()->orderBy('id');

        if ($questionSnapshots->isEmpty()) {
            $scoresQuery->with('indicator:id,indicator_code,name');
        }

        $assessment->setRelation('scores', $scoresQuery->get());

        if ($questionSnapshots->isNotEmpty()) {
            $definitions = $questionSnapshots
                ->where('response_type_snapshot', 'SCORE')
                ->whereNotNull('indicator_id')
                ->unique('indicator_id')
                ->keyBy('indicator_id');
            $scores = $assessment->scores->keyBy('indicator_id');
            $items = $definitions->map(function ($snapshot, int|string $indicatorId) use ($scores): array {
                $score = $scores->get($indicatorId);

                return [
                    'id' => $score?->id,
                    'indicator' => [
                        'id' => (int) $indicatorId,
                        'code' => $snapshot->indicator_code_snapshot,
                        'name' => $snapshot->indicator_name_snapshot,
                    ],
                    'score' => $score?->score,
                    'scale_min' => $score?->scale_min_snapshot ?? $snapshot->indicator_scale_min_snapshot,
                    'scale_max' => $score?->scale_max_snapshot ?? $snapshot->indicator_scale_max_snapshot,
                    'weight' => $score?->weight_snapshot ?? $snapshot->indicator_weight_snapshot,
                    'weighted_score' => $score?->weighted_score,
                    'notes' => $score?->notes,
                    'scored_at' => $score?->scored_at?->toISOString(),
                ];
            })->values()->all();

            return response()->json([
                'message' => 'Skor asesmen berhasil diambil.',
                'data' => AssessmentScoringResource::make([
                    'assessment' => $assessment,
                    'indicators' => $items,
                ]),
            ]);
        }

        $snapshot = AuditLog::query()
            ->where('table_name', 'assessments')
            ->where('record_id', $assessment->id)
            ->where('action', 'INDICATOR_SNAPSHOT')
            ->latest('id')
            ->first()?->new_data['indicators'] ?? [];

        $scores = $assessment->scores->keyBy('indicator_id');
        $indicatorIds = collect($snapshot)
            ->pluck('id')
            ->merge($scores->keys())
            ->unique()
            ->values();
        $indicators = Indicator::query()
            ->whereKey($indicatorIds)
            ->get(['id', 'indicator_code', 'name'])
            ->keyBy('id');
        $definitions = collect($snapshot)->keyBy('id');

        $items = $indicatorIds->map(function (int $indicatorId) use ($definitions, $indicators, $scores): array {
            $definition = $definitions->get($indicatorId, []);
            $score = $scores->get($indicatorId);

            return [
                'id' => $score?->id,
                'indicator' => $indicators->get($indicatorId) === null ? null : [
                    'id' => $indicatorId,
                    'code' => $indicators->get($indicatorId)->indicator_code,
                    'name' => $indicators->get($indicatorId)->name,
                ],
                'score' => $score?->score,
                'scale_min' => $score?->scale_min_snapshot ?? $definition['scale_min'] ?? null,
                'scale_max' => $score?->scale_max_snapshot ?? $definition['scale_max'] ?? null,
                'weight' => $score?->weight_snapshot ?? $definition['weight'] ?? null,
                'weighted_score' => $score?->weighted_score,
                'notes' => $score?->notes,
                'scored_at' => $score?->scored_at?->toISOString(),
            ];
        })->all();

        return response()->json([
            'message' => 'Skor asesmen berhasil diambil.',
            'data' => AssessmentScoringResource::make([
                'assessment' => $assessment,
                'indicators' => $items,
            ]),
        ]);
    }

    public function store(
        StoreAssessmentScoreRequest $request,
        Assessment $assessment,
        AssessmentScoringService $scoringService,
    ): JsonResponse {
        $data = $request->safe()->only(['indicator_id', 'score', 'notes']);
        $score = DB::transaction(function () use ($assessment, $data, $request, $scoringService): AssessmentScore {
            $lockedAssessment = Assessment::query()
                ->lockForUpdate()
                ->findOrFail($assessment->id);

            if ($lockedAssessment->scores()->where('indicator_id', $data['indicator_id'])->exists()) {
                throw ValidationException::withMessages([
                    'indicator_id' => 'Skor indikator sudah tercatat. Gunakan endpoint koreksi saat asesmen berstatus PERLU_REVISI.',
                ]);
            }

            return $scoringService->recordScore(
                $request->user(),
                $lockedAssessment->id,
                (int) $data['indicator_id'],
                $data['score'],
                $data['notes'] ?? null,
            );
        });
        $score->load('indicator:id,indicator_code,name');
        $assessment->refresh();

        return response()->json([
            'message' => 'Skor berhasil disimpan.',
            'data' => [
                'score' => AssessmentScoreResource::make($score),
                'summary' => [
                    'total_score' => $assessment->total_score,
                    'average_score' => $assessment->average_score,
                    'score_percentage' => $assessment->score_percentage,
                ],
            ],
        ], Response::HTTP_CREATED);
    }

    public function update(
        CorrectAssessmentScoreRequest $request,
        Assessment $assessment,
        AssessmentScore $score,
        AssessmentScoringService $scoringService,
    ): JsonResponse {
        abort_unless((int) $score->assessment_id === (int) $assessment->id, Response::HTTP_NOT_FOUND);

        $data = $request->safe()->only(['score', 'notes']);
        $correctedScore = $scoringService->recordScore(
            $request->user(),
            $assessment->id,
            (int) $score->indicator_id,
            $data['score'],
            $data['notes'] ?? null,
        );
        $correctedScore->load('indicator:id,indicator_code,name');
        $assessment->refresh();

        return response()->json([
            'message' => 'Koreksi skor berhasil disimpan.',
            'data' => [
                'score' => AssessmentScoreResource::make($correctedScore),
                'summary' => [
                    'total_score' => $assessment->total_score,
                    'average_score' => $assessment->average_score,
                    'score_percentage' => $assessment->score_percentage,
                ],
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
}
