<?php

namespace App\Notifications;

use Illuminate\Auth\Notifications\ResetPassword;

class FrontendResetPasswordNotification extends ResetPassword
{
    protected function resetUrl($notifiable): string
    {
        $query = http_build_query([
            'token' => $this->token,
            'email' => $notifiable->getEmailForPasswordReset(),
        ], '', '&', PHP_QUERY_RFC3986);

        return rtrim((string) config('services.frontend.url'), '/').'/reset-password?'.$query;
    }
}
