<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Schema;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class ApiAuthenticationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config(['database.default' => 'sqlite']);
        DB::setDefaultConnection('sqlite');
        DB::purge('sqlite');

        Schema::connection('sqlite')->create('roles', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('display_name');
            $table->text('description')->nullable();
            $table->timestamps();
        });

        Schema::connection('sqlite')->create('divisions', function (Blueprint $table): void {
            $table->id();
            $table->string('code');
            $table->string('name');
            $table->text('description')->nullable();
            $table->boolean('is_active')->nullable();
            $table->timestamps();
        });

        Schema::connection('sqlite')->create('users', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('role_id');
            $table->string('username');
            $table->string('password');
            $table->string('name');
            $table->string('email');
            $table->unsignedBigInteger('division_id')->nullable();
            $table->string('avatar', 10)->nullable();
            $table->boolean('is_active');
            $table->timestamp('last_login_at')->nullable();
            $table->timestamps();
        });

        Schema::connection('sqlite')->create('personal_access_tokens', function (Blueprint $table): void {
            $table->id();
            $table->morphs('tokenable');
            $table->text('name');
            $table->string('token', 64)->unique();
            $table->text('abilities')->nullable();
            $table->timestamp('last_used_at')->nullable();
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamps();
        });

        foreach ([
            ['sda', 'SDA / Penilai'],
            ['kadiv', 'Kepala Divisi'],
            ['manager', 'Manager Eksekutif'],
        ] as [$name, $displayName]) {
            DB::table('roles')->insert([
                'name' => $name,
                'display_name' => $displayName,
            ]);
        }

        DB::table('divisions')->insert([
            'code' => 'SDA',
            'name' => 'Sumber Daya Amil',
            'is_active' => true,
        ]);
    }

    public function test_user_can_login_with_username_or_email(): void
    {
        $this->createUser('sda');

        foreach (['sda', 'sda@example.test'] as $login) {
            $response = $this->postJson('/api/login', [
                'login' => $login,
                'password' => 'correct-password',
            ]);

            $response
                ->assertOk()
                ->assertJsonPath('message', 'Login berhasil')
                ->assertJsonPath('user.username', 'sda')
                ->assertJsonMissingPath('user.password')
                ->assertJsonMissingPath('user.remember_token')
                ->assertJsonStructure(['token']);
        }
    }

    public function test_frontend_email_login_creates_a_stateful_session_and_user_alias_works(): void
    {
        $this->createUser('sda');
        $loginResponse = $this->withHeader('Origin', 'http://127.0.0.1:5173')
            ->withCredentials()
            ->postJson('/api/login', [
                'email' => 'sda@example.test',
                'password' => 'correct-password',
                'role' => 'manager',
            ])
            ->assertOk()
            ->assertJsonPath('user.username', 'sda')
            ->assertJsonPath('user.role.name', 'sda')
            ->assertJsonMissingPath('token')
            ->assertJsonMissingPath('user.password');

        $sessionCookie = $loginResponse->getCookie(config('session.cookie'))->getValue();
        Auth::forgetGuards();
        $this->withCookie(config('session.cookie'), $sessionCookie)
            ->withHeader('Origin', 'http://127.0.0.1:5173')
            ->withCredentials()
            ->getJson('/api/user')
            ->assertOk()
            ->assertJsonPath('user.role.name', 'sda')
            ->assertJsonMissingPath('user.password');

        Auth::forgetGuards();
        $logoutResponse = $this->withCookie(config('session.cookie'), $sessionCookie)
            ->withHeader('Origin', 'http://127.0.0.1:5173')
            ->withCredentials()
            ->postJson('/api/logout')
            ->assertOk();

        $logoutCookie = $logoutResponse->getCookie(config('session.cookie'))->getValue();
        Auth::forgetGuards();
        $this->withCookie(config('session.cookie'), $logoutCookie)
            ->withHeader('Origin', 'http://127.0.0.1:5173')
            ->withCredentials()
            ->getJson('/api/user')
            ->assertUnauthorized();
    }

    public function test_password_reset_invalidates_an_existing_stateful_session(): void
    {
        Schema::connection('sqlite')->create('password_reset_tokens', function (Blueprint $table): void {
            $table->string('email')->primary();
            $table->string('token');
            $table->timestamp('created_at')->nullable();
        });

        $user = $this->createUser('sda');
        $origin = 'http://127.0.0.1:5173';
        $loginResponse = $this->withHeader('Origin', $origin)
            ->withCredentials()
            ->postJson('/api/login', [
                'email' => $user->email,
                'password' => 'correct-password',
            ])
            ->assertOk();
        $loginCookie = $loginResponse->getCookie(config('session.cookie'));
        $this->assertNotNull($loginCookie);
        $sessionCookie = $loginCookie->getValue();
        $token = Password::broker()->createToken($user);

        Auth::forgetGuards();
        $resetResponse = $this->withCookie(config('session.cookie'), $sessionCookie)
            ->withHeader('Origin', $origin)
            ->withCredentials()
            ->postJson('/api/reset-password', [
                'email' => $user->email,
                'token' => $token,
                'password' => 'new-secure-password',
                'password_confirmation' => 'new-secure-password',
            ])
            ->assertOk();
        $resetCookie = $resetResponse->getCookie(config('session.cookie'));
        $this->assertNotNull($resetCookie);

        Auth::forgetGuards();
        $this->withCookie(config('session.cookie'), $resetCookie->getValue())
            ->withHeader('Origin', $origin)
            ->withCredentials()
            ->getJson('/api/user')
            ->assertUnauthorized();
    }

    public function test_frontend_profile_returns_the_database_role_for_each_supported_role(): void
    {
        foreach (['sda', 'kadiv', 'manager'] as $role) {
            $this->createUser($role);

            $loginResponse = $this->withHeader('Origin', 'http://127.0.0.1:5173')
                ->withCredentials()
                ->postJson('/api/login', [
                    'email' => $role.'@example.test',
                    'password' => 'correct-password',
                ])
                ->assertOk()
                ->assertJsonPath('user.role.name', $role);
            $sessionCookie = $loginResponse->getCookie(config('session.cookie'))->getValue();

            Auth::forgetGuards();
            $this->withCookie(config('session.cookie'), $sessionCookie)
                ->withHeader('Origin', 'http://127.0.0.1:5173')
                ->withCredentials()
                ->getJson('/api/user')
                ->assertOk()
                ->assertJsonPath('user.role.name', $role);

            Auth::forgetGuards();
            $this->withCookie(config('session.cookie'), $sessionCookie)
                ->withHeader('Origin', 'http://127.0.0.1:5173')
                ->withCredentials()
                ->postJson('/api/logout')
                ->assertOk();
        }
    }

    public function test_invalid_password_returns_unauthorized(): void
    {
        $this->createUser('sda');

        $this->postJson('/api/login', [
            'login' => 'sda',
            'password' => 'wrong-password',
        ])->assertUnauthorized();
    }

    public function test_inactive_user_cannot_login(): void
    {
        $this->createUser('sda', active: false);

        $this->postJson('/api/login', [
            'login' => 'sda',
            'password' => 'correct-password',
        ])->assertForbidden()
            ->assertJsonPath('message', 'Kredensial yang diberikan tidak valid.');
    }

    public function test_cors_preflight_allows_only_configured_frontend_origins_with_credentials(): void
    {
        $this->withHeaders([
            'Origin' => 'http://127.0.0.1:5173',
            'Access-Control-Request-Method' => 'POST',
            'Access-Control-Request-Headers' => 'content-type,x-xsrf-token',
        ])->options('/api/login')
            ->assertNoContent()
            ->assertHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:5173')
            ->assertHeader('Access-Control-Allow-Credentials', 'true');

        $this->withHeader('Origin', 'http://localhost:5173')
            ->get('/sanctum/csrf-cookie')
            ->assertNoContent()
            ->assertHeader('Access-Control-Allow-Origin', 'http://localhost:5173')
            ->assertHeader('Access-Control-Allow-Credentials', 'true');

        $this->withHeaders([
            'Origin' => 'http://untrusted.example',
            'Access-Control-Request-Method' => 'POST',
        ])->options('/api/login')
            ->assertNoContent()
            ->assertHeaderMissing('Access-Control-Allow-Origin');
    }

    public function test_login_requires_both_fields(): void
    {
        $this->postJson('/api/login', [
            'login' => 'sda',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);
    }

    public function test_unauthenticated_profile_endpoints_return_json_401_without_redirecting(): void
    {
        foreach (['/api/me', '/api/user'] as $endpoint) {
            $this->get($endpoint)
                ->assertUnauthorized()
                ->assertHeader('content-type', 'application/json')
                ->assertExactJson(['message' => 'Unauthenticated.']);
        }
    }

    public function test_me_returns_safe_user_role_and_division_data(): void
    {
        $user = $this->createUser('sda', divisionId: 1);
        $token = $user->createToken('test')->plainTextToken;

        $this->getJsonWithToken('/api/me', $token)
            ->assertOk()
            ->assertJsonPath('user.username', 'sda')
            ->assertJsonPath('user.is_active', true)
            ->assertJsonPath('user.role.name', 'sda')
            ->assertJsonPath('user.division.code', 'SDA')
            ->assertJsonMissingPath('user.password')
            ->assertJsonMissingPath('user.remember_token');
    }

    public function test_logout_revokes_the_current_token(): void
    {
        $user = $this->createUser('sda');
        $token = $user->createToken('test')->plainTextToken;
        $headers = ['Authorization' => 'Bearer '.$token];

        Auth::forgetGuards();
        $this->postJson('/api/logout', [], $headers)->assertOk();
        $this->getJsonWithToken('/api/me', $token)->assertUnauthorized();
    }

    public function test_each_role_can_only_access_its_own_test_endpoint(): void
    {
        $endpoints = [
            'sda' => '/api/test/sda',
            'kadiv' => '/api/test/kadiv',
            'manager' => '/api/test/manager',
        ];

        foreach ($endpoints as $role => $endpoint) {
            $user = $this->createUser($role);
            $token = $user->createToken('test')->plainTextToken;

            foreach ($endpoints as $requiredRole => $requiredEndpoint) {
                $response = $this->getJsonWithToken($requiredEndpoint, $token);

                if ($role === $requiredRole) {
                    $response->assertOk();
                } else {
                    $response->assertForbidden();
                }
            }
        }
    }

    public function test_inactive_token_cannot_access_me_or_role_endpoints(): void
    {
        $user = $this->createUser('sda');
        $token = $user->createToken('test')->plainTextToken;

        DB::table('users')->where('id', $user->id)->update(['is_active' => false]);

        $this->getJsonWithToken('/api/me', $token)->assertForbidden();
        $this->getJsonWithToken('/api/test/sda', $token)->assertForbidden();
    }

    private function getJsonWithToken(string $uri, string $token): TestResponse
    {
        Auth::forgetGuards();

        return $this->getJson($uri, [
            'Authorization' => 'Bearer '.$token,
        ]);
    }

    private function createUser(
        string $role,
        bool $active = true,
        ?int $divisionId = null,
    ): User {
        $roleId = DB::table('roles')->where('name', $role)->value('id');

        $id = DB::table('users')->insertGetId([
            'role_id' => $roleId,
            'username' => $role,
            'password' => Hash::make('correct-password'),
            'name' => ucfirst($role).' Test',
            'email' => $role.'@example.test',
            'division_id' => $divisionId,
            'is_active' => $active,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return User::query()->findOrFail($id);
    }
}
