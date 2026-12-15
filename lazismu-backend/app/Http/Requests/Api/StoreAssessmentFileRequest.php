<?php

namespace App\Http\Requests\Api;

use App\Services\Assessment\AssessmentFileService;
use App\Services\Assessment\AssessmentFileTypeDetector;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Validasi awal unggahan Bagian F. Pemeriksaan isi file (MIME sebenarnya) dan
 * kecocokan ekstensi dilakukan di AssessmentFileService.
 */
class StoreAssessmentFileRequest extends FormRequest
{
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
            'file' => [
                'required',
                'file',
                'max:'.AssessmentFileService::MAX_FILE_SIZE_KB,
                'extensions:'.implode(',', AssessmentFileTypeDetector::allowedExtensions()),
            ],
            'assessment_id' => ['prohibited'],
            'uploaded_by' => ['prohibited'],
            'file_path' => ['prohibited'],
            'stored_name' => ['prohibited'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'file.required' => 'Pilih dokumen yang akan diunggah.',
            'file.file' => 'Dokumen gagal diunggah. Pastikan ukurannya tidak lebih dari 5 MB, lalu coba lagi.',
            'file.uploaded' => 'Dokumen gagal diunggah. Pastikan ukurannya tidak lebih dari 5 MB, lalu coba lagi.',
            'file.max' => 'Ukuran dokumen maksimal 5 MB.',
            'file.extensions' => 'Format dokumen harus PDF, JPG, JPEG, PNG, DOCX, atau XLSX.',
        ];
    }
}
