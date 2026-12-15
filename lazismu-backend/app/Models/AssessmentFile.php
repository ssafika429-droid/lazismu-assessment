<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['assessment_id', 'original_name', 'mime_type', 'file_size'])]
class AssessmentFile extends Model
{
    public const CREATED_AT = 'uploaded_at';

    public const UPDATED_AT = null;

    /**
     * Lokasi penyimpanan tidak boleh ikut terkirim bila model ini diserialisasi.
     *
     * @var list<string>
     */
    protected $hidden = ['stored_name', 'file_path'];

    protected function casts(): array
    {
        return [
            'assessment_id' => 'integer',
            'file_size' => 'integer',
            'uploaded_by' => 'integer',
            'uploaded_at' => 'datetime',
        ];
    }

    public function assessment(): BelongsTo
    {
        return $this->belongsTo(Assessment::class, 'assessment_id');
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
