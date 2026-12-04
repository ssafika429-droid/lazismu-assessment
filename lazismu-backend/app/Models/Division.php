<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['code', 'name', 'description', 'is_active'])]
class Division extends Model
{
    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'division_id');
    }

    public function employees(): HasMany
    {
        return $this->hasMany(Employee::class, 'division_id');
    }

    public function currentPromotions(): HasMany
    {
        return $this->hasMany(PromotionDetail::class, 'current_division_id');
    }

    public function proposedPromotions(): HasMany
    {
        return $this->hasMany(PromotionDetail::class, 'proposed_division_id');
    }
}
