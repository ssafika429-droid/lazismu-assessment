<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Akun dengan password sementara hanya boleh membaca profil sendiri, keluar,
 * dan mengganti password. Semua endpoint lain ditolak di server (bukan hanya di frontend).
 */
class EnsurePasswordIsChanged
{
    public const REQUIRED_CODE = 'PASSWORD_CHANGE_REQUIRED';

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user !== null
            && (bool) ($user->getAttributes()['must_change_password'] ?? false)
            && ! $request->is('api/me', 'api/user', 'api/logout', 'api/change-password')) {
            return response()->json([
                'message' => 'Anda harus mengganti password sementara sebelum melanjutkan.',
                'code' => self::REQUIRED_CODE,
            ], 403);
        }

        return $next($request);
    }
}
