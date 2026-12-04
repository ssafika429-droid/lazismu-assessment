<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Assessment;
use Illuminate\Http\JsonResponse;

class ManagerDashboardController extends Controller
{
    public function summary(): JsonResponse
    {
        $assessments = Assessment::query();

        return response()->json([
            'data' => [
                'total_assessments' => (clone $assessments)->count(),
                'waiting_manager_approval' => (clone $assessments)
                    ->where('status', 'REVIEW_MANAGER')
                    ->count(),
                'promotion_assessments' => (clone $assessments)
                    ->whereHas(
                        'assessmentType',
                        fn ($query) => $query->where('code', 'PROMOSI_KADIV'),
                    )
                    ->count(),
                'completed_decisions' => (clone $assessments)
                    ->whereIn('status', ['DISETUJUI', 'DITOLAK', 'SELESAI'])
                    ->count(),
            ],
        ]);
    }
}
