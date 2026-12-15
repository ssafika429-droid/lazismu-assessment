<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\IndexQuestionBankConfigurationRequest;
use App\Http\Requests\Api\StoreQuestionBankConfigurationRequest;
use App\Http\Resources\Api\QuestionBankConfigurationResource;
use App\Models\QuestionBankConfiguration;
use App\Models\User;
use App\Services\QuestionBank\QuestionBankConfigurationService;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\Response;

class QuestionBankConfigurationController extends Controller
{
    public function published(
        IndexQuestionBankConfigurationRequest $request,
        QuestionBankConfigurationService $service,
    ): JsonResponse {
        $data = $request->validated();
        $configuration = $service->published(
            $this->actor($request),
            (int) $data['assessment_type_id'],
        );

        return response()->json([
            'message' => 'Konfigurasi PUBLISHED berhasil diambil.',
            'data' => QuestionBankConfigurationResource::make($configuration),
        ]);
    }

    public function index(
        IndexQuestionBankConfigurationRequest $request,
        QuestionBankConfigurationService $service,
    ): AnonymousResourceCollection {
        $data = $request->validated();
        $configurations = $service->list(
            $this->actor($request),
            (int) $data['assessment_type_id'],
            (int) ($data['per_page'] ?? 15),
        );

        return QuestionBankConfigurationResource::collection($configurations)
            ->additional(['message' => 'Daftar konfigurasi berhasil diambil.']);
    }

    public function store(
        StoreQuestionBankConfigurationRequest $request,
        QuestionBankConfigurationService $service,
    ): JsonResponse {
        $data = $request->validated();
        $configuration = $service->create(
            $this->actor($request),
            (int) $data['assessment_type_id'],
            isset($data['copy_from_configuration_id'])
                ? (int) $data['copy_from_configuration_id']
                : null,
        );

        return response()->json([
            'message' => isset($data['copy_from_configuration_id'])
                ? 'Salinan konfigurasi DRAFT berhasil dibuat.'
                : 'Konfigurasi DRAFT berhasil dibuat.',
            'data' => QuestionBankConfigurationResource::make($configuration),
        ], Response::HTTP_CREATED);
    }

    public function show(
        Request $request,
        QuestionBankConfiguration $configuration,
        QuestionBankConfigurationService $service,
    ): JsonResponse {
        $configuration = $service->show($this->actor($request), (int) $configuration->id);

        return response()->json([
            'message' => 'Detail konfigurasi berhasil diambil.',
            'data' => QuestionBankConfigurationResource::make($configuration),
        ]);
    }

    public function activate(
        Request $request,
        QuestionBankConfiguration $configuration,
        QuestionBankConfigurationService $service,
    ): JsonResponse {
        $configuration = $service->activate($this->actor($request), (int) $configuration->id);

        return response()->json([
            'message' => 'Formulir berhasil diaktifkan. Hanya berlaku untuk asesmen baru.',
            'data' => QuestionBankConfigurationResource::make($configuration),
        ]);
    }

    public function publish(
        Request $request,
        QuestionBankConfiguration $configuration,
        QuestionBankConfigurationService $service,
    ): JsonResponse {
        $configuration = $service->publish($this->actor($request), (int) $configuration->id);

        return response()->json([
            'message' => 'Konfigurasi berhasil dipublikasikan.',
            'data' => QuestionBankConfigurationResource::make($configuration),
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
