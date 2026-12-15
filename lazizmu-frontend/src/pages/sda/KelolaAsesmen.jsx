import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import NavbarHeader from "../../layouts/NavbarHeader";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import {
  assessmentTypeService,
  getApiErrorMessage,
  getQuestionBankErrorMessage,
  indicatorService,
  questionBankService,
  unwrapApiList,
} from "../../services/api";
import { ASSESSMENT_OBJECTS, findAssessmentObjectBySlug } from "../../services/assessmentObjects";
import { evaluatePublicationReadiness, groupConfigurationItems } from "../../services/questionBankReadiness";
import IndikatorStep from "./kelola/IndikatorStep";
import BankStep from "./kelola/BankStep";
import SusunStep from "./kelola/SusunStep";
import TerbitStep from "./kelola/TerbitStep";
import { FinalFormPreview, FormToc, Icon, Note } from "./kelola/shared";
import { totalWeightCents } from "./kelola/kelolaUtils";
import "../../styles/global.css";
import "../../styles/question-bank.css";
import "../../styles/kelola-asesmen.css";
import Alert from "../../components/Alert";

const STEPS = [
  { key: "indikator", label: "Indikator Penilaian", short: "Indikator" },
  { key: "bank", label: "Bank Soal", short: "Bank Soal" },
  { key: "susun", label: "Susun Formulir", short: "Susun" },
  { key: "terbit", label: "Periksa & Terbitkan", short: "Terbitkan" },
];

const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })
    : "";
};

// Kelola Asesmen per objek (mengikuti mockup yang disetujui): satu template empat langkah
// untuk Rekrutmen, Karyawan Kontrak, Promosi Kadiv, dan Promosi Manager. Semua data
// (indikator, draf, versi terbit) dibaca dan disimpan lewat API untuk jenis asesmen objek ini.
export default function KelolaAsesmen() {
  const { objek } = useParams();
  const object = findAssessmentObjectBySlug(objek);
  if (!object) return <Navigate to={`/kelola-asesmen/${ASSESSMENT_OBJECTS[0].slug}`} replace />;
  return <KelolaAsesmenObject key={object.code} object={object} />;
}

