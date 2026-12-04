<?php

namespace App\Services\QuestionBank;

use App\Models\Indicator;
use App\Models\Question;
use App\Models\QuestionVersion;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Validation\ValidationException;

class QuestionBankPublicationValidator
{
    /**
     * @param  array<int, array<string, mixed>>  $indicatorOverrides
     */
    public function validate(
        int $assessmentTypeId,
        Collection $items,
        Collection $indicators,
        Collection $questions,
        Collection $versions,
        array $indicatorOverrides = [],
        bool $requireActiveQuestions = true,
    ): void {
        $seenQuestions = [];
        $scoreItemsByIndicator = [];

        foreach ($items as $item) {
            if ($item->display_order < 1) {
                $this->fail('items', 'Setiap item harus memiliki urutan minimal 1.');
            }

            $questionId = (int) $item->question_id;

            if (isset($seenQuestions[$questionId])) {
                $this->fail('items', 'Pertanyaan logis tidak boleh muncul lebih dari sekali dalam konfigurasi.');
            }

            $seenQuestions[$questionId] = true;
            $question = $questions->get($questionId);
            $version = $versions->get((int) $item->question_version_id);

            if (
                ! $question instanceof Question
                || ! $version instanceof QuestionVersion
                || (int) $version->question_id !== $questionId
            ) {
                $this->fail('items', 'Relasi pertanyaan dan versinya tidak valid.');
            }

            if ($requireActiveQuestions && $question->archived_at !== null) {
                $this->fail('items', 'Pertanyaan arsip tidak dapat dipublikasikan.');
            }

            if ($version->response_type === QuestionVersion::RESPONSE_TYPE_SCORE) {
                if (
                    $version->scale_min === null
                    || $version->scale_max === null
                    || (float) $version->scale_min < 0
                    || (float) $version->scale_max <= 0
                    || (float) $version->scale_min >= (float) $version->scale_max
                ) {
                    $this->fail('items', 'Rentang skala pertanyaan SCORE tidak valid.');
                }

                if ($item->indicator_id === null) {
                    $this->fail('items', 'Pertanyaan SCORE wajib memiliki indikator.');
                }

                $indicatorId = (int) $item->indicator_id;
                $indicator = $indicators->get($indicatorId);

                if (! $indicator instanceof Indicator) {
                    $this->fail('items', 'Indikator item tidak ditemukan.');
                }

                $attributes = $this->indicatorAttributes(
                    $indicator,
                    $indicatorOverrides[$indicatorId] ?? [],
                );
                $this->assertValidIndicator($attributes, $assessmentTypeId);

                if (
                    ! $this->sameDecimal($version->scale_min, $attributes['scale_min'])
                    || ! $this->sameDecimal($version->scale_max, $attributes['scale_max'])
                ) {
                    $this->fail('items', 'Rentang skala pertanyaan SCORE harus sama dengan rentang indikator.');
                }

                $scoreItemsByIndicator[$indicatorId][] = $item;
            } elseif ($version->response_type === QuestionVersion::RESPONSE_TYPE_TEXT) {
                if ($version->scale_min !== null || $version->scale_max !== null) {
                    $this->fail('items', 'Pertanyaan TEXT tidak boleh memiliki rentang skor.');
                }

                if ($item->indicator_id !== null) {
                    $indicatorId = (int) $item->indicator_id;
                    $indicator = $indicators->get($indicatorId);

                    if (! $indicator instanceof Indicator) {
                        $this->fail('items', 'Indikator item tidak ditemukan.');
                    }

                    $this->assertValidIndicator(
                        $this->indicatorAttributes(
                            $indicator,
                            $indicatorOverrides[$indicatorId] ?? [],
                        ),
                        $assessmentTypeId,
                    );
                }
            } else {
                $this->fail('items', 'Tipe respons versi pertanyaan tidak valid.');
            }
        }

        $totalWeightCents = 0;

        foreach ($scoreItemsByIndicator as $indicatorId => $scoreItems) {
            $requiredScoreExists = false;

            foreach ($scoreItems as $item) {
                if ($item->is_required) {
                    $requiredScoreExists = true;
                    break;
                }
            }

            if (! $requiredScoreExists) {
                $this->fail('items', 'Setiap indikator skor wajib memiliki minimal satu pertanyaan SCORE wajib.');
            }

            $indicator = $indicators->get((int) $indicatorId);
            $attributes = $this->indicatorAttributes(
                $indicator,
                $indicatorOverrides[(int) $indicatorId] ?? [],
            );
            $totalWeightCents += $this->weightCents($attributes['weight']);
        }

        foreach ($indicators as $indicator) {
            if (
                (int) $indicator->assessment_type_id !== $assessmentTypeId
                || ! $this->indicatorAttributes(
                    $indicator,
                    $indicatorOverrides[(int) $indicator->id] ?? [],
                )['is_active']
            ) {
                continue;
            }

            $indicatorId = (int) $indicator->id;

            if (! isset($scoreItemsByIndicator[$indicatorId])) {
                $this->fail('items', 'Setiap indikator aktif harus memiliki pertanyaan SCORE wajib.');
            }
        }

        if ($totalWeightCents !== 10000) {
            $this->fail('items', 'Total bobot indikator unik pada pertanyaan SCORE harus tepat 100%.');
        }
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function indicatorAttributes(Indicator $indicator, array $overrides): array
    {
        return array_replace([
            'assessment_type_id' => (int) $indicator->assessment_type_id,
            'weight' => $indicator->weight,
            'scale_min' => $indicator->scale_min,
            'scale_max' => $indicator->scale_max,
            'is_active' => (bool) $indicator->is_active,
        ], $overrides);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function assertValidIndicator(array $attributes, int $assessmentTypeId): void
    {
        $weightCents = $this->weightCents($attributes['weight']);

        if (
            (int) $attributes['assessment_type_id'] !== $assessmentTypeId
            || ! $attributes['is_active']
            || $weightCents < 0
            || $weightCents > 10000
            || ! is_numeric($attributes['scale_min'])
            || ! is_numeric($attributes['scale_max'])
            || (float) $attributes['scale_min'] < 0
            || (float) $attributes['scale_max'] <= 0
            || (float) $attributes['scale_min'] >= (float) $attributes['scale_max']
        ) {
            $this->fail('items', 'Indikator aktif, jenis asesmen, skala, atau bobot tidak valid.');
        }
    }

    private function weightCents(string|int|float|null $weight): int
    {
        $value = (string) $weight;

        if (! preg_match('/\A(\d+)(?:\.(\d{1,2}))?\z/', $value, $matches)) {
            return -1;
        }

        return ((int) $matches[1] * 100)
            + (int) str_pad($matches[2] ?? '', 2, '0');
    }

    private function sameDecimal(string|int|float|null $left, string|int|float|null $right): bool
    {
        return $left !== null
            && $right !== null
            && number_format((float) $left, 2, '.', '') === number_format((float) $right, 2, '.', '');
    }

    private function fail(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
