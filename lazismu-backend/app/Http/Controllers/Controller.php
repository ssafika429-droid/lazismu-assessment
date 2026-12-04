<?php

namespace App\Http\Controllers;

use App\Models\User;
use Symfony\Component\HttpFoundation\Response;

abstract class Controller
{
    protected function ensureKadivHasAssignedDivision(User $user, ?string $role): void
    {
        abort_if(
            $role === 'kadiv' && $user->division_id === null,
            Response::HTTP_FORBIDDEN,
            'Akun Kepala Divisi belum memiliki divisi.',
        );
    }
}
