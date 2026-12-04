<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $notifications = $request->user()
            ->notifications()
            ->orderByDesc('created_at')
            ->get([
                'id',
                'assessment_id',
                'type',
                'title',
                'message',
                'is_read',
                'read_at',
                'created_at',
            ]);

        return response()->json(['data' => $notifications]);
    }

    public function markAsRead(Request $request, string $notification): JsonResponse
    {
        $record = $request->user()
            ->notifications()
            ->whereKey($notification)
            ->firstOrFail();

        if (! $record->is_read || $record->read_at === null) {
            $record->forceFill([
                'is_read' => true,
                'read_at' => now(),
            ])->save();
        }

        return response()->json([
            'message' => 'Notifikasi berhasil ditandai dibaca.',
            'data' => $record,
        ]);
    }
}
