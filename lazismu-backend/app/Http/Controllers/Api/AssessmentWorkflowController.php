<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ReviewAssessmentRequest;
use App\Http\Requests\Api\StoreAssessmentReviewDetailsRequest;
use App\Http\Resources\Api\AssessmentResource;
use App\Models\Assessment;
use App\Services\Assessment\AssessmentWorkflowService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AssessmentWorkflowController extends Controller
{
    public function submit(
        Request $request,
        Assessment $assessment,
        AssessmentWorkflowService $workflowService,
    ): JsonResponse {
        $updatedAssessment = $workflowService->submit($request->user(), $assessment->id);

        return $this->response($updatedAssessment, 'Asesmen berhasil diajukan.');
    }

    public function kadivReview(
        ReviewAssessmentRequest $request,
        Assessment $assessment,
        AssessmentWorkflowService $workflowService,
    ): JsonResponse {
        return $this->review($request, $assessment, $workflowService);
    }

    public function managerReview(
        ReviewAssessmentRequest $request,
        Assessment $assessment,
        AssessmentWorkflowService $workflowService,
    ): JsonResponse {
        return $this->review($request, $assessment, $workflowService);
    }

    public function requestRevision(
        StoreAssessmentReviewDetailsRequest $request,
        Assessment $assessment,
        AssessmentWorkflowService $workflowService,
    ): JsonResponse {
        return $this->reviewWithAction($request, $assessment, $workflowService, 'REVISION');
    }

    public function reject(
        StoreAssessmentReviewDetailsRequest $request,
        Assessment $assessment,
        AssessmentWorkflowService $workflowService,
    ): JsonResponse {
        return $this->reviewWithAction($request, $assessment, $workflowService, 'REJECT');
    }

    public function approve(
        StoreAssessmentReviewDetailsRequest $request,
        Assessment $assessment,
        AssessmentWorkflowService $workflowService,
    ): JsonResponse {
        return $this->reviewWithAction($request, $assessment, $workflowService, 'APPROVE');
    }

    public function complete(
        Request $request,
        Assessment $assessment,
        AssessmentWorkflowService $workflowService,
    ): JsonResponse {
        $updatedAssessment = $workflowService->close($request->user(), $assessment->id);

        return $this->response($updatedAssessment, 'Asesmen berhasil ditutup.');
    }

    private function review(
        ReviewAssessmentRequest $request,
        Assessment $assessment,
        AssessmentWorkflowService $workflowService,
    ): JsonResponse {
        $updatedAssessment = $workflowService->review(
            $request->user(),
            $assessment->id,
            $request->safe()->only(['action', 'comments', 'notes']),
        );

        return $this->response($updatedAssessment, 'Review asesmen berhasil disimpan.');
    }

    private function reviewWithAction(
        StoreAssessmentReviewDetailsRequest $request,
        Assessment $assessment,
        AssessmentWorkflowService $workflowService,
        string $action,
    ): JsonResponse {
        $updatedAssessment = $workflowService->review($request->user(), $assessment->id, [
            ...$request->safe()->only(['comments', 'notes']),
            'action' => $action,
        ]);

        return $this->response($updatedAssessment, 'Review asesmen berhasil disimpan.');
    }

    private function response(Assessment $assessment, string $message): JsonResponse
    {
        return response()->json([
            'message' => $message,
            'data' => AssessmentResource::make($assessment),
        ], Response::HTTP_OK);
    }
}
