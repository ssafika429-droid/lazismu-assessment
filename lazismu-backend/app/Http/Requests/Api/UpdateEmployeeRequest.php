<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateEmployeeRequest extends FormRequest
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
        $employee = $this->route('employee');

        return [
            'employee_code' => [
                'sometimes',
                'required',
                'string',
                'max:30',
                Rule::unique('employees', 'employee_code')->ignore($employee),
            ],
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'position' => ['sometimes', 'required', 'string', 'max:150'],
            'division_id' => ['sometimes', 'required', 'integer', 'exists:divisions,id'],
            'status' => ['sometimes', 'required', 'string', 'max:50'],
            'status_change_reason' => ['sometimes', 'nullable', 'string'],
            'start_date' => ['sometimes', 'nullable', 'date'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:30'],
            'email' => ['sometimes', 'nullable', 'email', 'max:150'],
            'education' => ['sometimes', 'nullable', 'string', 'max:255'],
            'gender' => ['sometimes', 'nullable', Rule::in(['Laki-laki', 'Perempuan'])],
            'notes' => ['sometimes', 'nullable', 'string'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $employee = $this->route('employee');

                if (
                    $employee !== null
                    && $this->has('status')
                    && $this->input('status') !== $employee->status
                    && blank($this->input('status_change_reason'))
                ) {
                    $validator->errors()->add(
                        'status_change_reason',
                        'Alasan perubahan status wajib diisi.',
                    );
                }
            },
        ];
    }
}
