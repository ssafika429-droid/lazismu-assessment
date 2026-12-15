import { useState } from "react";
import ConfirmDialog from "../../../components/ConfirmDialog";
import { formatWeight } from "../../../services/questionBankReadiness";
import { Note, ReadinessCard } from "./shared";
import { totalWeightCents } from "./kelolaUtils";

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
};

// Langkah 4 — Periksa & Terbitkan: ringkasan draf, riwayat versi objek ini, kesiapan, terbit.
export default function TerbitStep({ object, indicators, draft, configurations, published, readiness, grouped, busy, onPublish, onActivate, onPreview, onGoto, onOpenPenilaian }) {
  const [activateTarget, setActivateTarget] = useState(null);
  const items = draft?.items ?? [];
  const scoreCount = items.filter((item) => item.question_version?.response_type === "SCORE").length;
  const totalCents = totalWeightCents(indicators);
  const history = [...configurations].sort((left, right) => Number(right.version_number) - Number(left.version_number));

  return (
    <div role="tabpanel" id="panel-terbit" aria-labelledby="tab-terbit">
      <div className="grid-2">
        <div>
          <div className="card" id="terbit-summary">
            <div className="spread">
              <div>
                <h2>{draft ? `Ringkasan draf Formulir ${object.name} (versi ${draft.version_number})` : `Belum ada draf Formulir ${object.name}`}</h2>
                <p className="sub">Inilah yang akan dipakai Penilaian SDA › {object.name} setelah diterbitkan.</p>
              </div>
              {draft && <button className="btn small" type="button" onClick={onPreview}>👁 Pratinjau</button>}
            </div>
            {draft && (
              <div className="summary-grid">
                <div><span className="sub" style={{ margin: 0 }}>Poin penilaian</span><b>{grouped.groups.length}</b></div>
                <div><span className="sub" style={{ margin: 0 }}>Total bobot</span><b style={{ color: totalCents === 10000 ? "var(--ok)" : "var(--bad)" }}>{formatWeight((totalCents / 100).toFixed(2))}</b></div>
                <div><span className="sub" style={{ margin: 0 }}>Pertanyaan berskala</span><b>{scoreCount}</b></div>
                <div><span className="sub" style={{ margin: 0 }}>Uraian</span><b>{grouped.extraTextItems.length}</b></div>
              </div>
            )}
            <Note kind={!published || draft ? "warn" : "ok"} style={{ marginTop: 12 }}>
              {!published
                ? <>Formulir {object.name} <b>belum pernah diterbitkan</b>. Penilaian SDA › {object.name} menampilkan “formulir belum tersedia” sampai diterbitkan.</>
                : draft
                  ? <>Ada draf versi {draft.version_number}. Penilaian SDA masih memakai versi {published.version_number} sampai draf ini diterbitkan.</>
                  : <>Versi {published.version_number} sedang dipakai. Buat draf di langkah 3 untuk mengubah formulir.</>}
            </Note>
            {!draft && <button className="btn" type="button" style={{ marginTop: 10 }} onClick={() => onGoto("susun")}>Buka Susun Formulir</button>}
          </div>

          <div className="card" id="terbit-history">
            <h2>Riwayat penerbitan {object.name}</h2>
            <p className="sub">Asesmen yang sudah dibuat tetap memakai snapshot soal saat asesmen itu dimulai.</p>
            {history.length ? (
              <div className="table-wrap">
                <table className="version-table">
                  <thead><tr><th>Versi</th><th>Diterbitkan</th><th>Isi</th><th>Status</th></tr></thead>
                  <tbody>
                    {history.map((configuration) => (
                      <tr key={configuration.id}>
                        <td><b>Versi {configuration.version_number}</b></td>
                        <td>{configuration.status === "DRAFT" ? "—" : formatDate(configuration.published_at)}</td>
                        <td>
                          {configuration.items_count == null
                            ? "—"
                            : `${configuration.indicators_count ?? "—"} poin · ${configuration.score_items_count ?? 0} berskala · ${configuration.text_items_count ?? 0} uraian`}
                        </td>
                        <td>
                          {configuration.status === "PUBLISHED" && <span className="chip ok">Aktif · Dipakai penilaian baru</span>}
                          {configuration.status === "DRAFT" && <span className="chip orange">Draf</span>}
                          {configuration.status === "SUPERSEDED" && (
                            <>
                              <span className="chip">Arsip · Tidak digunakan</span>
                              {" "}
                              <button className="btn small" type="button" disabled={busy} onClick={() => setActivateTarget(configuration)}>Gunakan versi ini</button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <div className="empty" style={{ marginTop: 10 }}>Belum ada versi formulir.</div>}
          </div>
        </div>

        <aside className="card sticky" id="terbit-side" aria-label="Penerbitan">
          {draft ? (
            <>
              <ReadinessCard readiness={readiness} indicators={indicators} />
              <div className="row" style={{ marginTop: 12 }}>
                <button
                  className="btn primary"
                  type="button"
                  style={{ flex: 1 }}
                  disabled={!readiness.ready || busy}
                  title={readiness.ready ? undefined : "Lengkapi checklist dulu"}
                  onClick={onPublish}
                >
                  {busy ? "Menerbitkan…" : `Terbitkan versi ${draft.version_number}`}
                </button>
              </div>
              <p className="sub">Pemeriksaan akhir tetap dilakukan server saat tombol Terbitkan ditekan.</p>
            </>
          ) : (
            <div id="terbit-no-draft">
              <h2>{published ? `Versi ${published.version_number} sedang digunakan` : "Belum ada formulir"}</h2>
              <p className="sub">
                {published
                  ? `Tidak ada draf yang menunggu diterbitkan, jadi tidak ada checklist kesiapan. Versi ${published.version_number} sudah terbit${published.published_at ? ` pada ${formatDate(published.published_at)}` : ""} dan dipakai Penilaian SDA › ${object.name}.`
                  : `Buat draf pertama di Susun Formulir. Checklist kesiapan muncul setelah draf dibuat.`}
              </p>
              {published && published.items_count != null && (
                <p className="sub">{`${published.indicators_count ?? "—"} poin · ${published.score_items_count ?? 0} berskala · ${published.text_items_count ?? 0} uraian`}</p>
              )}
              <button className="btn primary" type="button" style={{ width: "100%" }} onClick={() => onGoto("susun")}>
                {published ? "Buat draf baru di Susun Formulir" : "Mulai menyusun formulir"}
              </button>
            </div>
          )}
          <button className="btn ghost small" type="button" style={{ marginTop: 6 }} onClick={onOpenPenilaian}>Buka Penilaian SDA › {object.name} →</button>
        </aside>
      </div>
      <ConfirmDialog
        open={activateTarget != null}
        title={`Gunakan Versi ${activateTarget?.version_number} untuk asesmen baru?`}
        tone="primary"
        confirmLabel="Ya, gunakan versi ini"
        busy={busy}
        onConfirm={async () => { const target = activateTarget; setActivateTarget(null); await onActivate(target); }}
        onCancel={() => setActivateTarget(null)}
      >
        <p>Versi {published?.version_number ?? "yang sedang digunakan"} akan menjadi Arsip. Hanya satu formulir yang digunakan untuk {object.name}.</p>
        <p>Perubahan ini berlaku untuk asesmen yang dibuat setelahnya. Asesmen yang sudah dibuat tidak berubah karena memakai snapshot soalnya sendiri.</p>
      </ConfirmDialog>
    </div>
  );
}
