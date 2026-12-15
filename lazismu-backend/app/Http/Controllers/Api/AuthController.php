<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'login' => ['required_without:email', 'nullable', 'string', 'max:255'],
            'email' => ['required_without:login', 'nullable', 'string', 'max:255'],
            'password' => ['required', 'string'],
        ]);
        $identifier = $validated['login'] ?? $validated['email'];

        $users = User::query()
            ->where(function (Builder $query) use ($identifier): void {
                $query->where('username', $identifier)
                    ->orWhere('email', $identifier);
            })
            ->with([
                'role:id,name,display_name',
                'division:id,code,name',
            ])
            ->limit(2)
            ->get();

        if ($users->count() !== 1 || ! Hash::check($validated['password'], $users->first()->password)) {
            return response()->json([
                'message' => 'Kredensial yang diberikan tidak valid.',
            ], 401);
        }

        $user = $users->first();

        if (! $user->is_active || ! $user->role) {
            return response()->json([
                'message' => 'Kredensial yang diberikan tidak valid.',
            ], 403);
        }

        if (array_key_exists('last_login_at', $user->getAttributes())) {
            User::query()->whereKey($user->id)->update(['last_login_at' => now()]);
        }

        if ($request->hasSession()) {
            Auth::guard('web')->login($user);
            $request->session()->regenerate();

            return response()->json([
                'message' => 'Login berhasil',
                'user' => $this->userData($user),
            ]);
        }

        return response()->json([
            'message' => 'Login berhasil',
            'user' => $this->userData($user),
            'token' => $user->createToken('lazismu-api')->plainTextToken,
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load([
            'role:id,name,display_name',
            'division:id,code,name',
        ]);

        return response()->json([
            'user' => $this->userData($user),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $token = $request->user()->currentAccessToken();

        if ($token instanceof PersonalAccessToken) {
            $token->delete();
        } elseif ($request->hasSession()) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        } else {
            return response()->json([
                'message' => 'Sesi autentikasi tidak ditemukan.',
            ], 401);
        }

        return response()->json([
            'message' => 'Logout berhasil',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function userData(User $user): array
    {
        return [
            'id' => $user->id,
            'username' => $user->username,
            'name' => $user->name,
            'email' => $user->email,
            'is_active' => $user->is_active,
            'must_change_password' => (bool) ($user->getAttributes()['must_change_password'] ?? false),
            'role' => $user->role === null ? null : [
                'name' => $user->role->name,
                'display_name' => $user->role->display_name,
            ],
            'division' => $user->division === null ? null : [
                'id' => $user->division->id,
                'code' => $user->division->code,
                'name' => $user->division->name,
            ],
        ];
    }
}
