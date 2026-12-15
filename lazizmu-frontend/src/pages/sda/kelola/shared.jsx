// Komponen bersama halaman Kelola Asesmen per objek. Tampilan mengikuti mockup yang
// disetujui (docs/mockup-kelola-asesmen/index.html); data selalu dari API.
import { useState } from "react";
import { formatWeight } from "../../../services/questionBankReadiness";
import Alert from "../../../components/Alert";
import { COLORS, percent, totalWeightCents } from "./kelolaUtils";


const paths = {
  up: <path d="m18 15-6-6-6 6" />,
  down: <path d="m6 9 6 6 6-6" />,
  del: <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  info: <><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></>,
  warn: <><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></>,
  form: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M9 13h6M9 17h4" /></>,
};

export function Icon({ name }) {
  const bold = ["up", "down", "x"].includes(name);
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={bold ? 2.4 : 2} aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

// Catatan di halaman Kelola Asesmen memakai komponen Alert standar (warn/decision -> warning, ok -> success).
const NOTE_VARIANTS = { warn: "warning", decision: "warning", ok: "success", info: "info", lock: "info" };
export function Note({ kind = "info", children, style }) {
  return <Alert variant={NOTE_VARIANTS[kind] ?? "info"} style={style}>{children}</Alert>;
}


export function WeightStack({ indicators }) {
  return (
    <div className="stack" aria-hidden="true">
      {indicators.map((indicator, index) => (
        <i
          key={indicator.id}
          style={{ width: `${Math.max(0, Number(indicator.weight) || 0)}%`, background: COLORS[index % COLORS.length] }}
          title={`${indicator.name} ${percent(indicator.weight)}`}
        />
      ))}
    </div>
  );
}

// Kartu kesiapan (cincin persentase + checklist) seperti di mockup langkah 3 dan 4.
// Checklist berasal dari evaluatePublicationReadiness (cerminan aturan backend).
export function ReadinessCard({ readiness, indicators }) {
  const okCount = readiness.checks.filter((check) => check.passed).length;
  const pct = readiness.checks.length ? Math.round((okCount / readiness.checks.length) * 100) : 0;
  return (
    <>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <div
          className="ready-ring"
          style={{ background: `conic-gradient(${readiness.ready ? "var(--ok)" : "var(--orange-deep)"} ${pct * 3.6}deg, var(--line) 0)` }}
        >
          <span style={{ background: "#fff", width: 50, height: 50, borderRadius: "50%", display: "grid", placeItems: "center" }}>{pct}%</span>
        </div>
        <div>
          <h2>Kesiapan formulir</h2>
          <p className="sub" style={{ marginTop: 2 }}>{readiness.ready ? "Siap diterbitkan." : "Lengkapi poin yang bertanda merah."}</p>
        </div>
      </div>
      <ul className="checklist" aria-label="Checklist kesiapan terbit">
        {readiness.checks.map((check) => (
          <li key={check.key} data-check={check.key} className={check.passed ? "is-passed" : "is-failed"}>
            <span className={`dot ${check.passed ? "ok" : "bad"}`}>{check.passed ? "✓" : "!"}</span>
            <span>
              {check.label}
              {!check.passed && <><br /><span style={{ color: "var(--bad)", fontSize: 11 }}>{check.detail}</span></>}
            </span>
          </li>
        ))}
      </ul>
      <WeightStack indicators={indicators} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", marginTop: 6, fontSize: 10, color: "var(--muted)" }}>
        {indicators.map((indicator, index) => (
          <span key={indicator.id}>
            <i style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: COLORS[index % COLORS.length], marginRight: 4 }} />
            {indicator.name} {percent(indicator.weight)}
          </span>
        ))}
      </div>
    </>
  );
}

const TOC = [
  ["a", "Data Karyawan"],
  ["b", "Absensi & Kedisiplinan"],
  ["c", "Penilaian Kompetensi"],
  ["d", "Uraian Wawancara"],
  ["e", "Dokumen Pendukung"],
  ["f", "Rekomendasi & Kesimpulan"],
];

export function FormToc({ prefix }) {
  return (
    <>
      <h2>Isi formulir</h2>
      <p className="sub">Lompat ke bagian.</p>
      <nav className="toc" style={{ marginTop: 10 }} aria-label="Bagian formulir">
        {TOC.map(([key, label]) => (
          <a key={key} href={`#${prefix}-sec-${key}`}><b>{key.toUpperCase()}</b>{label}</a>
        ))}
      </nav>
    </>
  );
}

const scaleNumbers = (min, max) => {
  const low = Math.round(Number(min));
  const high = Math.round(Number(max));
  if (!Number.isFinite(low) || !Number.isFinite(high) || high < low || high - low > 20) return [];
  return Array.from({ length: high - low + 1 }, (_, index) => low + index);
};

