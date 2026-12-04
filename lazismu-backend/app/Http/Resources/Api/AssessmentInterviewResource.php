<?php

namespace App\Http\Resources\Api;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AssessmentInterviewResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $data = [
            'commitment' => $this->commitment,
            'self_description' => $this->self_description,
            'achievements' => $this->achievements,
            'problem_solving' => $this->problem_solving,
            'family_relations' => $this->family_relations,
            'teamwork' => $this->teamwork,
            'positive_traits' => $this->positive_traits,
            'negative_traits' => $this->negative_traits,
            'work_initiative' => $this->work_initiative,
            'aik_knowledge' => $this->aik_knowledge,
            'zakat_institutions' => $this->zakat_institutions,
            'philanthropy_knowledge' => $this->philanthropy_knowledge,
            'lazismu_knowledge' => $this->lazismu_knowledge,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];

        if ($request->user()?->role()->value('name') === 'manager') {
            unset($data['family_relations']);
        }

        return $data;
    }
}
