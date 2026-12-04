<?php

namespace App\Exceptions;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class QuestionConfigurationNotPublishedException extends ConflictHttpException
{
    public const ERROR_CODE = 'QUESTION_CONFIGURATION_NOT_PUBLISHED';

    public function __construct()
    {
        parent::__construct('Konfigurasi Question Bank belum dipublikasikan untuk jenis asesmen ini.');
    }

    public function render(Request $request): JsonResponse
    {
        return response()->json([
            'message' => $this->getMessage(),
            'code' => self::ERROR_CODE,
        ], $this->getStatusCode());
    }
}
