<?php

namespace App\Http\Resources\Api;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EmployeeOptionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'employee_code' => $this->employee_code,
            'name' => $this->name,
            'position' => $this->position,
            'division' => $this->whenLoaded('division', fn (): ?array => $this->division === null ? null : [
                'id' => $this->division->id,
                'name' => $this->division->name,
            ]),
            'status' => $this->status,
            'education' => $this->education,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
