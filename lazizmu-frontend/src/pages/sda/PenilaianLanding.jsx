import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";
import "../../styles/question-bank.css";
import "../../styles/kelola-asesmen.css";
import { assessmentService, getApiErrorMessage, unwrapApiList } from "../../services/api";
import { getAssessmentTypeCode } from "../../services/assessmentContract";
import { ASSESSMENT_OBJECTS, findAssessmentObjectByCode } from "../../services/assessmentObjects";
import Alert from "../../components/Alert";

const EDITABLE_STATUSES = ["DRAFT", "PERLU_REVISI"];

export const LANDING_HINT =
  "Silakan pilih tindakan untuk memulai atau melanjutkan assessment. Formulir akan ditampilkan setelah Anda memilih tindakan.";

function employeeName(record) {
  return record?.employee?.name || record?.employee?.nama || record?.nama || "—";
}

// Halaman awal /penilaian. Tidak memuat formulir, pertanyaan, jawaban, maupun draft apa pun
// ke dalam state formulir: komponen formulir baru dirender setelah pengguna memilih tindakan.
export default function PenilaianLanding({ onChoose }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const stateAmil = location.state?.amil || {};
  const requestedType = location.state?.assessmentType;
  const typeLocked = Boolean(requestedType);
  const [typeCode, setTypeCode] = useState(
    requestedType
      ? getAssessmentTypeCode(requestedType)
      : (stateAmil.assessment_type?.code ? getAssessmentTypeCode(stateAmil.assessment_type.code) : "REKRUTMEN"),
  );
  const returnTo = location.state?.from || findAssessmentObjectByCode(typeCode)?.penilaianPath || "/rekrutmen";

  // Asesmen tertentu dibuka lewat tombol Edit / Perbaiki dari halaman lain.
  const targetRecord = stateAmil.assessment_code && stateAmil.id ? stateAmil : null;
  const targetType = targetRecord?.assessment_type?.code
    ? getAssessmentTypeCode(targetRecord.assessment_type.code)
    : typeCode;
  const activeTypeCode = targetRecord ? targetType : typeCode;
  const objectName = findAssessmentObjectByCode(activeTypeCode)?.name ?? activeTypeCode;

  const [draftState, setDraftState] = useState({ key: "", items: [], error: "" });
  const listKey = targetRecord ? "" : activeTypeCode;
  useEffect(() => {
    if (!listKey) return undefined;
    let active = true;
    Promise.all(
      EDITABLE_STATUSES.map((status) => assessmentService.list({
        assessment_type: listKey, status, per_page: 100,
      })),
    )
      .then((responses) => {
        if (!active) return;
        const items = responses
          .flatMap((response) => unwrapApiList(response?.data))
          .filter((item) => EDITABLE_STATUSES.includes(item.status) && item.id && item.assessment_code);
        setDraftState({ key: listKey, items, error: "" });
      })
      .catch((error) => {
        if (active) setDraftState({ key: listKey, items: [], error: getApiErrorMessage(error, "Daftar draft belum dapat dimuat.") });
      });
    return () => { active = false; };
  }, [listKey]);
  const draftsLoading = Boolean(listKey) && draftState.key !== listKey;
  const drafts = draftState.key === listKey ? draftState.items : [];

  const choose = (kind, record) => onChoose({
    kind,
    record: record ?? null,
    typeCode: activeTypeCode,
    typeLocked: typeLocked || Boolean(record),
  });
  const showDetail = (record) => navigate("/detail-asesmen", { state: { amil: record, from: returnTo } });

  return (
    <div className="qb-shell">
      <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <main className="qb-main">
        <NavbarHeader
          breadcrumbText={<>Lazismu &gt; SDA / Penilai &gt; Penilaian SDA &gt; <strong>{objectName}</strong></>}
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
        />
        <div className="ka">
          <div className="obj-head">
            <div>
              <span className="obj-badge">Objek: {objectName}</span>
              <h1 style={{ marginTop: 8 }}>Penilaian SDA {objectName}</h1>
              <p role="note" aria-label="Petunjuk halaman awal">{LANDING_HINT}</p>
            </div>
            <div className="row">
              <button type="button" className="btn small" onClick={() => navigate(-1)}>← Kembali</button>
            </div>
          </div>

          {!typeLocked && !targetRecord && (
            <div className="card" style={{ marginBottom: 14 }}>
              <label className="f" htmlFor="landing-jenis">Jenis asesmen</label>
              <select id="landing-jenis" value={typeCode} onChange={(e) => setTypeCode(e.target.value)}>
                {ASSESSMENT_OBJECTS.map((object) => <option key={object.code} value={object.code}>{object.name}</option>)}
              </select>
            </div>
          )}

          {targetRecord ? (
            <section className="card" aria-label="Asesmen yang dipilih" style={{ marginBottom: 14 }}>
              <h2>Asesmen {targetRecord.assessment_code}</h2>
              <p className="sub">
                {employeeName(targetRecord)} · {objectName} · Status: <b>{targetRecord.status}</b>
              </p>
              <div className="row" style={{ marginTop: 10 }}>
                {targetRecord.status === "DRAFT" && (
                  <button type="button" className="btn primary" onClick={() => choose("edit", targetRecord)}>Edit Assessment</button>
                )}
                {targetRecord.status === "PERLU_REVISI" && (
                  <button type="button" className="btn primary" onClick={() => choose("fix", targetRecord)}>Perbaiki Assessment</button>
                )}
                <button type="button" className="btn" onClick={() => showDetail(targetRecord)}>Lihat Detail</button>
              </div>
              {!EDITABLE_STATUSES.includes(targetRecord.status) && (
                <p className="sub" role="status" style={{ marginTop: 8 }}>
                  Asesmen berstatus {targetRecord.status} dan tidak dapat diedit lagi. Gunakan Lihat Detail.
                </p>
              )}
            </section>
          ) : (
            <>
              <section className="card" aria-label="Buat assessment baru" style={{ marginBottom: 14 }}>
                <h2>Assessment baru</h2>
                <p className="sub">Mulai penilaian {objectName} untuk peserta baru dengan formulir yang sedang terbit.</p>
                <div className="row" style={{ marginTop: 10 }}>
                  <button type="button" className="btn primary" onClick={() => choose("new", stateAmil)}>Buat Assessment</button>
                </div>
              </section>

              {draftsLoading && <p className="sub" role="status">Memeriksa draft {objectName}…</p>}
              {draftState.key === listKey && draftState.error && (
                <Alert variant="warning">{draftState.error}</Alert>
              )}
              {drafts.length > 0 && (
                <section className="card" aria-label="Draft yang belum selesai">
                  <h2>Draft yang belum selesai</h2>
                  <div className="tbl-wrap">
                    <table className="tbl">
                      <thead>
                        <tr><th>Kode</th><th>Peserta</th><th>Status</th><th>Tindakan</th></tr>
                      </thead>
                      <tbody>
                        {drafts.map((item) => (
                          <tr key={item.id}>
                            <td>{item.assessment_code}</td>
                            <td>{employeeName(item)}</td>
                            <td>{item.status}</td>
                            <td>
                              {item.status === "PERLU_REVISI" ? (
                                <button type="button" className="btn small primary" aria-label={`Perbaiki Assessment ${item.assessment_code}`} onClick={() => choose("fix", item)}>Perbaiki Assessment</button>
                              ) : (
                                <button type="button" className="btn small primary" aria-label={`Lanjutkan Draft ${item.assessment_code}`} onClick={() => choose("continue", item)}>Lanjutkan Draft</button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
