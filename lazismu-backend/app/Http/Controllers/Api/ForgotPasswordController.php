<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Contracts\Container\BindingResolutionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Password;
use InvalidArgumentException;
use Symfony\Component\Mailer\Exception\ExceptionInterface as MailerExceptionInterface;
use Symfony\Component\Mime\Exception\ExceptionInterface as MimeExceptionInterface;

class ForgotPasswordController extends Controller
{
    private const GENERIC_MESSAGE = 'Jika alamat email terdaftar, instruksi pemulihan akan dikirim.';

    public function __invoke(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email', 'max:150'],
        ]);

        if ($this->defaultMailerUsesLogTransport()) {
            Log::warning('Password reset email was not sent because the default mailer can write messages to logs.');

            return $this->genericResponse();
        }

        try {
            Mail::mailer((string) config('mail.default'));
        } catch (InvalidArgumentException|BindingResolutionException $exception) {
            $this->logMailerFailure($exception);

            return $this->genericResponse();
        } catch (MailerExceptionInterface|MimeExceptionInterface $exception) {
            $this->logMailerFailure($exception);

            return $this->genericResponse();
        }

        $brokerName = (string) config('auth.defaults.passwords');
        $brokerConfig = config("auth.passwords.{$brokerName}", []);
        $brokerConnection = $brokerConfig['connection'] ?? config('database.default');
        $userConnection = (new User)->getConnection()->getName();

        if (($brokerConfig['driver'] ?? 'database') !== 'database' || $brokerConnection !== $userConnection) {
            Log::error('Password reset was not attempted because its token repository cannot share the user transaction.');

            return $this->genericResponse();
        }

        try {
            DB::connection($brokerConnection)->transaction(function () use ($brokerConnection, $validated): void {
                User::on($brokerConnection)
                    ->where('email', $validated['email'])
                    ->lockForUpdate()
                    ->first();

                Password::sendResetLink($validated);
            });
        } catch (MailerExceptionInterface|MimeExceptionInterface $exception) {
            $this->logMailerFailure($exception);
        }

        return $this->genericResponse();
    }

    private function genericResponse(): JsonResponse
    {
        return response()->json([
            'message' => self::GENERIC_MESSAGE,
        ]);
    }

    private function logMailerFailure(\Throwable $exception): void
    {
        Log::error('Password reset email delivery failed.', [
            'exception_type' => $exception::class,
        ]);
    }

    private function defaultMailerUsesLogTransport(): bool
    {
        return $this->mailerUsesLogTransport((string) config('mail.default'));
    }

    /**
     * @param  list<string>  $visited
     */
    private function mailerUsesLogTransport(string $mailerName, array $visited = []): bool
    {
        if (in_array($mailerName, $visited, true)) {
            return false;
        }

        $visited[] = $mailerName;
        $mailer = config("mail.mailers.{$mailerName}", []);

        if (($mailer['transport'] ?? null) === 'log') {
            return true;
        }

        foreach ($mailer['mailers'] ?? [] as $fallbackMailer) {
            if ($this->mailerUsesLogTransport($fallbackMailer, $visited)) {
                return true;
            }
        }

        return false;
    }
}
