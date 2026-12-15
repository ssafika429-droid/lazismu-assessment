// Bagian C (Penilaian Keaktifan & Kompetensi) dan D (Uraian Hasil Wawancara) dengan tampilan
// mockup Penilaian SDA. Komponen ini hanya menampilkan; nilai dan penyimpanan diatur pemanggil
// (panel snapshot asesmen atau pratinjau formulir terbit).
import { formatWeight } from "../services/questionBankReadiness";

const scaleValues = (min, max) => {
  const low = Number(min);
  const high = Number(max);
  if (!Number.isInteger(low) || !Number.isInteger(high) || high < low || high - low > 10) return null;
  return Array.from({ length: high - low + 1 }, (_, index) => low + index);
};

const average = (values) => {
  const numbers = values.map(Number).filter((value) => Number.isFinite(value));
  if (!numbers.length) return null;
  return Math.round((numbers.reduce((sum, value) => sum + value, 0) / numbers.length) * 100) / 100;
};

// points: [{ key, name, weight, questions: [{ id, prompt, required, min, max, value }] }]
// essays: [{ id, prompt, required, value }]
export default function PenilaianSections({ prefix = "pn", points, essays, disabled = false, onScore, onText, footer = null, invalidIds = null }) {
  const scoreQuestions = points.flatMap((point) => point.questions);
  const filled = scoreQuestions.filter((question) => question.value !== undefined && question.value !== null && question.value !== "").length;
  const totalWeight = points.reduce((sum, point) => sum + (Number(point.weight) || 0), 0);

  return (
    <>
      <section className="card form-sec" id={`${prefix}-sec-c`} aria-label="C. Penilaian Keaktifan & Kompetensi">
        <div className="spread">
          <h2><span className="sec-letter">C</span>Penilaian Keaktifan &amp; Kompetensi</h2>
          <span className="chip">{points.length} poin · total bobot {formatWeight(totalWeight.toFixed(2))}</span>
        </div>
        {points.length === 0 && <div className="empty" style={{ marginTop: 12 }}>Formulir ini tidak memiliki pertanyaan berskala.</div>}
        {points.map((point, pointIndex) => {
          const pointAverage = average(point.questions.map((question) => question.value).filter((value) => value !== "" && value != null));
          return (
            <div className="score-point" key={point.key} role="group" aria-label={`Poin ${point.name}`}>
              <div className="sp-head">
                <b>{pointIndex + 1}. {point.name}</b>
                <span className="row" style={{ gap: 6 }}>
                  {point.weight != null && <span className="chip orange">Bobot {formatWeight(point.weight)}</span>}
                  <span className="chip">Rata-rata {pointAverage ?? "—"}</span>
                </span>
              </div>
              {point.questions.map((question) => {
                const values = scaleValues(question.min, question.max);
                const fieldId = `${prefix}-score-${question.id}`;
                return (
                  <div
                    className={invalidIds?.has(String(question.id)) ? "score-q is-invalid" : "score-q"}
                    key={question.id}
                    data-question-id={question.id}
                  >
                    <div className="sq-text">
                      {question.prompt}
                      {question.required && <span style={{ color: "var(--bad)" }}> *</span>}
                    </div>
                    <div>
                      {values ? (
                        <div className="scale" role="group" aria-label={`Nilai: ${question.prompt}`} aria-invalid={invalidIds?.has(String(question.id)) || undefined}>
                          {values.map((value) => (
                            <button
                              key={value}
                              type="button"
                              disabled={disabled}
                              aria-pressed={question.value !== "" && question.value != null && Number(question.value) === value}
                              onClick={() => onScore?.(question.id, String(value))}
                            >
                              {value}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <input
                          id={fieldId}
                          type="number"
                          aria-label={`Nilai: ${question.prompt}`}
                          aria-invalid={invalidIds?.has(String(question.id)) || undefined}
                          min={question.min}
                          max={question.max}
                          step="0.01"
                          value={question.value ?? ""}
                          disabled={disabled}
                          onChange={(event) => onScore?.(question.id, event.target.value)}
                          style={{ width: 120 }}
                        />
                      )}
                      <div className="scale-legend">Skala {Number(question.min)}–{Number(question.max)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
        {scoreQuestions.length > 0 && (
          <div className="final-score">
            <div><span className="sub" style={{ margin: 0 }}>Pertanyaan terisi</span><b>{filled} / {scoreQuestions.length}</b></div>
            <div><span className="sub" style={{ margin: 0 }}>Nilai akhir</span><b style={{ fontSize: 14 }}>Dihitung server saat dikirim</b></div>
            <div><span className="sub" style={{ margin: 0 }}>Rekomendasi otomatis</span><b style={{ fontSize: 14 }}>Mengikuti aturan yang berlaku</b></div>
          </div>
        )}
      </section>

      <section className="card form-sec" id={`${prefix}-sec-d`} style={{ marginTop: 14 }} aria-label="D. Uraian Hasil Wawancara">
        <div className="spread">
          <h2><span className="sec-letter">D</span>Uraian Hasil Wawancara</h2>
          <span className="chip">{essays.length > 0 ? 1 : 0} kelompok</span>
        </div>
        {essays.length > 0 ? (
          <div className="essay-group">
            <b>1. Pertanyaan tambahan</b>
            {essays.map((essay) => (
              <div className={invalidIds?.has(String(essay.id)) ? "eq is-invalid" : "eq"} style={{ marginTop: 8 }} key={essay.id} data-question-id={essay.id}>
                <label htmlFor={`${prefix}-essay-${essay.id}`}>
                  {essay.prompt}
                  {essay.required && <span style={{ color: "var(--bad)" }}> *</span>}
                </label>
                <textarea
                  id={`${prefix}-essay-${essay.id}`}
                  aria-invalid={invalidIds?.has(String(essay.id)) || undefined}
                  rows="2"
                  maxLength={65535}
                  placeholder="Tulis ringkasan jawaban peserta…"
                  value={essay.value ?? ""}
                  disabled={disabled}
                  onChange={(event) => onText?.(essay.id, event.target.value)}
                />
              </div>
            ))}
          </div>
        ) : <div className="empty" style={{ marginTop: 12 }}>Formulir ini tidak memiliki pertanyaan uraian.</div>}
        {footer}
      </section>
    </>
  );
}