// Pratinjau formulir final (bagian A–F) dari susunan draf. Isian di pratinjau tidak disimpan.
export function FinalFormPreview({ object, indicators, groups, extraTextItems, prefix = "pv" }) {
  const [scores, setScores] = useState({});
  const totalCents = totalWeightCents(indicators);
  return (
    <div>
      <section className="card form-sec" id={`${prefix}-sec-a`}>
        <div className="spread"><h2><span className="sec-letter">A</span>Data {object.subject}</h2></div>
        <div className="fields">
          {["Nama", "ID Karyawan", "Divisi", "Status"].map((label) => (
            <div key={label}><span className="f">{label}</span><div className="ro">{label === "Status" ? object.subject : "diambil dari Data Karyawan"}</div></div>
          ))}
          <div style={{ gridColumn: "span 2" }}><span className="f">Periode penilaian *</span><div className="ro">diisi saat penilaian</div></div>
          <div style={{ gridColumn: "span 2" }}><span className="f">Penilai (SDA)</span><div className="ro">akun SDA yang menilai</div></div>
        </div>
      </section>
      <section className="card form-sec" id={`${prefix}-sec-b`}>
        <div className="spread"><h2><span className="sec-letter">B</span>Data Absensi &amp; Kedisiplinan</h2><span className="chip">Persentase dihitung otomatis</span></div>
        <div className="att-grid">
          {["Hari kerja", "Hadir", "Izin", "Sakit", "Cuti", "Alpa"].map((label) => (
            <div key={label}><span className="f">{label}</span><div className="ro">—</div></div>
          ))}
        </div>
      </section>
      <section className="card form-sec" id={`${prefix}-sec-c`}>
        <div className="spread">
          <h2><span className="sec-letter">C</span>Penilaian Keaktifan &amp; Kompetensi</h2>
          <span className="chip">{groups.length} poin · total bobot {formatWeight((totalCents / 100).toFixed(2))}</span>
        </div>
        {groups.map((group, groupIndex) => (
          <div className="score-point" key={group.indicator.id}>
            <div className="sp-head">
              <b>{groupIndex + 1}. {group.indicator.name}</b>
              <span className="chip orange">Bobot {percent(group.indicator.weight)}</span>
            </div>
            {group.items.length === 0 && <div className="score-q"><span className="sub">Belum ada pertanyaan.</span></div>}
            {group.items.map((item) => {
              const version = item.question_version ?? {};
              return (
                <div className="score-q" key={item.id}>
                  <div className="sq-text">{version.prompt}{item.is_required && <span style={{ color: "var(--bad)" }}> *</span>}</div>
                  {version.response_type === "SCORE" ? (
                    <div>
                      <div className="scale" role="group" aria-label={`Nilai: ${version.prompt}`}>
                        {scaleNumbers(version.scale_min, version.scale_max).map((value) => (
                          <button
                            key={value}
                            type="button"
                            aria-pressed={scores[item.id] === value}
                            onClick={() => setScores((current) => ({ ...current, [item.id]: value }))}
                          >
                            {value}
                          </button>
                        ))}
                      </div>
                      <div className="scale-legend">Skala {Number(version.scale_min)}–{Number(version.scale_max)}</div>
                    </div>
                  ) : <span className="chip essay">Uraian</span>}
                </div>
              );
            })}
          </div>
        ))}
        <p className="sub" style={{ marginTop: 6 }}>Isian di pratinjau tidak disimpan. Rumus skor tetap memakai aturan yang berlaku.</p>
      </section>
      <section className="card form-sec" id={`${prefix}-sec-d`} style={{ marginTop: 14 }}>
        <div className="spread"><h2><span className="sec-letter">D</span>Uraian Hasil Wawancara</h2><span className="chip">{extraTextItems.length > 0 ? 1 : 0} kelompok</span></div>
        {extraTextItems.length > 0 ? (
          <div className="essay-group">
            <b>1. Pertanyaan tambahan</b>
            {extraTextItems.map((item) => (
              <div className="eq" style={{ marginTop: 8 }} key={item.id}>
                <label htmlFor={`${prefix}-eq-${item.id}`}>{item.question_version?.prompt}{item.is_required && <span style={{ color: "var(--bad)" }}> *</span>}</label>
                <textarea id={`${prefix}-eq-${item.id}`} rows="2" placeholder="Tulis ringkasan jawaban peserta…" />
              </div>
            ))}
          </div>
        ) : <div className="empty" style={{ marginTop: 10 }}>Belum ada pertanyaan uraian.</div>}
      </section>
      <section className="card form-sec" id={`${prefix}-sec-e`}>
        <div className="spread"><div><h2><span className="sec-letter">E</span>Dokumen Pendukung</h2><p className="sub">PDF, JPG, JPEG, PNG, DOCX, atau XLSX · maksimal 5 MB per file · maksimal 10 file.</p></div></div>
      </section>
      <section className="card form-sec" id={`${prefix}-sec-f`}>
        <div className="spread"><h2><span className="sec-letter">F</span>Rekomendasi &amp; Kesimpulan SDA</h2><span className="sub" style={{ margin: 0 }}>maks. 16.000 karakter</span></div>
        <textarea rows="3" style={{ marginTop: 8 }} aria-label="Rekomendasi dan kesimpulan SDA" placeholder="Tuliskan pertimbangan SDA…" />
      </section>
    </div>
  );
}
