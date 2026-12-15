import assert from "node:assert/strict";
import test from "node:test";
import {
  SDA_CONCLUSION_MAX_LENGTH,
  buildConclusionSaveFailureMessage,
  formatConclusionLength,
  hasConclusionChanged,
  normalizeConclusion,
  readSavedConclusion,
} from "./sdaConclusion.js";

test("normalizes like the backend: trims outer whitespace and stores empty text as null", () => {
  assert.equal(normalizeConclusion("  Rekomendasi: diterima.\n"), "Rekomendasi: diterima.");
  assert.equal(normalizeConclusion("Baris satu.\nBaris dua."), "Baris satu.\nBaris dua.");
  assert.equal(normalizeConclusion("   \n "), null);
  assert.equal(normalizeConclusion(null), null);
  assert.equal(normalizeConclusion(undefined), null);
});

test("reads sda_conclusion from the assessment detail response", () => {
  assert.deepEqual(readSavedConclusion({ data: { id: 7, sda_conclusion: "Layak." } }), { ok: true, value: "Layak." });
  assert.deepEqual(readSavedConclusion({ data: { id: 7, sda_conclusion: null } }), { ok: true, value: "" });
});

test("a response without the field is not treated as an empty conclusion", () => {
  assert.deepEqual(readSavedConclusion({ data: { id: 7 } }), { ok: false, value: "" });
  assert.deepEqual(readSavedConclusion({ data: null }), { ok: false, value: "" });
  assert.deepEqual(readSavedConclusion(undefined), { ok: false, value: "" });
});

test("only a real change triggers a save", () => {
  assert.equal(hasConclusionChanged("Layak.", "Layak."), false);
  assert.equal(hasConclusionChanged("  Layak.  ", "Layak."), false);
  assert.equal(hasConclusionChanged("", ""), false);
  assert.equal(hasConclusionChanged("", null), false);
  assert.equal(hasConclusionChanged("Layak dengan catatan.", "Layak."), true);
  assert.equal(hasConclusionChanged("", "Layak."), true);
});

test("length counter uses the backend limit", () => {
  assert.equal(SDA_CONCLUSION_MAX_LENGTH, 16000);
  assert.equal(formatConclusionLength("abc"), "3 / 16.000 karakter");
});

test("partial-save failure message names what is saved, what is not, and how to retry", () => {
  const draft = buildConclusionSaveFailureMessage({ assessmentId: 77, reason: "Server sibuk.", submitting: false });
  assert.match(draft, /Data asesmen dan absensi untuk asesmen #77 sudah tersimpan\./);
  assert.match(draft, /Catatan Kesimpulan SDA belum berhasil disimpan: Server sibuk\./);
  assert.match(draft, /tekan "Simpan Draft" sekali lagi/);
  assert.doesNotMatch(draft, /belum dikirim ke Kadiv/);

  const submit = buildConclusionSaveFailureMessage({ assessmentId: 77, reason: "", submitting: true });
  assert.match(submit, /belum berhasil disimpan: Gagal menyimpan Catatan Kesimpulan SDA\./);
  assert.match(submit, /Asesmen belum dikirim ke Kadiv\./);
  assert.match(submit, /tekan "Submit Penilaian ke Kadiv" sekali lagi/);
});
