<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\DivisionResource;
use App\Models\Division;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class DivisionController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        /** @var User $user */
        $user = $request->user();
        $role = $user->role()->value('name');
        $this->ensureKadivHasAssignedDivision($user, $role);

        return DivisionResource::collection(
            Division::query()
                ->where('is_active', true)
                ->when(
                    $role === 'kadiv',
                    fn (Builder $query) => $query->where('id', $user->division_id),
                )
                ->orderBy('name')
                ->get(),
        );
    }
}
