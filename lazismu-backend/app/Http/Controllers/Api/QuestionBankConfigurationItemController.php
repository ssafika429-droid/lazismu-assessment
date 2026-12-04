<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ReorderQuestionBankConfigurationItemsRequest;
use App\Http\Requests\Api\StoreQuestionBankConfigurationItemRequest;
use App\Http\Requests\Api\UpdateQuestionBankConfigurationItemRequest;
use App\Http\Resources\Api\QuestionBankConfigurationItemResource;
use App\Http\Resources\Api\QuestionBankConfigurationResource;
use App\Models\QuestionBankConfiguration;
use App\Models\QuestionBankConfigurationItem;
use App\Models\User;
use App\Services\QuestionBank\QuestionBankConfigurationService;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class QuestionBankConfigurationItemController extends Controller
{
    public function store(
        StoreQuestionBankConfigurationItemRequest $request,
        QuestionBankConfiguration $configuration,
        QuestionBankConfigurationService $service,
    ): JsonResponse {
        $item = $service->addItem(
            $this->actor($request),
            (int) $configuration->id,
            $request->validated(),
        );

        return response()->json([
            'message' => 'Item konfigurasi berhasil ditambahkan.',
            'data' => QuestionBankConfigurationItemResource::make($item),
        ], Response::HTTP_CREATED);
    }

    public function update(
        UpdateQuestionBankConfigurationItemRequest $request,
        QuestionBankConfiguration $configuration,
        QuestionBankConfigurationItem $item,
        QuestionBankConfigurationService $service,
    ): JsonResponse {
        $item = $service->updateItem(
            $this->actor($request),
            (int) $configuration->id,
            (int) $item->id,
            $request->validated(),
        );

        return response()->json([
            'message' => 'Item konfigurasi berhasil diperbarui.',
            'data' => QuestionBankConfigurationItemResource::make($item),
        ]);
    }

    public function destroy(
        Request $request,
        QuestionBankConfiguration $configuration,
        QuestionBankConfigurationItem $item,
        QuestionBankConfigurationService $service,
    ): JsonResponse {
        $service->removeItem(
            $this->actor($request),
            (int) $configuration->id,
            (int) $item->id,
        );

        return response()->json([
            'message' => 'Item konfigurasi berhasil dihapus.',
        ]);
    }

    public function reorder(
        ReorderQuestionBankConfigurationItemsRequest $request,
        QuestionBankConfiguration $configuration,
        QuestionBankConfigurationService $service,
    ): JsonResponse {
        $result = $service->reorderItems(
            $this->actor($request),
            (int) $configuration->id,
            $request->validated('item_ids'),
        );

        return response()->json([
            'message' => 'Urutan item konfigurasi berhasil diperbarui.',
            'data' => QuestionBankConfigurationResource::make($result),
        ]);
    }

    private function actor(
        Request $request,
    ): User {
        $actor = $request->user();

        if (! $actor instanceof User) {
            throw new AuthenticationException;
        }

        return $actor;
    }
}
