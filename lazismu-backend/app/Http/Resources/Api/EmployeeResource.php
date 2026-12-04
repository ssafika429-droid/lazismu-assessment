<?php

namespace App\Http\Resources\Api;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EmployeeResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $user?->loadMissing('role');
        $isSda = $user?->role?->name === 'sda';
        $canSeeStatusHistories = in_array($user?->role?->name, ['sda', 'kadiv'], true);

        return [
            'id' => $this->id,
            'employee_code' => $this->employee_code,
            'name' => $this->name,
            'position' => $this->position,
            'division' => $this->whenLoaded('division', fn (): ?array => $this->division === null ? null : [
                'id' => $this->division->id,
                'code' => $this->division->code,
                'name' => $this->division->name,
            ]),
            'status' => $this->status,
            'start_date' => $this->start_date?->toDateString(),
            'phone' => $this->phone,
            'email' => $this->email,
            'education' => $this->education,
            'gender' => $this->gender,
            'notes' => $this->notes,
            'status_histories' => $this->when(
                $canSeeStatusHistories,
                fn () => $this->whenLoaded(
                    'statusHistories',
                    fn (): array => $this->statusHistories->map(fn ($history): array => [
                        'old_status' => $history->old_status,
                        'new_status' => $history->new_status,
                        'reason' => $history->reason,
                        'changed_at' => $history->changed_at?->toISOString(),
                        'changed_by' => $history->changedBy === null ? null : [
                            'id' => $history->changedBy->id,
                            'name' => $history->changedBy->name,
                        ],
                    ])->all(),
                ),
            ),
            'created_at' => $this->when($isSda, $this->created_at?->toISOString()),
            'updated_at' => $this->when($isSda, $this->updated_at?->toISOString()),
        ];
    }
}
