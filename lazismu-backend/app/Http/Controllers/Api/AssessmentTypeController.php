<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AssessmentType;
use Illuminate\Http\JsonResponse;

class AssessmentTypeController extends Controller
{
    public function index(): JsonResponse
    {
        $types = AssessmentType::query()
            ->where('is_active', true)
            ->whereIn('code', AssessmentType::CODES)
            ->orderBy('id')
            ->get(['id', 'code', 'name']);

        return response()->json(['data' => $types]);
    }
}
