<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;

class StoreAssessmentConclusionRequest extends FormRequest
{
    /**
     * Kolom TEXT MySQL menampung 65.535 byte. Satu karakter utf8mb4 paling banyak 4 byte,
     * jadi 16.000 karakter selalu muat (paling banyak 64.000 byte).
     */
    public const MAX_CHARACTERS = 16000;

    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'sda_conclusion' => ['present', 'nullable', 'string', 'max:'.self::MAX_CHARACTERS],
            'assessment_id' => ['prohibited'],
            'final_result' => ['prohibited'],
            'status' => ['prohibited'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'sda_conclusion.present' => 'Catatan kesimpulan SDA wajib dikirim (boleh kosong).',
            'sda_conclusion.string' => 'Catatan kesimpulan SDA harus berupa teks.',
            'sda_conclusion.max' => 'Catatan kesimpulan SDA maksimal '.self::MAX_CHARACTERS.' karakter.',
        ];
    }
}
