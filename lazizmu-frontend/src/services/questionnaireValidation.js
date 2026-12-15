// Validasi jawaban Question Bank yang dipakai bersama oleh panel pertanyaan dan tes.
// Aturan sama dengan backend (AssessmentWorkflowService::validateQuestionBankAnswers):
// pertanyaan wajib harus berisi jawaban; skor harus angka dalam skala; uraian tidak boleh kosong.

export function isAnswered(question, value) {
  if (question?.response_type === "SCORE") {
    const raw = value?.score;
    if (raw == null || String(raw).trim() === "") return false;
    const numeric = Number(raw);
    if (!Number.isFinite(numeric)) return false;
    const min = Number(question.scale?.min);
    const max = Number(question.scale?.max);
    if (Number.isFinite(min) && numeric < min) return false;
    if (Number.isFinite(max) && numeric > max) return false;
    return true;
  }

  const text = value?.text;
  return text != null && String(text).trim() !== "";
}

export function findUnansweredRequired(questions, answers) {
  return (questions ?? []).filter(
    (question) => question.required && !isAnswered(question, answers?.[String(question.snapshot_id)]),
  );
}

export function buildUnansweredMessage(unanswered, maxNames = 5) {
  if (!unanswered.length) return "";
  const names = unanswered.slice(0, maxNames).map((question) => {
    const prompt = String(question.prompt ?? "").trim() || `Pertanyaan #${question.snapshot_id}`;
    const point = question.indicator?.name;
    return point && question.response_type === "SCORE" ? `${prompt} (${point})` : prompt;
  });
  const rest = unanswered.length - names.length;
  return `Pertanyaan wajib belum dijawab: ${names.join("; ")}${rest > 0 ? ` (dan ${rest} lainnya)` : ""}.`;
}
