// Bagian G. Catatan Kesimpulan & Rekomendasi SDA.
//
// Catatan disimpan lewat PUT /api/assessments/{id}/conclusion dan dibaca dari
// detail asesmen (field sda_conclusion). Agar catatan yang sudah tersimpan tidak
// terhapus tanpa sengaja, formulir hanya mengirim catatan jika isinya berbeda
// dengan yang tersimpan, dan hanya setelah catatan tersimpan berhasil dimuat.

// Sama dengan batas backend (StoreAssessmentConclusionRequest::MAX_CHARACTERS).
export const SDA_CONCLUSION_MAX_LENGTH = 16000;

// Backend memotong spasi di awal/akhir dan menyimpan teks kosong sebagai null.
export function normalizeConclusion(value) {
  const text = String(value ?? "").trim();
  return text === "" ? null : text;
}

// Membaca respons GET /api/assessments/{id}. ok=false jika field tidak ada
// (mis. backend belum diperbarui), sehingga formulir tidak menimpa apa pun.
export function readSavedConclusion(responseBody) {
  const detail = responseBody?.data;
  if (!detail || typeof detail !== "object" || !("sda_conclusion" in detail)) {
    return { ok: false, value: "" };
  }
  const value = detail.sda_conclusion;
  return { ok: true, value: typeof value === "string" ? value : "" };
}

export function hasConclusionChanged(current, saved) {
  return normalizeConclusion(current) !== normalizeConclusion(saved);
}

export function formatConclusionLength(value) {
  const used = String(value ?? "").length;
  return `${used.toLocaleString("id-ID")} / ${SDA_CONCLUSION_MAX_LENGTH.toLocaleString("id-ID")} karakter`;
}

// Penyimpanan catatan dilakukan paling akhir, setelah jawaban, absensi, wawancara,
// psikotes, dan nilai tersimpan, serta sebelum asesmen dikirim ke Kadiv. Jika hanya
// catatan yang gagal, pesan harus jelas menyebut bagian mana yang sudah tersimpan.
export function buildConclusionSaveFailureMessage({ assessmentId, reason, submitting }) {
  const detail = String(reason ?? "").trim() || "Gagal menyimpan Catatan Kesimpulan SDA.";
  return [
    `Data asesmen dan absensi untuk asesmen #${assessmentId} sudah tersimpan.`,
    `Namun, Catatan Kesimpulan SDA belum berhasil disimpan: ${detail}`,
    submitting ? "Asesmen belum dikirim ke Kadiv." : null,
    `Silakan tekan "${submitting ? "Submit Penilaian ke Kadiv" : "Simpan Draft"}" sekali lagi untuk mencoba menyimpan catatan kembali.`,
  ]
    .filter(Boolean)
    .join(" ");
}
