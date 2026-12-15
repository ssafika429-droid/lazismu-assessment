// Logika tampilan "Susun Soal Asesmen": istilah, pengelompokan soal per indikator,
// dan checklist kesiapan terbit.
//
// Checklist di sini hanya CERMINAN aturan backend
// (lazismu-backend/app/Services/QuestionBank/QuestionBankPublicationValidator.php)
// agar SDA tahu lebih awal apa yang kurang. Keputusan akhir tetap di backend:
// tombol Terbitkan tetap memanggil API publish, dan pesan penolakan backend ditampilkan apa adanya.

export const CONFIGURATION_STATUS_LABELS = {
  DRAFT: "Draf",
  PUBLISHED: "Terbit",
  SUPERSEDED: "Riwayat",
};

export const RESPONSE_TYPE_LABELS = {
  SCORE: "Skor",
  TEXT: "Uraian",
};

export function configurationStatusLabel(status) {
  return CONFIGURATION_STATUS_LABELS[status] ?? status ?? "—";
}

export function responseTypeLabel(type) {
  return RESPONSE_TYPE_LABELS[type] ?? type ?? "—";
}

// Bobot disimpan backend sebagai desimal 2 angka ("25.00"). Dihitung dalam sen
// agar 33.33 + 33.33 + 33.34 tepat 100 tanpa galat pembulatan.
export function weightToCents(weight) {
  const value = String(weight ?? "").trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) {
    const numeric = Number(value);
    return Number.isFinite(numeric) && value !== "" ? Math.round(numeric * 100) : null;
  }
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

export function formatWeight(weight) {
  const cents = weightToCents(weight);
  if (cents === null) return "—";
  const text = (cents / 100).toFixed(2).replace(/\.?0+$/, "");
  return `${text}%`;
}

export function formatScale(min, max) {
  if (min == null || max == null) return "—";
  const clean = (value) => String(Number(value)).replace(/\.0+$/, "");
  return `${clean(min)}–${clean(max)}`;
}

export function sameScale(leftMin, leftMax, rightMin, rightMax) {
  if ([leftMin, leftMax, rightMin, rightMax].some((value) => value == null || value === "")) {
    return false;
  }
  return Number(leftMin).toFixed(2) === Number(rightMin).toFixed(2)
    && Number(leftMax).toFixed(2) === Number(rightMax).toFixed(2);
}

const itemQuestionId = (item) => String(item.question_id ?? item.question?.id ?? "");
const isScore = (item) => item.question_version?.response_type === "SCORE";

// Mengelompokkan isi konfigurasi menurut indikator aktif jenis asesmen.
// - groups: satu kelompok per indikator aktif (urutan sesuai daftar indikator).
// - extraTextItems: soal Uraian tanpa indikator (pertanyaan tambahan).
// - unlinkedItems: soal yang perlu diperbaiki (Skor tanpa indikator, atau
//   terhubung ke indikator yang tidak aktif / bukan milik jenis ini).
export function groupConfigurationItems(items = [], indicators = []) {
  const indicatorIds = new Set(indicators.map((indicator) => String(indicator.id)));
  const groups = indicators.map((indicator) => ({
    indicator,
    items: [],
    scoreCount: 0,
    requiredScoreCount: 0,
  }));
  const groupById = new Map(groups.map((group) => [String(group.indicator.id), group]));
  const extraTextItems = [];
  const unlinkedItems = [];

  items.forEach((item) => {
    const indicatorId = item.indicator_id == null ? "" : String(item.indicator_id);
    if (indicatorId && indicatorIds.has(indicatorId)) {
      const group = groupById.get(indicatorId);
      group.items.push(item);
      if (isScore(item)) {
        group.scoreCount += 1;
        if (item.is_required) group.requiredScoreCount += 1;
      }
      return;
    }
    if (!indicatorId && !isScore(item)) {
      extraTextItems.push(item);
      return;
    }
    unlinkedItems.push(item);
  });

  return { groups, extraTextItems, unlinkedItems };
}