function KelolaAsesmenObject({ object }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [type, setType] = useState(null);
  const [typeStatus, setTypeStatus] = useState("loading");
  const [indicators, setIndicators] = useState([]);
  const [configurations, setConfigurations] = useState([]);
  const [draft, setDraft] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const requestedStep = searchParams.get("langkah");
  const preview = searchParams.get("pratinjau") === "1";
  const step = STEPS.some((item) => item.key === requestedStep) ? requestedStep : "indikator";

  const loadIndicators = useCallback(async () => {
    const response = await indicatorService.list({ assessment_type: object.code });
    const list = unwrapApiList(response.data)
      .filter((indicator) => !indicator.assessment_type?.code || indicator.assessment_type.code === object.code)
      .filter((indicator) => indicator.is_active !== false)
      .sort((left, right) => Number(left.display_order ?? 0) - Number(right.display_order ?? 0) || Number(left.id) - Number(right.id));
    setIndicators(list);
  }, [object.code]);

  const loadConfigurations = useCallback(async (typeId) => {
    const response = await questionBankService.listConfigurations({ assessment_type_id: typeId, per_page: 100 });
    const list = unwrapApiList(response.data)
      .filter((configuration) => Number(configuration.assessment_type_id ?? typeId) === Number(typeId));
    setConfigurations(list);
    const latestDraft = list
      .filter((configuration) => configuration.status === "DRAFT")
      .sort((left, right) => Number(right.version_number) - Number(left.version_number))[0];
    if (latestDraft) {
      const detail = await questionBankService.getConfiguration(latestDraft.id);
      setDraft(detail.data?.data ?? null);
    } else {
      setDraft(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(() => assessmentTypeService.list())
      .then(async (response) => {
        if (!active) return;
        const found = unwrapApiList(response.data).find((item) => item.code === object.code) ?? null;
        setType(found);
        setTypeStatus(found ? "ready" : "missing");
        if (!found) return;
        await Promise.all([loadIndicators(), loadConfigurations(found.id)]);
        if (active) setLoaded(true);
      })
      .catch((error) => {
        if (!active) return;
        setTypeStatus((current) => (current === "loading" ? "error" : current));
        setErrorMessage(getApiErrorMessage(error, "Data Kelola Asesmen belum dapat dimuat."));
      });
    return () => { active = false; };
  }, [loadConfigurations, loadIndicators, object.code]);

  const reloadDraft = useCallback(async () => {
    if (type) await loadConfigurations(type.id);
  }, [loadConfigurations, type]);
  const reloadIndicators = useCallback(async () => {
    try { await loadIndicators(); } catch { /* pesan galat sudah ditampilkan pemanggil */ }
  }, [loadIndicators]);

  const published = configurations.find((configuration) => configuration.status === "PUBLISHED") ?? null;
  const items = useMemo(() => draft?.items ?? [], [draft]);
  const grouped = useMemo(() => groupConfigurationItems(items, indicators), [items, indicators]);
  const readiness = useMemo(() => evaluatePublicationReadiness({ items, indicators }), [items, indicators]);

  const goto = (key) => {
    setErrorMessage("");
    setSearchParams(key === "indikator" ? {} : { langkah: key });
    window.scrollTo?.({ top: 0 });
  };
  const openPreview = () => setSearchParams({ langkah: step, pratinjau: "1" });
  const closePreview = () => setSearchParams(step === "indikator" ? {} : { langkah: step });
  const showMessage = useCallback((text) => { setMessage(text); setErrorMessage(""); }, []);
  const showError = useCallback((text) => { setErrorMessage(text); if (text) setMessage(""); }, []);

  const createDraft = async () => {
    setBusy(true);
    setErrorMessage("");
    try {
      await questionBankService.createConfiguration({
        assessment_type_id: type.id,
        ...(published ? { copy_from_configuration_id: Number(published.id) } : {}),
      });
      await reloadDraft();
      showMessage(published ? `Draf baru dibuat dari versi ${published.version_number}.` : `Draf pertama Formulir ${object.name} dibuat.`);
    } catch (error) {
      setErrorMessage(getQuestionBankErrorMessage(error, "Draf belum dapat dibuat."));
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    if (!draft || !readiness.ready) return;
    setBusy(true);
    setErrorMessage("");
    try {
      await questionBankService.publishConfiguration(draft.id);
      showMessage(`Versi ${draft.version_number} diterbitkan untuk ${object.name}. Penilaian baru memakai versi ini; asesmen yang sudah berjalan tetap memakai snapshot soalnya sendiri.`);
      await reloadDraft();
    } catch (error) {
      setErrorMessage(getQuestionBankErrorMessage(error, "Formulir belum dapat diterbitkan."));
    } finally {
      setBusy(false);
    }
  };

  const activate = async (configuration) => {
    setBusy(true);
    setErrorMessage("");
    try {
      await questionBankService.activateConfiguration(configuration.id);
      showMessage(`Versi ${configuration.version_number} kini menjadi formulir yang digunakan untuk ${object.name}. Hanya berlaku untuk asesmen baru; asesmen yang sudah dibuat tetap memakai snapshot soalnya sendiri.`);
      await reloadDraft();
    } catch (error) {
      setErrorMessage(getQuestionBankErrorMessage(error, "Formulir belum dapat diaktifkan."));
    } finally {
      setBusy(false);
    }
  };

  const stepDone = {
    indikator: indicators.length > 0 && totalWeightCents(indicators) === 10000,
    // Tanpa draf, formulir yang terbit menjadi acuan; centang hanya menilai draf bila ada.
    bank: draft ? items.length > 0 : Boolean(published),
    susun: draft ? readiness.ready : Boolean(published),
    terbit: Boolean(published) && !draft,
  };

  return (
    <div className="qb-shell">
      <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <main className="qb-main">
        <NavbarHeader
          breadcrumbText={<>Lazismu &gt; SDA / Penilai &gt; Kelola Asesmen &gt; <strong>{object.name}</strong></>}
          onToggleSidebar={() => setSidebarOpen((open) => !open)}
        />
        <div className="ka">
          <div className="obj-head">
            <div>
              <span className="obj-badge">Objek: {object.name}</span>
              <h1 style={{ marginTop: 8 }}>Kelola Asesmen {object.name}</h1>
              <p>
                Atur indikator, pertanyaan, dan susunan <b>Formulir Asesmen {object.name}</b>, lalu terbitkan agar dipakai di
                {" "}<b>Penilaian SDA › {object.name}</b>. Semua isi halaman ini hanya milik objek {object.name}.
              </p>
            </div>
            {typeStatus === "ready" && loaded && (
              <div className="status-box" aria-label="Status formulir">
                {published
                  ? <span className="chip ok">Terbit versi {published.version_number}{published.published_at ? ` · ${formatDate(published.published_at)}` : ""}</span>
                  : <span className="chip bad">Belum pernah diterbitkan</span>}
                {draft
                  ? <span className="chip orange">Draf versi {draft.version_number}: belum diterbitkan</span>
                  : published ? <span className="chip">Tidak ada draf; formulir sama dengan versi terbit</span> : <span className="chip orange">Belum ada draf</span>}
              </div>
            )}
          </div>

          <div className="tabs" role="tablist" aria-label="Tahapan Kelola Asesmen">
            {STEPS.map((item, index) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                id={`tab-${item.key}`}
                aria-controls={`panel-${item.key}`}
                aria-selected={!preview && step === item.key}
                disabled={typeStatus !== "ready"}
                onClick={() => goto(item.key)}
              >
                <b>{index + 1}</b>
                <span className="tab-label-long">{item.label}</span>
                <span className="tab-label-short">{item.short}</span>
                {loaded && (
                  <span className="tab-state" style={{ color: stepDone[item.key] ? "var(--ok)" : "var(--orange-deep)" }} aria-label={stepDone[item.key] ? "lengkap" : "perlu dilengkapi"}>
                    {stepDone[item.key] ? "✓" : "•"}
                  </span>
                )}
              </button>
            ))}
          </div>

          {message && <Alert variant="success" focusOnShow onClose={() => setMessage("")}>{message}</Alert>}
          {errorMessage && <Alert variant="error" focusOnShow>{errorMessage}</Alert>}

          {typeStatus === "loading" && <p className="sub" role="status">Memuat Kelola Asesmen {object.name}…</p>}
          {typeStatus === "missing" && (
            <div className="card empty-state" aria-label="Jenis asesmen belum terdaftar">
              <div className="big-icon"><Icon name="form" /></div>
              <h2>{object.name} belum terdaftar di database</h2>
              <p>
                Kode jenis asesmen {object.code} sudah dikenali aplikasi, tetapi barisnya belum ada di tabel jenis asesmen.
                Indikator dan formulir {object.name} belum dapat dibuat sampai administrator menjalankan migrasi data jenis
                asesmen ini. Objek lain tidak terpengaruh.
              </p>
            </div>
          )}
          {typeStatus === "ready" && !loaded && <p className="sub" role="status">Memuat data {object.name}…</p>}

          {typeStatus === "ready" && loaded && preview && (
            <div id="panel-preview">
              <div className="preview-banner">
                <span>👁 <b>Pratinjau formulir final</b> — susunan draf {object.name} saat ini. Isian di pratinjau tidak disimpan.</span>
                <button className="btn small" type="button" onClick={closePreview}>✕ Tutup pratinjau</button>
              </div>
              <div className="grid-2">
                <FinalFormPreview object={object} indicators={indicators} groups={grouped.groups} extraTextItems={grouped.extraTextItems} />
                <aside className="card sticky">
                  <FormToc prefix="pv" />
                  <Note kind={readiness.ready ? "ok" : "warn"} style={{ marginTop: 12 }}>
                    {readiness.ready ? `Susunan ini siap diterbitkan sebagai Formulir ${object.name}.` : "Susunan ini belum lengkap — lihat checklist di langkah 4."}
                  </Note>
                  <button className="btn primary" type="button" style={{ marginTop: 10, width: "100%" }} onClick={() => goto("terbit")}>Ke Periksa &amp; Terbitkan →</button>
                </aside>
              </div>
            </div>
          )}

          {typeStatus === "ready" && loaded && !preview && step === "indikator" && (
            <IndikatorStep object={object} indicators={indicators} setIndicators={setIndicators} draftItems={items} published={published}
              onGoto={goto} onMessage={showMessage} onError={showError} reload={reloadIndicators} />
          )}
          {typeStatus === "ready" && loaded && !preview && step === "bank" && (
            <BankStep object={object} indicators={indicators} draft={draft} reloadDraft={reloadDraft} onMessage={showMessage} onError={showError} />
          )}
          {typeStatus === "ready" && loaded && !preview && step === "susun" && (
            <div className={busy ? "busy" : undefined}>
              <SusunStep object={object} indicators={indicators} draft={draft} published={published} grouped={grouped} readiness={readiness}
                reloadDraft={reloadDraft} onCreateDraft={createDraft} onGoto={goto} onPreview={openPreview} onMessage={showMessage} onError={showError} />
            </div>
          )}
          {typeStatus === "ready" && loaded && !preview && step === "terbit" && (
            <TerbitStep object={object} indicators={indicators} draft={draft} configurations={configurations} published={published}
              readiness={readiness} grouped={grouped} busy={busy} onPublish={publish} onActivate={activate} onPreview={openPreview} onGoto={goto}
              onOpenPenilaian={() => navigate(object.penilaianPath)} />
          )}
        </div>
      </main>
    </div>
  );
}
