<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\IndexQuestionBankQuestionRequest;
use App\Http\Requests\Api\IndexQuestionBankVersionsRequest;
use App\Http\Requests\Api\StoreQuestionBankQuestionRequest;
use App\Http\Resources\Api\QuestionBankQuestionResource;
use App\Http\Resources\Api\QuestionVersionResource;
use App\Models\Question;
use App\Models\User;
use App\Services\QuestionBank\QuestionBankQuestionService;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\Response;

class QuestionBankQuestionController extends Controller
{
    public function index(
        IndexQuestionBankQuestionRequest $request,
        QuestionBankQuestionService $service,
    ): AnonymousResourceCollection {
        $questions = $service->listQuestions(
            $this->actor($request),
            $request->validated(),
        );

        return QuestionBankQuestionResource::collection($questions)
            ->additional(['message' => 'Daftar pertanyaan berhasil diambil.']);
    }

    public function store(
        StoreQuestionBankQuestionRequest $request,
        QuestionBankQuestionService $service,
    ): JsonResponse {
        $data = $request->validated();
        $question = $service->createQuestion(
            $this->actor($request),
            $data['prompt'],
            $data['response_type'],
            $data['scale_min'] ?? null,
            $data['scale_max'] ?? null,
        );

        return response()->json([
            'message' => 'Pertanyaan berhasil dibuat.',
            'data' => QuestionBankQuestionResource::make($question),
        ], Response::HTTP_CREATED);
    }

    public function show(
        Request $request,
        Question $question,
        QuestionBankQuestionService $service,
    ): JsonResponse {
        $question = $service->showQuestion($this->actor($request), (int) $question->id);

        return response()->json([
            'message' => 'Detail pertanyaan berhasil diambil.',
            'data' => QuestionBankQuestionResource::make($question),
        ]);
    }

    public function versions(
        IndexQuestionBankVersionsRequest $request,
        Question $question,
        QuestionBankQuestionService $service,
    ): AnonymousResourceCollection {
        $versions = $service->listVersions(
            $this->actor($request),
            (int) $question->id,
            (int) ($request->validated('per_page') ?? 15),
        );

        return QuestionVersionResource::collection($versions)
            ->additional(['message' => 'Daftar versi pertanyaan berhasil diambil.']);
    }

    public function storeVersion(
        StoreQuestionBankQuestionRequest $request,
        Question $question,
        QuestionBankQuestionService $service,
    ): JsonResponse {
        $data = $request->validated();
        $version = $service->createVersion(
            $this->actor($request),
            (int) $question->id,
            $data['prompt'],
            $data['response_type'],
            $data['scale_min'] ?? null,
            $data['scale_max'] ?? null,
        );

        return response()->json([
            'message' => 'Versi pertanyaan berhasil dibuat.',
            'data' => QuestionVersionResource::make($version),
        ], Response::HTTP_CREATED);
    }

    public function archive(
        Request $request,
        Question $question,
        QuestionBankQuestionService $service,
    ): JsonResponse {
        $question = $service->archiveQuestion($this->actor($request), (int) $question->id);
        $question->load('latestVersion');

        return response()->json([
            'message' => 'Pertanyaan berhasil diarsipkan.',
            'data' => QuestionBankQuestionResource::make($question),
        ]);
    }

    public function destroy(
        Request $request,
        Question $question,
        QuestionBankQuestionService $service,
    ): JsonResponse {
        $service->deleteQuestion($this->actor($request), (int) $question->id);

        return response()->json([
            'message' => 'Pertanyaan berhasil dihapus permanen.',
        ]);
    }

    public function restore(
        Request $request,
        Question $question,
        QuestionBankQuestionService $service,
    ): JsonResponse {
        $question = $service->restoreQuestion($this->actor($request), (int) $question->id);
        $question->load('latestVersion');

        return response()->json([
            'message' => 'Pertanyaan berhasil dipulihkan.',
            'data' => QuestionBankQuestionResource::make($question),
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
