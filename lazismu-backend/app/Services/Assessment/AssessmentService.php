<?php

namespace App\Services\Assessment;

use App\Exceptions\QuestionConfigurationNotPublishedException;
use App\Models\Assessment;
use App\Models\AssessmentAttendance;
use App\Models\AssessmentHistory;
use App\Models\AssessmentInterview;
use App\Models\AssessmentPeriod;
use App\Models\AssessmentTest;
use App\Models\AssessmentType;
use App\Models\Employee;
use App\Models\Indicator;
use App\Models\Question;
use App\Models\QuestionBankConfiguration;
use App\Models\QuestionBankConfigurationItem;
use App\Models\QuestionVersion;
use App\Models\User;
use App\Services\QuestionBank\QuestionBankPublicationValidator;
use App\Support\AssessmentParticipantScope;
use App\Models\AssessmentFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class AssessmentService extends AssessmentServiceSupport
{
    public function __construct(
        private readonly QuestionBankPublicationValidator $publicationValidator,
    ) {}

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function create(User $actor, array $attributes): Assessment
    {
        $this->authorizeRole($actor, 'sda');

        $data = $this->validateInput($attributes, [
            'employee_id' => ['required', 'integer', 'min:1'],
            'assessment_type_id' => ['required', 'integer', 'min:1'],
            'assessment_period_id' => ['sometimes', 'nullable', 'integer', 'min:1'],
        ]);

        return $this->withAssessmentCreationLock((int) $data['assessment_type_id'], function () use ($actor, $data): Assessment {
            $type = AssessmentType::query()->findOrFail($data['assessment_type_id']);

            if (! $type->is_active) {
                throw ValidationException::withMessages([
                    'assessment_type_id' => 'Jenis asesmen tidak aktif.',
                ]);
            }

            if (isset($data['assessment_period_id'])) {
                $period = AssessmentPeriod::query()->findOrFail($data['assessment_period_id']);

                if (! $period->is_active) {
                    throw ValidationException::withMessages([
                        'assessment_period_id' => 'Periode asesmen tidak aktif.',
                    ]);
                }
            }

            $configurations = QuestionBankConfiguration::query()
                ->where('assessment_type_id', $type->id)
                ->where('status', QuestionBankConfiguration::STATUS_PUBLISHED)
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            if ($configurations->isEmpty()) {
                throw new QuestionConfigurationNotPublishedException;
            }

            if ($configurations->count() !== 1) {
                throw new ConflictHttpException('Terdapat lebih dari satu konfigurasi PUBLISHED untuk jenis asesmen ini.');
            }

            $configuration = $configurations->first();

            if ($configuration->published_at === null) {
                throw new ConflictHttpException('Konfigurasi PUBLISHED tidak memiliki waktu publikasi yang valid.');
            }

            $items = QuestionBankConfigurationItem::query()
                ->where('configuration_id', $configuration->id)
                ->orderBy('display_order')
                ->orderBy('id')
                ->get();
            $itemIndicatorIds = $items->pluck('indicator_id')->filter()->all();
            $indicatorIds = Indicator::query()
                ->where('assessment_type_id', $type->id)
                ->where('is_active', true)
                ->pluck('id')
                ->merge($itemIndicatorIds)
                ->unique()
                ->values();
            $indicators = Indicator::query()
                ->whereIn('id', $indicatorIds)
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');
            $questions = Question::query()
                ->whereIn('id', $items->pluck('question_id')->unique())
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');
            $versions = QuestionVersion::query()
                ->whereIn('id', $items->pluck('question_version_id')->unique())
                ->orderBy('id')
                ->get()
                ->keyBy('id');

            $this->publicationValidator->validate(
                (int) $type->id,
                $items,
                $indicators,
                $questions,
                $versions,
                [],
                false,
            );

            $duplicateAssessment = Assessment::query()
                ->where('employee_id', $data['employee_id'])
                ->where('assessment_type_id', $data['assessment_type_id'])
                ->when(
                    isset($data['assessment_period_id']),
                    fn ($query) => $query->where('assessment_period_id', $data['assessment_period_id']),
                    fn ($query) => $query->whereNull('assessment_period_id'),
                )
                ->exists();

            if ($duplicateAssessment) {
                throw ValidationException::withMessages([
                    'employee_id' => 'Asesmen untuk karyawan, jenis, dan periode tersebut sudah tercatat.',
                ]);
            }

            $employee = Employee::query()->findOrFail($data['employee_id']);

            if (! AssessmentParticipantScope::isEligible((string) $type->code, $employee->status)) {
                throw ValidationException::withMessages([
                    'employee_id' => sprintf(
                        'Karyawan berstatus "%s" tidak termasuk cakupan penilaian %s. Cakupan ini hanya untuk status: %s.',
                        (string) $employee->status,
                        (string) $type->name,
                        implode(', ', AssessmentParticipantScope::statusesFor((string) $type->code)),
                    ),
                ]);
            }

            $indicatorDefinitions = $indicators
                ->filter(fn (Indicator $indicator): bool => (int) $indicator->assessment_type_id === (int) $type->id
                    && (bool) $indicator->is_active)
                ->map(fn (Indicator $indicator): array => [
                    'id' => (int) $indicator->id,
                    'weight' => (string) $indicator->weight,
                    'scale_min' => (string) $indicator->scale_min,
                    'scale_max' => (string) $indicator->scale_max,
                ])
                ->values()
                ->all();

            $assessment = new Assessment;
            $assessment->forceFill([
                ...$data,
                'assessment_code' => $this->generateAssessmentCode(),
                'created_by' => $actor->id,
                'status' => 'DRAFT',
                'total_score' => '0.00',
                'average_score' => '0.00',
                'score_percentage' => '0.00',
            ])->save();

            foreach ($items as $item) {
                $version = $versions->get((int) $item->question_version_id);
                $indicator = $item->indicator_id === null
                    ? null
                    : $indicators->get((int) $item->indicator_id);

                if (! $version instanceof QuestionVersion || ($item->indicator_id !== null && ! $indicator instanceof Indicator)) {
                    throw ValidationException::withMessages([
                        'configuration' => 'Item konfigurasi memiliki relasi yang tidak valid.',
                    ]);
                }

                $assessment->questionSnapshots()->create([
                    'configuration_id' => (int) $configuration->id,
                    'configuration_item_id' => (int) $item->id,
                    'question_version_id' => (int) $version->id,
                    'prompt_snapshot' => $version->prompt,
                    'response_type_snapshot' => $version->response_type,
                    'is_required_snapshot' => (bool) $item->is_required,
                    'display_order_snapshot' => (int) $item->display_order,
                    'question_scale_min_snapshot' => $version->scale_min,
                    'question_scale_max_snapshot' => $version->scale_max,
                    'indicator_id' => $indicator?->id,
                    'indicator_code_snapshot' => $indicator?->indicator_code,
                    'indicator_name_snapshot' => $indicator?->name,
                    'indicator_scale_min_snapshot' => $indicator?->scale_min,
                    'indicator_scale_max_snapshot' => $indicator?->scale_max,
                    'indicator_weight_snapshot' => $indicator?->weight,
                ]);
            }

            $this->storeIndicatorSnapshot(
                $actor,
                $assessment,
                $indicatorDefinitions,
            );

            $history = new AssessmentHistory;
            $history->forceFill([
                'assessment_id' => $assessment->id,
                'old_status' => null,
                'new_status' => 'DRAFT',
                'action' => 'CREATE',
                'description' => 'Asesmen dibuat oleh SDA.',
                'performed_by' => $actor->id,
            ])->save();

            $this->writeAudit(
                $actor,
                'CREATE',
                'assessments',
                (int) $assessment->id,
                null,
                [
                    'assessment_code' => $assessment->assessment_code,
                    'employee_id' => $assessment->employee_id,
                    'assessment_type_id' => $assessment->assessment_type_id,
                    'assessment_period_id' => $assessment->assessment_period_id,
                    'status' => 'DRAFT',
                ],
            );

            return $assessment;
        });
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function recordAttendance(User $actor, int $assessmentId, array $attributes): AssessmentAttendance
    {
        $data = $this->validateInput($attributes, [
            'period_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'work_days' => ['required', 'integer', 'min:0', 'max:2147483647'],
            'present' => ['required', 'integer', 'min:0', 'max:2147483647'],
            'permit' => ['required', 'integer', 'min:0', 'max:2147483647'],
            'sick' => ['required', 'integer', 'min:0', 'max:2147483647'],
            'business_trip_days' => ['required', 'integer', 'min:0', 'max:2147483647'],
            'leave_days' => ['required', 'integer', 'min:0', 'max:2147483647'],
            'alpha' => ['required', 'integer', 'min:0', 'max:2147483647'],
            'late' => ['required', 'integer', 'min:0', 'max:2147483647'],
            'notes' => ['sometimes', 'nullable', 'string'],
        ]);

        return DB::transaction(function () use ($actor, $assessmentId, $data): AssessmentAttendance {
            $assessment = $this->lockAssessment($assessmentId);
            $this->authorizeSdaEdit($actor, $assessment);

            if ($data['work_days'] === 0) {
                throw ValidationException::withMessages([
                    'work_days' => 'Hari kerja harus lebih dari nol untuk menghitung persentase kehadiran.',
                ]);
            }

            $attendedDays = $data['present']
                + $data['permit']
                + $data['sick']
                + $data['business_trip_days'];
            $percentage = round(($attendedDays / $data['work_days']) * 100, 2);

            if ($percentage > 100) {
                throw ValidationException::withMessages([
                    'attendance_percentage' => 'Jumlah hari hadir tidak boleh melebihi jumlah hari kerja.',
                ]);
            }

            $data['attendance_percentage'] = number_format($percentage, 2, '.', '');

            $attendance = $assessment->attendance()->firstOrNew();
            $oldData = $attendance->exists ? $attendance->only(array_keys($data)) : null;
            $attendance->forceFill($data)->save();
            $newData = $attendance->only(array_keys($data));

            $this->writeFieldAudit(
                $actor,
                $oldData === null ? 'CREATE' : 'UPDATE',
                'assessment_attendance',
                (int) $attendance->id,
                $oldData,
                $newData,
            );

            return $attendance;
        });
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    /**
     * Bagian G: Catatan Kesimpulan & Rekomendasi SDA (uraian bebas).
     * Hanya SDA, hanya saat asesmen DRAFT atau PERLU_REVISI. Teks kosong disimpan sebagai null.
     * Perubahan dicatat di audit_logs (hanya jika isinya benar-benar berubah).
     */
    public function saveConclusion(User $actor, int $assessmentId, ?string $conclusion): Assessment
    {
        $normalized = $conclusion === null ? null : trim($conclusion);
        if ($normalized === '') {
            $normalized = null;
        }

        return DB::transaction(function () use ($actor, $assessmentId, $normalized): Assessment {
            $assessment = $this->lockAssessment($assessmentId);
            $this->authorizeSdaEdit($actor, $assessment);

            $oldConclusion = $assessment->sda_conclusion;
            $assessment->forceFill(['sda_conclusion' => $normalized])->save();

            $this->writeFieldAudit(
                $actor,
                'SDA_CONCLUSION_UPDATE',
                'assessments',
                (int) $assessment->id,
                ['sda_conclusion' => $oldConclusion],
                ['sda_conclusion' => $normalized],
            );

            return $assessment;
        });
    }

    public function saveInterview(User $actor, int $assessmentId, array $attributes): AssessmentInterview
    {
        $fields = [
            'commitment',
            'self_description',
            'achievements',
            'problem_solving',
            'family_relations',
            'teamwork',
            'positive_traits',
            'negative_traits',
            'work_initiative',
            'aik_knowledge',
            'zakat_institutions',
            'philanthropy_knowledge',
            'lazismu_knowledge',
        ];
        $rules = array_fill_keys($fields, ['sometimes', 'nullable', 'string']);
        $data = $this->validateInput($attributes, $rules);

        if ($data === []) {
            throw ValidationException::withMessages([
                'interview' => 'Isi setidaknya satu bagian wawancara.',
            ]);
        }

        return DB::transaction(function () use ($actor, $assessmentId, $data): AssessmentInterview {
            $assessment = $this->lockAssessment($assessmentId);
            $this->authorizeSdaEdit($actor, $assessment);

            $interview = $assessment->interview()->firstOrNew();
            $oldData = $interview->exists ? $interview->only(array_keys($data)) : null;
            $interview->forceFill($data)->save();
            $newData = $interview->only(array_keys($data));

            $this->writeFieldAudit(
                $actor,
                $oldData === null ? 'CREATE' : 'UPDATE',
                'assessment_interviews',
                (int) $interview->id,
                $oldData,
                $newData,
            );

            return $interview;
        });
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function saveTests(User $actor, int $assessmentId, array $attributes): AssessmentTest
    {
        $fields = ['disc_result', 'kreaplin_result', 'aik_result', 'cognitive_result'];
        $rules = array_fill_keys($fields, ['sometimes', 'nullable', 'string']);
        $data = $this->validateInput($attributes, $rules);

        if ($data === []) {
            throw ValidationException::withMessages([
                'tests' => 'Isi setidaknya satu hasil tes.',
            ]);
        }

        return DB::transaction(function () use ($actor, $assessmentId, $data): AssessmentTest {
            $assessment = $this->lockAssessment($assessmentId);
            $this->authorizeSdaEdit($actor, $assessment);

            $tests = $assessment->tests()->firstOrNew();
            $oldData = $tests->exists ? $tests->only(array_keys($data)) : null;
            $tests->forceFill($data)->save();
            $newData = $tests->only(array_keys($data));

            $this->writeFieldAudit(
                $actor,
                $oldData === null ? 'CREATE' : 'UPDATE',
                'assessment_tests',
                (int) $tests->id,
                $oldData,
                $newData,
            );

            return $tests;
        });
    }

    /**
     * Alasan penghapusan ditolak, atau null bila asesmen aman dihapus. Hanya DRAFT yang belum pernah
     * dikirim (tanpa review, tanpa riwayat selain pembuatan) yang boleh dihapus; selebihnya adalah
     * bagian dari riwayat dan harus dipertahankan.
     */
    public function deletionBlockReason(Assessment $assessment): ?string
    {
        return $assessment->deleteBlockReason()
            ?? ($assessment->histories()->where('action', '!=', 'CREATE')->exists()
                ? 'Asesmen ini sudah pernah dikirim sebelumnya sehingga riwayatnya harus dipertahankan dan tidak dapat dihapus.'
                : null);
    }

    /**
     * Menghapus permanen asesmen DRAFT yang belum pernah dikirim beserta isinya (jawaban, snapshot,
     * nilai, absensi, dokumen). Dicatat di audit_logs. Tanpa perubahan skema database.
     *
     * @return array<string, mixed>
     */
    public function deleteDraft(User $actor, int $assessmentId): array
    {
        $this->authorizeRole($actor, 'sda');
        $paths = [];

        $summary = DB::transaction(function () use ($actor, $assessmentId, &$paths): array {
            $assessment = $this->lockAssessment($assessmentId);

            if ($reason = $this->deletionBlockReason($assessment)) {
                throw new ConflictHttpException($reason);
            }

            $summary = [
                'assessment_code' => $assessment->assessment_code,
                'employee_id' => $assessment->employee_id,
                'assessment_type_id' => $assessment->assessment_type_id,
                'status' => $assessment->status,
            ];
            $paths = AssessmentFile::query()->where('assessment_id', $assessment->id)->pluck('file_path')->all();

            DB::table('assessment_answers')->whereIn(
                'snapshot_id',
                DB::table('assessment_question_snapshots')->where('assessment_id', $assessment->id)->select('id'),
            )->delete();
            DB::table('assessment_question_snapshots')->where('assessment_id', $assessment->id)->delete();
            DB::table('assessment_histories')->where('assessment_id', $assessment->id)->delete();
            $assessment->delete();

            $this->writeAudit($actor, 'assessment.draft_deleted', 'assessments', $assessmentId, $summary, null);

            return $summary;
        });

        foreach ($paths as $path) {
            try {
                Storage::disk(AssessmentFileService::DISK)->delete((string) $path);
            } catch (\Throwable $exception) {
                Log::warning('Dokumen asesmen yang dihapus belum terhapus dari penyimpanan.', [
                    'assessment_id' => $assessmentId,
                    'path' => $path,
                    'error' => $exception->getMessage(),
                ]);
            }
        }

        return $summary;
    }

    protected function generateAssessmentCode(): string
    {
        $year = now()->format('Y');
        $prefix = 'ASM-'.$year.'-';
        $existingCodes = Assessment::query()
            ->where('assessment_code', 'like', $prefix.'%')
            ->pluck('assessment_code');
        $highestSequence = 0;

        foreach ($existingCodes as $existingCode) {
            if (preg_match('/^ASM-\d{4}-(\d+)$/', $existingCode, $matches) === 1) {
                $highestSequence = max($highestSequence, (int) $matches[1]);
            }
        }

        do {
            $code = $prefix.str_pad((string) ++$highestSequence, 4, '0', STR_PAD_LEFT);
        } while (Assessment::query()->where('assessment_code', $code)->exists());

        return $code;
    }
}
