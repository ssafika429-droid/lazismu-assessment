<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Facades\DB;

#[Fillable(['created_by', 'archived_at'])]
class Question extends Model
{
    protected function casts(): array
    {
        return [
            'created_by' => 'integer',
            'archived_at' => 'datetime',
        ];
    }

    public function versions(): HasMany
    {
        return $this->hasMany(QuestionVersion::class, 'question_id');
    }

    public function latestVersion(): HasOne
    {
        return $this->hasOne(QuestionVersion::class, 'question_id')
            ->ofMany('version_number', 'max');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function configurationItems(): HasMany
    {
        return $this->hasMany(QuestionBankConfigurationItem::class, 'question_id');
    }

    /**
     * Alasan pertanyaan tidak boleh dihapus permanen, atau null bila belum pernah dipakai.
     * Pertanyaan yang tercantum di formulir mana pun (draf, terbit, atau riwayat) atau sudah menjadi
     * snapshot asesmen harus dipertahankan agar formulir lama dan jawaban asesmen tetap utuh.
     */
    public function deleteBlockReason(): ?string
    {
        $used = $this->getAttribute('used_in_assessments');
        if ($used === null) {
            $used = DB::table('assessment_question_snapshots')
                ->whereIn('question_version_id', DB::table('question_versions')->where('question_id', $this->id)->select('id'))
                ->exists();
        }

        if ($used) {
            return 'Pertanyaan ini sudah digunakan pada asesmen, jadi tidak dapat dihapus agar jawaban dan snapshot asesmen lama tetap utuh. Arsipkan saja agar tidak muncul untuk formulir baru.';
        }

        $inForms = $this->relationLoaded('configurationItems')
            ? $this->configurationItems->isNotEmpty()
            : $this->configurationItems()->exists();

        if ($inForms) {
            return 'Pertanyaan ini tercantum di formulir asesmen (termasuk riwayat versi formulir), jadi tidak dapat dihapus. Lepaskan dari formulir yang masih berupa draf, atau arsipkan saja.';
        }

        return null;
    }
}
