import { useEffect, useState } from "react";
import { assessmentService, getApiErrorMessage } from "../services/api";
import AssessmentFilesPanel from "./AssessmentFilesPanel";
import Alert from "./Alert";

// Tampilan baca-saja untuk Kadiv/Manager (dan SDA): pertanyaan, jawaban, nilai, dan dokumen asesmen.
// Data dimuat dari detail asesmen di server, bukan dari ringkasan daftar.

const box = { border: "1px solid #e2e8f0", borderRadius: "8px", padding: "10px 12px", backgroundColor: "white" };

export function QuestionAnswerList({ questionnaire }) {
  const items = questionnaire?.items ?? [];

  if (items.length === 0) {
    return <p style={{ margin: 0, color: "#64748b" }}>Asesmen ini tidak memiliki pertanyaan formulir bank soal.</p>;
  }

  const groups = [];
  const byKey = new Map();
  [...items]
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
    .forEach((item) => {
      const key = item.indicator?.id ?? "umum";
      if (!byKey.has(key)) {
        const group = { key, name: item.indicator?.name || "Pertanyaan umum", weight: item.indicator?.weight, items: [] };
        byKey.set(key, group);
        groups.push(group);
      }
      byKey.get(key).items.push(item);
    });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }} data-testid="question-answer-list">
      {groups.map((group) => (
        <div key={group.key} style={box}>
          <strong style={{ color: "#0f172a" }}>
            {group.name}{group.weight != null ? ` · bobot ${Number(group.weight)}%` : ""}
          </strong>
          <ol style={{ margin: "8px 0 0 18px", padding: 0, display: "flex", flexDirection: "column", gap: "8px" }}>
            {group.items.map((item) => {
              const isScore = item.response_type === "SCORE";
              const answer = isScore ? item.answer?.score : item.answer?.text;
              const empty = answer === null || answer === undefined || answer === "";
              return (
                <li key={item.snapshot_id}>
                  <span style={{ color: "#334155" }}>{item.prompt}</span>
                  <div style={{ marginTop: "2px", color: empty ? "#94a3b8" : "#0f172a", fontWeight: empty ? "normal" : "bold", overflowWrap: "anywhere" }}>
                    {empty
                      ? "Belum dijawab"
                      : isScore
                        ? `Nilai: ${Number(answer)} (skala ${Number(item.question_scale_min)}–${Number(item.question_scale_max)})`
                        : String(answer)}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}

export default function AssessmentAnswersView({ assessmentId }) {
  const [state, setState] = useState({ status: "loading", detail: null, error: "" });

  useEffect(() => {
    if (!assessmentId) return undefined;
    let active = true;
    assessmentService
      .get(assessmentId)
      .then((response) => {
        if (active) setState({ status: "ready", detail: response.data?.data ?? null, error: "" });
      })
      .catch((error) => {
        if (active) setState({ status: "error", detail: null, error: getApiErrorMessage(error, "Gagal memuat detail jawaban asesmen.") });
      });
    return () => {
      active = false;
    };
  }, [assessmentId]);

  if (state.status === "loading") return <p style={{ margin: 0, color: "#64748b" }}>Memuat jawaban asesmen…</p>;
  if (state.status === "error") return <Alert variant="error">{state.error}</Alert>;

  const detail = state.detail || {};
  const promotion = detail.promotion_detail;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px", textAlign: "left" }} data-testid="assessment-answers-view">
      {promotion && (
        <div style={box}>
          <strong style={{ color: "#0f172a" }}>Data promosi</strong>
          <div style={{ marginTop: "4px", color: "#334155" }}>Jabatan saat ini: {promotion.current_position || "—"}</div>
          <div style={{ color: "#334155" }}>Jabatan tujuan: <b>{promotion.proposed_position || "—"}</b></div>
          {promotion.proposed_division?.name && <div style={{ color: "#334155" }}>Divisi tujuan: {promotion.proposed_division.name}</div>}
        </div>
      )}
      <div>
        <strong style={{ color: "#0f172a", display: "block", marginBottom: "6px" }}>Pertanyaan dan jawaban</strong>
        <QuestionAnswerList questionnaire={detail.questionnaire} />
      </div>
      {detail.sda_conclusion && (
        <div style={box}>
          <strong style={{ color: "#0f172a" }}>Kesimpulan SDA</strong>
          <p style={{ margin: "4px 0 0 0", color: "#334155", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{detail.sda_conclusion}</p>
        </div>
      )}
      <AssessmentFilesPanel assessmentId={assessmentId} className="assessment-section-card" title="Dokumen pendukung" />
    </div>
  );
}