// Menghasilkan daftar pemeriksaan kesiapan terbit. Setiap pemeriksaan memiliki
// key, label (bahasa Indonesia), passed, dan detail yang menjelaskan apa yang kurang.
export function evaluatePublicationReadiness({ items = [], indicators = [] } = {}) {
  const { groups, unlinkedItems } = groupConfigurationItems(items, indicators);
  const indicatorById = new Map(indicators.map((indicator) => [String(indicator.id), indicator]));

  const totalCents = indicators.reduce((total, indicator) => {
    const cents = weightToCents(indicator.weight);
    return total + (cents ?? 0);
  }, 0);
  const totalLabel = formatWeight((totalCents / 100).toFixed(2));

  const indicatorsWithoutRequiredScore = groups
    .filter((group) => group.requiredScoreCount === 0)
    .map((group) => group.indicator.name);

  const unlinkedScoreItems = unlinkedItems.filter(isScore);
  const invalidTextLinks = unlinkedItems.filter((item) => !isScore(item));

  const scaleMismatches = items.filter((item) => {
    if (!isScore(item)) return false;
    const indicator = indicatorById.get(String(item.indicator_id ?? ""));
    if (!indicator) return false;
    return !sameScale(
      item.question_version?.scale_min,
      item.question_version?.scale_max,
      indicator.scale_min,
      indicator.scale_max,
    );
  });

  const archivedItems = items.filter((item) => item.question?.archived_at);

  const seen = new Map();
  items.forEach((item) => {
    const key = itemQuestionId(item);
    seen.set(key, (seen.get(key) ?? 0) + 1);
  });
  const duplicateCount = [...seen.values()].filter((count) => count > 1).length;

  const promptOf = (item) => item.question_version?.prompt ?? "Soal tanpa teks";

  const checks = [
    {
      key: "has_items",
      label: "Konfigurasi berisi minimal satu soal",
      passed: items.length > 0,
      detail: items.length > 0
        ? `${items.length} soal dipilih.`
        : "Belum ada soal. Pilih soal dari Bank Soal pada kelompok indikator.",
    },
    {
      key: "total_weight",
      label: "Total bobot indikator tepat 100%",
      passed: indicators.length > 0 && totalCents === 10000,
      detail: indicators.length === 0
        ? "Belum ada indikator aktif untuk jenis asesmen ini. Tambahkan di menu Indikator Penilaian."
        : totalCents === 10000
          ? "Total bobot 100%."
          : `Total bobot saat ini ${totalLabel}. Ubah bobot di menu Indikator Penilaian.`,
    },
    {
      key: "required_score_per_indicator",
      label: "Setiap indikator aktif memiliki minimal satu soal skor wajib",
      passed: indicators.length > 0 && indicatorsWithoutRequiredScore.length === 0,
      detail: indicatorsWithoutRequiredScore.length === 0
        ? (indicators.length > 0 ? "Semua indikator sudah memiliki soal skor wajib." : "Belum ada indikator aktif.")
        : `Belum ada soal skor wajib untuk: ${indicatorsWithoutRequiredScore.join(", ")}.`,
    },
    {
      key: "indicator_link",
      label: "Setiap soal terhubung ke indikator aktif yang benar",
      passed: unlinkedScoreItems.length === 0 && invalidTextLinks.length === 0,
      detail: unlinkedScoreItems.length + invalidTextLinks.length === 0
        ? "Semua soal skor terhubung ke indikator aktif jenis asesmen ini."
        : `${unlinkedScoreItems.length + invalidTextLinks.length} soal belum terhubung ke indikator aktif: ${[...unlinkedScoreItems, ...invalidTextLinks].map(promptOf).join("; ")}.`,
    },
    {
      key: "scale_match",
      label: "Skala soal skor sesuai dengan skala indikator",
      passed: scaleMismatches.length === 0,
      detail: scaleMismatches.length === 0
        ? "Semua skala soal skor sama dengan skala indikatornya."
        : `Skala berbeda pada: ${scaleMismatches.map(promptOf).join("; ")}.`,
    },
    {
      key: "no_archived",
      label: "Tidak ada soal yang sudah diarsipkan",
      passed: archivedItems.length === 0,
      detail: archivedItems.length === 0
        ? "Tidak ada soal arsip."
        : `Keluarkan soal arsip: ${archivedItems.map(promptOf).join("; ")}.`,
    },
    {
      key: "no_duplicate",
      label: "Tidak ada soal duplikat dalam konfigurasi",
      passed: duplicateCount === 0,
      detail: duplicateCount === 0
        ? "Setiap soal hanya muncul satu kali."
        : `${duplicateCount} soal muncul lebih dari sekali.`,
    },
  ];

  return {
    checks,
    ready: checks.every((check) => check.passed),
    totalWeightCents: totalCents,
  };
}
