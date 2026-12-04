<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\FrontendResetPasswordNotification;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\Mailer\Exception\TransportException;
use Tests\TestCase;

class PasswordResetApiTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        $sqlite = config('database.connections.sqlite');

        $this->assertSame('sqlite', $sqlite['driver'] ?? null);
        $this->assertSame(':memory:', $sqlite['database'] ?? null);
        $this->assertEmpty($sqlite['url'] ?? null);

        config([
            'database.default' => 'sqlite',
            'mail.default' => 'array',
        ]);
        DB::setDefaultConnection('sqlite');
        DB::purge('sqlite');

        Schema::connection('sqlite')->create('users', function (Blueprint $table): void {
            $table->id();
            $table->string('username')->nullable();
            $table->string('name')->nullable();
            $table->string('email', 150)->unique();
            $table->string('password');
            $table->timestamps();
        });

        Schema::connection('sqlite')->create('password_reset_tokens', function (Blueprint $table): void {
            $table->string('email')->primary();
            $table->string('token');
            $table->timestamp('created_at')->nullable();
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
    }

    public function test_forgot_password_returns_the_same_response_for_known_and_unknown_email(): void
    {
        Notification::fake();
        $user = $this->createUser('known@example.test');

        $knownResponse = $this->postJson('/api/forgot-password', ['email' => $user->email]);
        $unknownResponse = $this->postJson('/api/forgot-password', ['email' => 'unknown@example.test']);

        $knownResponse->assertOk()
            ->assertExactJson(['message' => 'Jika alamat email terdaftar, instruksi pemulihan akan dikirim.']);
        $unknownResponse->assertExactJson($knownResponse->json());
        $knownResponse->assertJsonMissingPath('token')
            ->assertJsonMissingPath('url');
        Notification::assertSentTo($user, FrontendResetPasswordNotification::class);
        Notification::assertNothingSentTo(new User(['email' => 'unknown@example.test']));
        $this->assertDatabaseCount('password_reset_tokens', 1);
    }

    public function test_forgot_password_preserves_broker_throttle_and_returns_a_generic_response(): void
    {
        Notification::fake();
        $user = $this->createUser('throttle@example.test');

        $firstResponse = $this->postJson('/api/forgot-password', ['email' => $user->email]);
        try {
            $this->travel(59)->seconds();
            $secondResponse = $this->postJson('/api/forgot-password', ['email' => $user->email]);

            $secondResponse->assertExactJson($firstResponse->json());
            $this->travel(2)->seconds();
            $this->postJson('/api/forgot-password', ['email' => $user->email])->assertExactJson($firstResponse->json());

            Notification::assertSentToTimes($user, FrontendResetPasswordNotification::class, 2);
        } finally {
            $this->travelBack();
        }

        $this->assertDatabaseCount('password_reset_tokens', 1);
    }

    public function test_forgot_password_rate_limits_requests_by_ip(): void
    {
        Notification::fake();
        $payload = ['email' => 'rate-limit@example.test'];

        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.1'])
            ->postJson('/api/forgot-password', $payload)->assertOk();
        $this->postJson('/api/forgot-password', $payload)->assertOk();
        $this->postJson('/api/forgot-password', $payload)->assertOk();
        $this->postJson('/api/forgot-password', $payload)->assertTooManyRequests();
        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.2'])
            ->postJson('/api/forgot-password', $payload)->assertOk();

        $this->assertDatabaseCount('password_reset_tokens', 0);
    }

    public function test_log_mailer_does_not_create_a_reset_token(): void
    {
        Notification::fake();
        config(['mail.default' => 'log']);
        $user = $this->createUser('log-mailer@example.test');

        $this->postJson('/api/forgot-password', ['email' => $user->email])
            ->assertOk()
            ->assertExactJson(['message' => 'Jika alamat email terdaftar, instruksi pemulihan akan dikirim.']);

        Notification::assertNothingSent();
        $this->assertDatabaseCount('password_reset_tokens', 0);
    }

    public function test_log_fallback_mailer_does_not_create_a_reset_token(): void
    {
        Notification::fake();
        config([
            'mail.default' => 'failover',
            'mail.mailers.failover' => [
                'transport' => 'failover',
                'mailers' => ['array', 'log'],
            ],
        ]);
        $user = $this->createUser('fallback-log@example.test');

        $this->postJson('/api/forgot-password', ['email' => $user->email])
            ->assertOk()
            ->assertExactJson(['message' => 'Jika alamat email terdaftar, instruksi pemulihan akan dikirim.']);

        Notification::assertNothingSent();
        $this->assertDatabaseCount('password_reset_tokens', 0);
    }

    public function test_unavailable_mailer_returns_a_generic_response_without_creating_a_token(): void
    {
        config(['mail.default' => 'missing-mailer']);
        $user = $this->createUser('missing-mailer@example.test');

        $this->postJson('/api/forgot-password', ['email' => $user->email])
            ->assertOk()
            ->assertExactJson(['message' => 'Jika alamat email terdaftar, instruksi pemulihan akan dikirim.']);

        $this->assertDatabaseCount('password_reset_tokens', 0);
    }

    public function test_failed_notification_rolls_back_the_reset_token_without_logging_sensitive_data(): void
    {
        $email = 'transport-failure@example.test';
        $user = $this->createUser($email);
        $capturedToken = null;

        Notification::extend('mail', static function () use (&$capturedToken): object {
            return new class($capturedToken)
            {
                private mixed $capturedToken;

                public function __construct(mixed &$capturedToken)
                {
                    $this->capturedToken = &$capturedToken;
                }

                public function send($notifiable, $notification): never
                {
                    $this->capturedToken = $notification->token;

                    throw new TransportException('Transport unavailable');
                }
            };
        });
        Log::spy();

        $response = $this->postJson('/api/forgot-password', ['email' => $email]);

        $response->assertOk()
            ->assertExactJson(['message' => 'Jika alamat email terdaftar, instruksi pemulihan akan dikirim.']);
        $this->assertDatabaseCount('password_reset_tokens', 0);
        $this->assertNotNull($capturedToken);
        Log::shouldHaveReceived('error')->once()->withArgs(
            fn (string $message, array $context): bool => $message === 'Password reset email delivery failed.'
                && $context === ['exception_type' => TransportException::class]
                && ! str_contains($message, $email)
                && ! str_contains($message, $capturedToken)
                && ! str_contains(json_encode($context), $email)
                && ! str_contains(json_encode($context), $capturedToken),
        );
    }

    public function test_reset_password_updates_hash_deletes_token_and_dispatches_event_once(): void
    {
        Event::fake([PasswordReset::class]);
        $user = $this->createUser('reset-success@example.test');
        $user->createToken('first-device');
        $user->createToken('second-device');
        $token = Password::broker()->createToken($user);

        $this->postJson('/api/reset-password', [
            'email' => $user->email,
            'token' => $token,
            'password' => 'new-secure-password',
            'password_confirmation' => 'new-secure-password',
        ])->assertOk()
            ->assertExactJson(['message' => 'Password berhasil diperbarui.']);

        $this->assertTrue(Hash::check('new-secure-password', $user->fresh()->password));
        $this->assertFalse(Password::broker()->tokenExists($user->fresh(), $token));
        $this->assertDatabaseCount('password_reset_tokens', 0);
        $this->assertDatabaseCount('personal_access_tokens', 0);
        Event::assertDispatched(PasswordReset::class, fn (PasswordReset $event): bool => $event->user->is($user));
    }

    public function test_reset_password_rejects_invalid_expired_and_email_mismatched_tokens(): void
    {
        $user = $this->createUser('token-owner@example.test');
        $otherUser = $this->createUser('other-user@example.test');
        $validToken = Password::broker()->createToken($user);

        $this->postJson('/api/reset-password', [
            'email' => $user->email,
            'token' => 'invalid-token',
            'password' => 'new-secure-password',
            'password_confirmation' => 'new-secure-password',
        ])->assertUnprocessable()
            ->assertJsonPath('message', 'Token reset tidak valid atau telah kedaluwarsa.');

        $this->postJson('/api/reset-password', [
            'email' => $otherUser->email,
            'token' => $validToken,
            'password' => 'new-secure-password',
            'password_confirmation' => 'new-secure-password',
        ])->assertUnprocessable()
            ->assertJsonPath('message', 'Token reset tidak valid atau telah kedaluwarsa.');

        $this->travel(-61)->minutes();
        $expiredToken = Password::broker()->createToken($otherUser);
        $this->travelBack();

        $this->postJson('/api/reset-password', [
            'email' => $otherUser->email,
            'token' => $expiredToken,
            'password' => 'new-secure-password',
            'password_confirmation' => 'new-secure-password',
        ])->assertUnprocessable()
            ->assertJsonPath('message', 'Token reset tidak valid atau telah kedaluwarsa.');
    }

    public function test_reset_password_token_can_only_be_used_once(): void
    {
        $user = $this->createUser('single-use@example.test');
        $token = Password::broker()->createToken($user);
        $payload = [
            'email' => $user->email,
            'token' => $token,
            'password' => 'first-secure-password',
            'password_confirmation' => 'first-secure-password',
        ];

        $this->postJson('/api/reset-password', $payload)->assertOk();

        $payload['password'] = 'second-secure-password';
        $payload['password_confirmation'] = 'second-secure-password';

        $this->postJson('/api/reset-password', $payload)->assertUnprocessable()
            ->assertJsonPath('message', 'Token reset tidak valid atau telah kedaluwarsa.');
        $this->assertTrue(Hash::check('first-secure-password', $user->fresh()->password));
    }

    public function test_reset_password_validates_password_and_confirmation(): void
    {
        $user = $this->createUser('validation@example.test');
        $token = Password::broker()->createToken($user);

        $this->postJson('/api/reset-password', [
            'email' => $user->email,
            'token' => $token,
            'password' => 'short',
            'password_confirmation' => 'short',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);

        $this->postJson('/api/reset-password', [
            'email' => $user->email,
            'token' => $token,
            'password' => 'long-enough-password',
            'password_confirmation' => 'different-password',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);

        $this->assertTrue(Hash::check('old-password', $user->fresh()->password));
    }

    public function test_reset_password_rate_limits_requests_by_ip(): void
    {
        $payload = [
            'email' => 'no-user@example.test',
            'token' => 'invalid-token',
            'password' => 'new-secure-password',
            'password_confirmation' => 'new-secure-password',
        ];

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson('/api/reset-password', $payload)->assertUnprocessable();
        }

        $this->postJson('/api/reset-password', $payload)->assertTooManyRequests();
        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.3'])
            ->postJson('/api/reset-password', $payload)->assertUnprocessable();
    }

    public function test_password_reset_routes_are_public_unique_and_throttled(): void
    {
        $routes = collect(app('router')->getRoutes()->getRoutes())
            ->filter(fn ($route): bool => in_array($route->uri(), ['api/forgot-password', 'api/reset-password'], true)
                && in_array('POST', $route->methods(), true));

        $this->assertCount(2, $routes);

        foreach ($routes as $route) {
            $middleware = app('router')->gatherRouteMiddleware($route);
            $this->assertNotContains('auth:sanctum', $middleware);
            $this->assertContains('Illuminate\\Routing\\Middleware\\ThrottleRequests:'.(
                $route->uri() === 'api/forgot-password' ? '3,1' : '5,1'
            ), $middleware);
        }
    }

    private function createUser(string $email): User
    {
        return User::query()->create([
            'username' => 'test-user',
            'name' => 'Test User',
            'email' => $email,
            'password' => 'old-password',
        ]);
    }
}
