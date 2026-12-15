<?php

namespace App\Http\Resources\Api;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Representasi akun untuk SDA. Tidak pernah memuat password maupun hash-nya.
 *
 * @mixin User
 */
class AccountResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'username' => $this->username,
            'name' => $this->name,
            'email' => $this->email,
            'is_active' => (bool) $this->is_active,
            'must_change_password' => (bool) ($this->getAttributes()['must_change_password'] ?? false),
            'last_login_at' => $this->last_login_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
            'role' => $this->role === null ? null : [
                'name' => $this->role->name,
                'display_name' => $this->role->display_name,
            ],
            'division' => $this->division === null ? null : [
                'id' => $this->division->id,
                'code' => $this->division->code,
                'name' => $this->division->name,
            ],
            'employee' => $this->employee === null ? null : [
                'id' => $this->employee->id,
                'employee_code' => $this->employee->employee_code,
                'name' => $this->employee->name,
                'position' => $this->employee->position,
                'status' => $this->employee->status,
            ],
        ];
    }
}
