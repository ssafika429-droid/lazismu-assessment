<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\Rules\Password as PasswordRule;

class ResetPasswordController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email', 'max:150'],
            'token' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'confirmed', PasswordRule::defaults()],
        ]);

        $brokerName = (string) config('auth.defaults.passwords');
        $brokerConfig = config("auth.passwords.{$brokerName}", []);
        $brokerConnection = $brokerConfig['connection'] ?? config('database.default');
        $userConnection = (new User)->getConnection()->getName();

        if (($brokerConfig['driver'] ?? 'database') !== 'database' || $brokerConnection !== $userConnection) {
            Log::error('Password reset was not attempted because its token repository cannot share the user transaction.');

            return response()->json([
                'message' => 'Permintaan reset password tidak dapat diproses.',
            ], 500);
        }

        $status = DB::connection($brokerConnection)->transaction(function () use ($brokerConnection, $validated): string {
            User::on($brokerConnection)
                ->where('email', $validated['email'])
                ->lockForUpdate()
                ->first();

            return Password::reset($validated, function (User $user, string $password): void {
                $user->password = $password;

                // Pemulihan lewat email adalah pilihan pemilik akun sendiri: password sementara tidak lagi berlaku.
                if (array_key_exists('must_change_password', $user->getAttributes())) {
                    $user->must_change_password = false;
                }

                $user->save();
                $user->tokens()->delete();

                event(new PasswordReset($user));
            });
        });

        if ($status === Password::PASSWORD_RESET) {
            return response()->json([
                'message' => 'Password berhasil diperbarui.',
            ]);
        }

        if (in_array($status, [Password::INVALID_TOKEN, Password::INVALID_USER], true)) {
            return response()->json([
                'message' => 'Token reset tidak valid atau telah kedaluwarsa.',
            ], 422);
        }

        Log::error('Password reset broker returned an unexpected status.', [
            'status' => $status,
        ]);

        return response()->json([
            'message' => 'Permintaan reset password tidak dapat diproses.',
        ], 500);
    }
}
