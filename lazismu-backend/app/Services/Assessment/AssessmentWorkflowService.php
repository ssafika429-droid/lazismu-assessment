<?php

namespace App\Services\Assessment;

use App\Models\Assessment;
use App\Models\AssessmentAnswer;
use App\Models\AssessmentQuestionSnapshot;
use App\Models\AssessmentReview;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AssessmentWorkflowService extends AssessmentServiceSupport
{
    public function submit(User $actor, int $assessmentId): Assessment
    {
        $this->authorizeRole($actor, 'sda');

        return DB::transaction(function () use ($actor, $assessmentId): Assessment {
            $assessment = $this->lockAssessment($assessmentId);
            $this->authorizeSdaEdit($actor, $assessment);

            $questionSnapshots = $assessment->questionSnapshots()
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            if ($questionSnapshots->isEmpty()) {
                $indicators = $this->indicatorDefinitionsFor($assessment, $actor);

                if ($indicators === []) {
                    throw ValidationException::withMessages([
                        'scores' => 'Jenis asesmen belum memiliki indikator aktif.',
                    ]);
                }

                $snapshotWeightUnits = collect($indicators)->sum(
                    fn (array $indicator): int => $this->decimalToUnits($indicator['weight'], 2),
                );

                if ($snapshotWeightUnits !== 10000) {
                    throw ValidationException::withMessages([
                        'scores' => 'Total bobot indikator snapshot harus tepat 100%.',
                    ]);
                }

                $scores = $assessment->scores()->lockForUpdate()->get();
                $scoresByIndicator = $scores->keyBy('indicator_id');

                foreach ($indicators as $indicator) {
                    if (! $scoresByIndicator->has($indicator['id'])) {
                        throw ValidationException::withMessages([
                            'scores' => 'Semua indikator dalam snapshot asesmen harus memiliki skor sebelum diajukan.',
                        ]);
                    }
                }

                $snapshotIndicatorIds = array_column($indicators, 'id');

                if ($scores->contains(fn ($score): bool => ! in_array((int) $score->indicator_id, $snapshotIndicatorIds, true))) {
                    throw ValidationException::withMessages([
                        'scores' => 'Terdapat skor di luar snapshot indikator asesmen.',
                    ]);
                }

                $scoreWeightUnits = $scores->sum(
                    fn ($score): int => $this->decimalToUnits($score->weight_snapshot, 2),
                );

                if ($scoreWeightUnits !== $snapshotWeightUnits) {
                    throw ValidationException::withMessages([
                        'scores' => 'Bobot snapshot pada skor tidak sesuai dengan snapshot asesmen.',
                    ]);
                }

                $this->refreshSummary($assessment);
            } else {
                $answers = AssessmentAnswer::query()
                    ->whereIn('snapshot_id', $questionSnapshots->modelKeys())
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();

                $this->validateQuestionBankAnswers($questionSnapshots, $answers);
                $this->aggregateQuestionBankScores($actor, $assessment, $questionSnapshots, $answers);
            }

            $assessment->loadMissing('assessmentType:id,code');

            if (
                in_array($assessment->assessmentType?->code, AssessmentPromotionService::PROMOTION_TYPES, true)
                && trim((string) $assessment->promotionDetail()->value('proposed_position')) === ''
            ) {
                throw ValidationException::withMessages([
                    'proposed_position' => 'Jabatan tujuan wajib diisi sebelum pengajuan Promosi dikirim.',
                ]);
            }

            $this->transition(
                $assessment,
                $actor,
                'DIAJUKAN',
                'SUBMIT',
                'Asesmen diajukan untuk proses review Kepala Divisi.',
                'SUBMIT',
                ['submitted_at' => now(), 'final_result' => null],
            );

            $this->transition(
                $assessment,
                $actor,
                'REVIEW_KADIV',
                'FORWARDED',
                'Asesmen masuk antrean review Kepala Divisi.',
                'FORWARDED',
            );

            $assessment->loadMissing('employee:id,division_id');
            $divisionId = $assessment->employee?->division_id;

            if ($divisionId !== null) {
                $this->notifyRole(
                    $assessment,
                    'kadiv',
                    'ASSESSMENT_SUBMITTED',
                    'Asesmen menunggu review',
                    "Asesmen {$assessment->assessment_code} menunggu review Kadiv.",
                    divisionId: (int) $divisionId,
                );
            }

            return $assessment;
        });
    }

    /**
     * @param  EloquentCollection<int, AssessmentQuestionSnapshot>  $snapshots
     * @param  EloquentCollection<int, AssessmentAnswer>  $answers
     */
    private function validateQuestionBankAnswers(
        EloquentCollection $snapshots,
        EloquentCollection $answers,
    ): void {
        $answersBySnapshot = $answers->keyBy('snapshot_id');

        foreach ($snapshots as $snapshot) {
            $attribute = 'answers.'.$snapshot->id;
            $responseType = $snapshot->response_type_snapshot;

            if (! in_array($responseType, ['SCORE', 'TEXT'], true)) {
                throw ValidationException::withMessages([
                    $attribute => 'Tipe respons snapshot tidak valid.',
                ]);
            }

            $answer = $answersBySnapshot->get($snapshot->id);

            if ($answer === null) {
                if ($snapshot->is_required_snapshot) {
                    throw ValidationException::withMessages([
                        $attribute => 'Jawaban wajib harus diisi sebelum asesmen diajukan.',
                    ]);
                }

                continue;
            }

            if ($answer->response_type !== $responseType) {
                throw ValidationException::withMessages([
                    $attribute => 'Tipe jawaban tidak sesuai dengan snapshot pertanyaan.',
                ]);
            }

            if ($responseType === 'SCORE') {
                $minimum = $snapshot->question_scale_min_snapshot;
                $maximum = $snapshot->question_scale_max_snapshot;

                if (
                    $minimum === null
                    || $maximum === null
                ) {
                    throw ValidationException::withMessages([
                        $attribute => 'Jawaban SCORE atau skala snapshot tidak valid.',
                    ]);
                }

                $minimumUnits = $this->decimalToUnits($minimum, 2);
                $maximumUnits = $this->decimalToUnits($maximum, 2);
                $scoreUnits = $this->questionBankScoreUnits($answer, $attribute);

                if (
                    $minimumUnits < 0
                    || $maximumUnits <= 0
                    || $maximumUnits <= $minimumUnits
                    || $scoreUnits < $minimumUnits
                    || $scoreUnits > $maximumUnits
                ) {
                    throw ValidationException::withMessages([
                        $attribute => 'Nilai jawaban harus berada dalam rentang skala snapshot.',
                    ]);
                }

                continue;
            }

            if (
                $answer->score_value !== null
                || ! is_string($answer->text_value)
                || preg_match('/(*UCP)\A[\p{Z}\s\x00]*\z/u', $answer->text_value) === 1
            ) {
                throw ValidationException::withMessages([
                    $attribute => 'Jawaban TEXT tidak boleh kosong atau hanya whitespace.',
                ]);
            }
        }
    }

    /**
     * @param  array{action: string, comments?: string|null, notes?: string|null}  $attributes
     */
    public function review(User $actor, int $assessmentId, array $attributes): Assessment
    {
        $rules = [
            'action' => ['required', 'string', 'in:APPROVE,REVISION,REJECT'],
            'comments' => ['sometimes', 'nullable', 'string'],
            'notes' => ['sometimes', 'nullable', 'string'],
        ];

        if (($attributes['action'] ?? null) === 'REVISION') {
            $rules['comments'] = [
                'required',
                'string',
                'not_regex:/(*UCP)\A[\p{Z}\s\x00]*\z/u',
            ];
        }

        $data = $this->validateInput($attributes, $rules);

        return DB::transaction(function () use ($actor, $assessmentId, $data): Assessment {
            $assessment = $this->lockAssessment($assessmentId);
            $role = $actor->role()->value('name');
            $this->assertCanAccessAssessment($actor, $assessment);

            if ($role === 'kadiv') {
                $requiredStatus = 'REVIEW_KADIV';
                $approvedStatus = 'REVIEW_MANAGER';
            } elseif ($role === 'manager') {
                $requiredStatus = 'REVIEW_MANAGER';
                $approvedStatus = 'DISETUJUI';
            } else {
                $this->authorizeRole($actor, 'kadiv', 'manager');
                throw new \LogicException('Peran reviewer tidak dikenali.');
            }

            $this->authorizeRole($actor, $role);

            $allowedActions = $role === 'kadiv'
                ? ['APPROVE', 'REVISION']
                : ['APPROVE', 'REVISION', 'REJECT'];

            if (! in_array($data['action'], $allowedActions, true)) {
                throw new AuthorizationException('Aksi review tidak diizinkan untuk peran Anda.');
            }

            if ($assessment->status !== $requiredStatus) {
                throw ValidationException::withMessages([
                    'assessment' => 'Asesmen tidak berada pada tahap review yang sesuai untuk peran Anda.',
                ]);
            }

            $review = new AssessmentReview;
            $review->forceFill([
                'assessment_id' => $assessment->id,
                'reviewer_id' => $actor->id,
                'reviewer_role' => $role,
                'action' => $data['action'],
                'comments' => $data['comments'] ?? null,
                'notes' => $data['notes'] ?? null,
            ])->save();

            if ($data['action'] === 'APPROVE') {
                $newStatus = $approvedStatus;
                $historyAction = $role === 'kadiv' ? 'APPROVE_KADIV' : 'APPROVE_MANAGER';
                $description = $role === 'kadiv'
                    ? 'Kadiv menyetujui asesmen dan meneruskannya ke Manager Eksekutif.'
                    : 'Manager Eksekutif menyetujui asesmen.';
            } elseif ($data['action'] === 'REVISION') {
                $newStatus = 'PERLU_REVISI';
                $historyAction = 'REQUEST_REVISION';
                $description = 'Reviewer meminta perbaikan asesmen.';
            } else {
                $newStatus = 'DITOLAK';
                $historyAction = 'REJECT';
                $description = 'Reviewer menolak asesmen.';
            }

            $this->transition(
                $assessment,
                $actor,
                $newStatus,
                $historyAction,
                $description,
                $data['action'],
            );

            if ($role === 'manager') {
                // Keputusan Manager hanya keputusan asesmen; jabatan/status karyawan tidak diubah.
                $assessment->forceFill(['final_result' => [
                    'APPROVE' => 'Disetujui',
                    'REVISION' => 'Perlu Revisi',
                    'REJECT' => 'Ditolak',
                ][$data['action']]])->save();
            }

            if ($data['action'] === 'REVISION') {
                $this->notifyRole(
                    $assessment,
                    'sda',
                    'ASSESSMENT_REVISION_REQUESTED',
                    'Asesmen memerlukan revisi',
                    ucfirst($role)." meminta revisi untuk asesmen {$assessment->assessment_code}.",
                    userId: $assessment->created_by === null ? null : (int) $assessment->created_by,
                );
            } elseif ($role === 'kadiv' && $data['action'] === 'APPROVE') {
                $this->notifyRole(
                    $assessment,
                    'manager',
                    'ASSESSMENT_FORWARDED',
                    'Asesmen menunggu review Manager',
                    "Asesmen {$assessment->assessment_code} telah disetujui Kadiv dan menunggu review Manager.",
                );
            } elseif ($role === 'manager') {
                $this->notifyRole(
                    $assessment,
                    'sda',
                    'ASSESSMENT_FINAL_DECISION',
                    'Keputusan akhir asesmen',
                    "Keputusan akhir asesmen {$assessment->assessment_code}: {$newStatus}.",
                    userId: $assessment->created_by === null ? null : (int) $assessment->created_by,
                );
            }

            return $assessment;
        });
    }

    public function close(User $actor, int $assessmentId): Assessment
    {
        $this->authorizeRole($actor, 'manager');

        return DB::transaction(function () use ($actor, $assessmentId): Assessment {
            $assessment = $this->lockAssessment($assessmentId);
            $this->assertCanAccessAssessment($actor, $assessment);

            if ($assessment->status !== 'DISETUJUI') {
                throw ValidationException::withMessages([
                    'assessment' => 'Hanya asesmen yang telah disetujui Manager yang dapat ditutup.',
                ]);
            }

            $this->transition(
                $assessment,
                $actor,
                'SELESAI',
                'CLOSE',
                'Asesmen ditutup secara administratif.',
                'CLOSE',
                ['completed_at' => now()],
            );

            $this->notifyRole(
                $assessment,
                'sda',
                'ASSESSMENT_CLOSED',
                'Asesmen ditutup',
                "Asesmen {$assessment->assessment_code} telah ditutup.",
                userId: $assessment->created_by === null ? null : (int) $assessment->created_by,
            );

            return $assessment;
        });
    }

    private function notifyRole(
        Assessment $assessment,
        string $role,
        string $type,
        string $title,
        string $message,
        ?int $divisionId = null,
        ?int $userId = null,
    ): void {
        if (($role === 'kadiv' && $divisionId === null) || ($role === 'sda' && $userId === null)) {
            return;
        }

        User::query()
            ->where('is_active', true)
            ->whereHas('role', fn ($query) => $query->where('name', $role))
            ->when($divisionId !== null, fn ($query) => $query->where('division_id', $divisionId))
            ->when($userId !== null, fn ($query) => $query->whereKey($userId))
            ->get(['id'])
            ->each(fn (User $recipient) => $recipient->notifications()->create([
                'assessment_id' => $assessment->id,
                'type' => $type,
                'title' => $title,
                'message' => $message,
            ]));
    }
}
