<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Account\AccountService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

class ChangePasswordController extends Controller
{
    public function __invoke(Request $request, AccountService $accounts): JsonResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'confirmed', PasswordRule::defaults()],
        ]);

        $user = $request->user();

        if (! Hash::check($validated['current_password'], $user->password)) {
            throw ValidationException::withMessages(['current_password' => 'Password saat ini tidak sesuai.']);
        }

        if (Hash::check($validated['password'], $user->password)) {
            throw ValidationException::withMessages(['password' => 'Password baru harus berbeda dari password saat ini.']);
        }

        $token = $user->currentAccessToken();

        $accounts->changeOwnPassword(
            $user,
            $validated['password'],
            $token instanceof PersonalAccessToken ? (int) $token->id : null,
        );

        // Model milik guard sesi harus memuat hash baru; kalau tidak, AuthenticateSession menyimpan hash lama
        // dan permintaan berikutnya dianggap sesi tidak sah (pengguna terlempar ke login setelah ganti password).
        $fresh = $user->newQuery()->find($user->getKey());
        if ($fresh !== null) {
            $user->setRawAttributes($fresh->getAttributes(), true);
        }

        return response()->json(['message' => 'Password berhasil diganti.']);
    }
}
