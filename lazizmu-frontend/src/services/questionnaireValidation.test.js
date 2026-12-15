import assert from "node:assert/strict";
import test from "node:test";
import {
  buildUnansweredMessage,
  findUnansweredRequired,
  isAnswered,
} from "./questionnaireValidation.js";
import { validateAssessmentForm } from "./assessmentContract.js";
import { isAttendanceRequired, shouldSkipAttendance } from "./attendance.js";

const score = (id, extra = {}) => ({ snapshot_id: id, response_type: "SCORE", required: true, prompt: `Skor ${id}`, scale: { min: 1, max: 10 }, ...extra });
const essay = (id, extra = {}) => ({ snapshot_id: id, response_type: "TEXT", required: true, prompt: `Uraian ${id}`, ...extra });

test("skor 1-10 (angka maupun string) dikenali sebagai terjawab", () => {
  for (const value of [1, 5, 10, "7", "10"]) {
    assert.equal(isAnswered(score(1), { score: value }), true, String(value));
  }
});

test("skor kosong, di luar skala, atau bukan angka dianggap belum terjawab", () => {
  for (const value of ["", null, undefined, 0, 11, "abc"]) {
    assert.equal(isAnswered(score(1), { score: value }), false, String(value));
  }
});

test("uraian terisi dikenali, uraian kosong/spasi tidak", () => {
  assert.equal(isAnswered(essay(2), { text: "Jawaban" }), true);
  assert.equal(isAnswered(essay(2), { text: "   " }), false);
  assert.equal(isAnswered(essay(2), { text: "" }), false);
  assert.equal(isAnswered(essay(2), undefined), false);
});

test("jawaban tersimpan yang dimuat ulang (bentuk server) dikenali", () => {
  const questions = [score(1), essay(2)];
  const reloaded = { 1: { score: 8 }, 2: { text: "Tersimpan" } };
  assert.deepEqual(findUnansweredRequired(questions, reloaded), []);
});

test("hanya pertanyaan wajib yang benar-benar kosong yang memblokir", () => {
  const questions = [score(1), essay(2), essay(3, { required: false }), essay(4, { prompt: "Catatan wawancara calon" })];
  const unanswered = findUnansweredRequired(questions, { 1: { score: "9" }, 2: { text: "ada" }, 4: { text: "" } });
  assert.deepEqual(unanswered.map((q) => q.snapshot_id), [4]);
});

test("pesan menyebut nama pertanyaan, bukan pesan umum", () => {
  const message = buildUnansweredMessage([essay(4, { prompt: "Catatan wawancara calon" })]);
  assert.match(message, /Catatan wawancara calon/);
  assert.doesNotMatch(message, /Lengkapi semua pertanyaan wajib/);
});

test("pesan meringkas bila terlalu banyak pertanyaan kosong", () => {
  const many = Array.from({ length: 8 }, (_, i) => essay(i + 1));
  assert.match(buildUnansweredMessage(many), /dan 3 lainnya/);
});

test("absensi hanya opsional untuk Rekrutmen", () => {
  assert.equal(isAttendanceRequired("REKRUTMEN"), false);
  for (const code of ["STUDI_KONTRAK", "PROMOSI_KADIV", "PROMOSI_MANAGER"]) {
    assert.equal(isAttendanceRequired(code), true, code);
    assert.equal(shouldSkipAttendance(code, ["", "", "", "", "", ""]), false, code);
  }
  assert.equal(shouldSkipAttendance("REKRUTMEN", ["", "", "", "", "", ""]), true);
  assert.equal(shouldSkipAttendance("REKRUTMEN", ["20", "", "", "", "", ""]), false);
});

const emptyAttendance = { workDays: "", present: "", permission: "", sick: "", leave: "", absent: "" };
const base = { employeeId: 5, period: "2026 S2", scores: [], requireScores: false };

test("validateAssessmentForm: Rekrutmen tanpa absensi lolos, jenis lain ditolak", () => {
  const run = (attendanceRequired) => validateAssessmentForm({ ...base, attendance: emptyAttendance, attendanceRequired });
  assert.ok(!run(false), `Rekrutmen harus lolos: ${run(false)}`);
  assert.match(String(run(true)), /absensi|hari kerja/i);
});

test("validateAssessmentForm: absensi sebagian di Rekrutmen tetap divalidasi", () => {
  const result = validateAssessmentForm({ ...base, attendance: { ...emptyAttendance, workDays: "20" }, attendanceRequired: false });
  assert.match(String(result), /absensi/i);
});
