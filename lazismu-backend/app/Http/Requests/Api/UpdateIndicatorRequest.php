<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateIndicatorRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role()->value('name') === 'sda'
            && (bool) $this->user()?->is_active;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:200'],
            'description' => ['present', 'nullable', 'string'],
            'weight' => ['required', 'numeric', 'between:0,100', 'decimal:0,2'],
            // Urutan tampil indikator di Kelola Asesmen (opsional).
            'display_order' => ['sometimes', 'required', 'integer', 'min:1', 'max:65535'],
            'scale_min' => ['sometimes', 'required', 'numeric', 'decimal:0,2', 'gte:0'],
            'scale_max' => ['sometimes', 'required', 'numeric', 'decimal:0,2', 'gt:0'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if (! $this->has('scale_min') || ! $this->has('scale_max')) {
                    return;
                }

                $minimum = $this->input('scale_min');
                $maximum = $this->input('scale_max');

                if (is_numeric($minimum) && is_numeric($maximum) && (float) $minimum >= (float) $maximum) {
                    $validator->errors()->add('scale_max', 'Batas maksimum skala harus lebih besar dari batas minimum.');
                }
            },
        ];
    }
}
