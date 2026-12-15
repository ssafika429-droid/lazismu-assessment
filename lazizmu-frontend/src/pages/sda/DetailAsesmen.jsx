import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { FiPlus, FiTrash2 } from "react-icons/fi";
import { useAuth } from "../../auth/auth";
import AssessmentQuestionnairePanel from "../../components/AssessmentQuestionnairePanel";
import AssessmentFilesPanel from "../../components/AssessmentFilesPanel";
import { QuestionAnswerList } from "../../components/AssessmentAnswersView";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import SidebarManager from "../../pages/manager/SidebarManager";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";
import { assessmentService, getApiErrorMessage } from "../../services/api";
import { getEmployeeStatusLabel } from "../../services/employeeStatus";
import Alert from "../../components/Alert";

let localItemSequence = 0;

function createLocalItemKey(section) {
  localItemSequence += 1;
  return `${section}-local-${Date.now()}-${localItemSequence}`;
}

const DECISION_LABELS = { APPROVE: "Disetujui", REVISION: "Perlu Revisi", REJECT: "Ditolak" };

function toFieldItems(section, fields) {
  return fields.map(([label, value], index) => ({
    localKey: `${section}-source-${index}`,
    label,
    value: value == null ? "" : String(value),
    isLocalDraft: false,
  }));
}

function createInitialSectionItems(amilData) {
  return {
    A: toFieldItems("A", [
      ["UNIQUE ID", amilData.uniqueId],
      ["NAMA LENGKAP", amilData.nama],
      ["POSISI / JABATAN", amilData.posisiSaatIni],
      ["DIVISI", amilData.divisi],
      ["STATUS AMIL SAAT INI", amilData.statusAmil],
      ["PENDIDIKAN", amilData.pendidikan],
      ["PEMBUAT PENILAIAN (SDA)", amilData.pembuatPenilaian],
      ["TANGGAL DIAJUKAN", amilData.tglPengajuan],
      ...(amilData.posisiTujuan ? [["JABATAN TUJUAN (PROMOSI)", amilData.posisiTujuan]] : []),
    ]),
    B: toFieldItems("B", [
      ["HARI KERJA", amilData.hariKerja],
      ["HADIR", amilData.hadir],
      ["IZIN", amilData.izin],
      ["SAKIT", amilData.sakit],
      ["CUTI", amilData.cuti],
      ["ALPA", amilData.alpa],
    ]),
    C: amilData.indikator.map((indicator, index) => ({
      ...indicator,
      localKey: `C-source-${indicator.id ?? indicator.indicator_id ?? "row"}-${index}`,
      isLocalDraft: false,
    })),
    D: toFieldItems("D", [
      ["Komitmen", amilData.wawancara.komitmen],
      ["Deskripsi Diri", amilData.wawancara.deskripsiDiri],
      ["Prestasi & Minat", amilData.wawancara.prestasi],
      ["Problem Solving", amilData.wawancara.problemSolving],
      ["Kerjasama Tim", amilData.wawancara.kerjasamaTim],
      ["Pemahaman AIK & Lazismu", amilData.wawancara.pemahamanAik],
    ]),
    E: toFieldItems("E", [
      ["DISC Profile", amilData.psikotes.disc],
      ["Tes Kreaplin / Ketelitian", amilData.psikotes.kreaplin],
      ["Tes Pengetahuan AIK", amilData.psikotes.aik],
      ["Tes Kognitif & Analitis", amilData.psikotes.kognitif],
    ]),
  };
}

export default function DetailAsesmen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const currentRole = user?.role || "";
  const isSda = currentRole === "sda";

  // STATE WAJIB UNTUK TOMBOL GARIS TIGA (HAMBURGER)
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // --- TAMBAHAN KONDISI UNTUK MENGECEK APAKAH INI AKSES MANAGER ---
  const isManagerAccess = currentRole === "manager";
  // Halaman Detail hanya untuk melihat: tidak ada tambah/hapus item maupun hapus asesmen/dokumen.
  // (Penghapusan asesmen DRAFT dilakukan dari halaman daftar.)
  const canAccessItemManagement = false;
  const breadcrumbRole = { sda: "SDA / Penilai", kadiv: "Kepala Divisi", manager: "Manager Eksekutif" }[currentRole] || "Pengguna";
  const initialData = location.state?.amil ?? null;
  const assessmentId = location.state?.assessmentId ?? initialData?.id;
  const [assessmentRecord, setAssessmentRecord] = useState(initialData);
  const [isLoading, setIsLoading] = useState(Boolean(assessmentId));
  const [detailError, setDetailError] = useState("");
  const [sectionItemsByAssessment, setSectionItemsByAssessment] = useState({});

  useEffect(() => {
    let active = true;

    if (!assessmentId) {
      return () => {
        active = false;
      };
    }

    assessmentService
      .get(assessmentId)
      .then((response) => {
        if (!active) return;

        const detail = response.data?.data;
        if (!detail) {
          throw new Error("Data detail asesmen tidak ditemukan.");
        }

        setAssessmentRecord(detail);
        setDetailError("");
      })
      .catch((error) => {
        if (active) {
          setDetailError(
            getApiErrorMessage(error, "Gagal memuat detail asesmen."),
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [assessmentId]);

  const incomingData = assessmentRecord ?? initialData;
  const employee = incomingData?.employee || incomingData?.candidate || {};
  const attendance = incomingData?.attendance || {};
  const interview = incomingData?.interview || incomingData?.wawancara || {};
  const tests =
    incomingData?.tests ||
    incomingData?.psychological_test ||
    incomingData?.psikotes ||
    {};
  const rawIndicators =
    incomingData?.scores ||
    incomingData?.indicators ||
    incomingData?.indikator;
  const amilData = {
    ...(incomingData || {}),
    kategori:
      incomingData?.assessment_type?.name ||
      incomingData?.assessment_type ||
      incomingData?.kategori ||
      "",
    uniqueId: incomingData?.employee_code || incomingData?.unique_id || employee.employee_code || employee.id || incomingData?.uniqueId || "",
    nama: incomingData?.employee_name || employee.name || incomingData?.nama || "",
    posisiSaatIni: incomingData?.employee_position || employee.position || incomingData?.position || incomingData?.posisiSaatIni || "",
    divisi: employee.division?.name || incomingData?.division?.name || incomingData?.division_name || incomingData?.divisi || "",
    periode:
      incomingData?.assessment_period?.name ||
      attendance.period_name ||
      incomingData?.period ||
      incomingData?.periode ||
      "",
    tglPengajuan: String(incomingData?.submitted_at || incomingData?.created_at || incomingData?.tglPengajuan || "").slice(0, 10),
    posisiTujuan: incomingData?.promotion_detail?.proposed_position || "",
    finalResult: incomingData?.final_result || "",
    statusAmil: getEmployeeStatusLabel(employee.status || incomingData?.employee_status || incomingData?.statusAmil, ""),
    pendidikan: employee.education || incomingData?.education || incomingData?.pendidikan || "",
    pembuatPenilaian: incomingData?.assessor?.name || incomingData?.created_by?.name || incomingData?.pembuatPenilaian || "",
    persentaseKehadiran: attendance.attendance_percentage ?? attendance.rate ?? incomingData?.attendance_rate ?? incomingData?.persentaseKehadiran ?? "",
    hariKerja: attendance.work_days ?? attendance.working_days ?? incomingData?.hariKerja ?? "",
    hadir: attendance.present ?? incomingData?.hadir ?? "",
    izin: attendance.permit ?? attendance.permission ?? incomingData?.izin ?? "",
    sakit: attendance.sick ?? incomingData?.sakit ?? "",
    cuti: attendance.leave ?? incomingData?.cuti ?? "",
    alpa: attendance.absent ?? incomingData?.alpa ?? "",
    rataRata: incomingData?.average_score ?? incomingData?.rataRata ?? "",
    persentaseSkor: incomingData?.score_percentage ?? incomingData?.persentaseSkor ?? "",
    catatanSda: incomingData?.sda_conclusion ?? incomingData?.sda_note ?? incomingData?.catatanSda ?? "",
    wawancara: {
      komitmen: interview.commitment || interview.komitmen || "",
      deskripsiDiri: interview.self_description || interview.deskripsiDiri || "",
      prestasi: interview.achievements || interview.prestasi || "",
      problemSolving:
        interview.problem_solving || interview.problemSolving || "",
      kerjasamaTim: interview.teamwork || interview.kerjasamaTim || "",
      pemahamanAik:
        interview.aik_knowledge || interview.pemahamanAik || "",
    },
    psikotes: {
      disc: tests.disc_result || tests.disc || "",
      kreaplin: tests.kreaplin_result || tests.kreaplin || "",
      aik: tests.aik_result || tests.aik || "",
      kognitif: tests.cognitive_result || tests.kognitif || "",
    },
    indikator: Array.isArray(rawIndicators) ? rawIndicators.map((indicator, index) => ({
      ...indicator,
      no: indicator.order ?? indicator.no ?? index + 1,
      nama: indicator.indicator?.name || indicator.name || indicator.nama || "",
      deskripsi: indicator.indicator?.description || indicator.description || indicator.deskripsi || "",
      bobot: indicator.weight_snapshot ?? indicator.weight ?? indicator.bobot ?? "",
      nilai: indicator.score ?? indicator.nilai ?? "",
    })) : [],
    kadivReview: incomingData?.division_review || incomingData?.kadiv_review || {},
    managerDecision: incomingData?.manager_decision || {},
  };
  // Status alur diturunkan dari status asesmen di server (bukan teks tetap).
  const workflowStatus = String(amilData.status || "").toUpperCase();
  const STATUS_LABELS = {
    DRAFT: "Draft", REVIEW_KADIV: "Menunggu Review Kadiv", PERLU_REVISI: "Perlu Revisi",
    REVIEW_MANAGER: "Menunggu Persetujuan Manager", DISETUJUI: "Disetujui", DITOLAK: "Ditolak", SELESAI: "Selesai",
  };
  const statusLabel = STATUS_LABELS[workflowStatus] || amilData.status || "—";
  const workflowSteps = [
    { title: "SDA Menilai", note: "Input data, absensi, & nilai", done: ["REVIEW_KADIV", "REVIEW_MANAGER", "DISETUJUI", "DITOLAK", "SELESAI"].includes(workflowStatus), active: ["DRAFT", "PERLU_REVISI"].includes(workflowStatus) },
    { title: "Kadiv Review", note: "Pemeriksaan & telaah", done: ["REVIEW_MANAGER", "DISETUJUI", "DITOLAK", "SELESAI"].includes(workflowStatus), active: workflowStatus === "REVIEW_KADIV" },
    { title: "Manager Approval", note: "Persetujuan eksekutif", done: ["DISETUJUI", "DITOLAK", "SELESAI"].includes(workflowStatus), active: workflowStatus === "REVIEW_MANAGER" },
    { title: "Selesai", note: "SK Terbit", done: workflowStatus === "SELESAI", active: ["DISETUJUI", "DITOLAK"].includes(workflowStatus) },
  ];
  const workflowTone = (step) => (step.done
    ? { box: { border: "1px solid #bbf7d0", backgroundColor: "#f0fdf4" }, head: "#15803d", note: "#166534", dot: "#16a34a", icon: "✓" }
    : step.active
      ? { box: { border: "1px solid #fdba74", backgroundColor: "#fff7ed" }, head: "#c2410c", note: "#9a3412", dot: "#ea580c", icon: "●" }
      : { box: { border: "1px solid #e2e8f0", backgroundColor: "#f8fafc" }, head: "#64748b", note: "#94a3b8", dot: "#94a3b8", icon: "○" });
  const assessmentKey =
    assessmentId == null || String(assessmentId).trim() === ""
      ? ""
      : String(assessmentId).trim();
  const initialSectionItems = createInitialSectionItems(amilData);
  const currentSectionItems =
    sectionItemsByAssessment[assessmentKey] || initialSectionItems;
  // Hanya isian yang benar-benar ada pada data asesmen ini yang ditampilkan: bagian bawaan yang kosong
  // (catatan wawancara umum, hasil psikotes) tidak muncul bila tidak pernah diisi.
  const hasValue = (item) => item.isLocalDraft || String(item.value ?? "").trim() !== "";
  const visibleD = currentSectionItems.D.filter(hasValue);
  const visibleE = currentSectionItems.E.filter(hasValue);
  const canManageAssessmentItems =
    canAccessItemManagement && Boolean(assessmentKey) && !isLoading;

  const updateSectionItems = (section, updateItems) => {
    if (!canManageAssessmentItems) return;
    setSectionItemsByAssessment((current) => {
      const currentItems =
        current[assessmentKey] || createInitialSectionItems(amilData);
      return {
        ...current,
        [assessmentKey]: {
          ...currentItems,
          [section]: updateItems(currentItems[section]),
        },
      };
    });
  };

  const addSectionItem = (section) => {
    if (!canManageAssessmentItems) return;
    if (section === "C") {
      updateSectionItems("C", (items) => [
        ...items,
        {
          localKey: createLocalItemKey("C"),
          no: items.reduce(
            (maximum, item) => Math.max(maximum, Number(item.no) || 0),
            0,
          ) + 1,
          nama: "",
          deskripsi: "",
          bobot: "",
          nilai: "",
          isLocalDraft: true,
        },
      ]);
      return;
    }

    updateSectionItems(section, (items) => [
      ...items,
      {
        localKey: createLocalItemKey(section),
        label: "",
        value: "",
        isLocalDraft: true,
      },
    ]);
  };

  const removeSectionItem = (section, localKey) => {
    if (!canManageAssessmentItems) return;
    updateSectionItems(section, (items) =>
      items.filter((item) => item.localKey !== localKey),
    );
  };

  const updateSectionItem = (section, localKey, field, value) => {
    updateSectionItems(section, (items) =>
      items.map((item) =>
        item.localKey === localKey ? { ...item, [field]: value } : item,
      ),
    );
  };

  const renderAddItemButton = (section, label) => canAccessItemManagement && (
    <button
      className="assessment-add-button"
      type="button"
      onClick={() => addSectionItem(section)}
      disabled={!canManageAssessmentItems}
      aria-label={`Tambah item ${section}`}
      title={!assessmentKey ? "ID asesmen diperlukan" : "Tambah item"}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "5px",
        border: "1px solid #fdba74",
        borderRadius: "6px",
        backgroundColor: "white",
        color: "#c2410c",
        padding: "6px 9px",
        fontSize: "11px",
        fontWeight: "bold",
        cursor: canManageAssessmentItems ? "pointer" : "not-allowed",
        opacity: canManageAssessmentItems ? 1 : 0.55,
      }}
    >
      <FiPlus aria-hidden="true" />
      {label}
    </button>
  );

  const renderRemoveItemButton = (section, item, index) => canAccessItemManagement && (
    <button
      className="assessment-remove-button"
      type="button"
      onClick={() => removeSectionItem(section, item.localKey)}
      disabled={!canManageAssessmentItems}
      aria-label={`Hapus item ${section} ${item.label || item.nama || index + 1}`}
      title="Hapus dari draft tampilan asesmen ini"
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        border: "1px solid #fecaca",
        borderRadius: "6px",
        backgroundColor: "white",
        color: "#b91c1c",
        padding: "5px",
        cursor: canManageAssessmentItems ? "pointer" : "not-allowed",
        opacity: canManageAssessmentItems ? 1 : 0.55,
        flexShrink: 0,
      }}
    >
      <FiTrash2 aria-hidden="true" />
    </button>
  );
  if (!incomingData) {
    return (
      <main style={{ padding: 24 }}>
        {isLoading ? (
          <p role="status">Memuat detail asesmen...</p>
        ) : (
          <p role="alert">
            {detailError ||
              "Data asesmen tidak tersedia. Buka detail dari daftar asesmen yang dimuat dari server."}
          </p>
        )}
        <button type="button" onClick={() => navigate(-1)}>Kembali</button>
      </main>
    );
  }

  return (
    <>
      {/* CSS RESPONSIF KONTEN UTAMA */}
      <style>
        {`
          .main-content-area {
            margin-left: 230px;
            width: calc(100vw - 230px);
          }
          @media (max-width: 1024px) {
            .main-content-area {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
          .assessment-detail-content,
          .assessment-section-card {
            min-width: 0;
          }
          .assessment-section-card {
            overflow-wrap: anywhere;
          }
          .assessment-progress-grid {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 10px;
          }
          .assessment-grid-a {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 14px;
          }
          .assessment-grid-b {
            display: grid;
            grid-template-columns: repeat(6, minmax(0, 1fr));
            gap: 10px;
          }
          .assessment-grid-de,
          .assessment-grid-f {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px;
          }
          .assessment-section-heading {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 10px;
            margin-bottom: 14px;
            flex-wrap: wrap;
          }
          .assessment-section-heading h3 {
            min-width: 0;
            overflow-wrap: anywhere;
          }
          .assessment-score-actions {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
          }
          .assessment-indicator-table-scroll {
            width: 100%;
            max-width: 100%;
            overflow-x: auto;
            overscroll-behavior-x: contain;
            -webkit-overflow-scrolling: touch;
          }
          .assessment-indicator-table {
            width: 100%;
            min-width: 720px;
            border-collapse: collapse;
            font-size: 11px;
          }
          .assessment-remove-button {
            flex-shrink: 0;
          }
          .assessment-item-value {
            overflow-wrap: anywhere;
          }
          .assessment-document-card {
            min-width: 0;
            overflow-wrap: anywhere;
          }
          .assessment-final-result {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 16px;
          }
          @media (max-width: 900px) {
            .assessment-progress-grid {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }
            .assessment-grid-a {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }
            .assessment-grid-b {
              grid-template-columns: repeat(3, minmax(0, 1fr));
            }
            .assessment-add-button,
            .assessment-remove-button {
              min-width: 40px;
              min-height: 40px;
              justify-content: center;
              touch-action: manipulation;
            }
          }
          @media (max-width: 640px) {
            .assessment-detail-content {
              padding: 12px !important;
            }
            .assessment-section-card {
              padding: 14px 12px !important;
            }
            .assessment-section-card * {
              min-width: 0;
            }
            .assessment-progress-grid,
            .assessment-grid-de,
            .assessment-grid-f {
              grid-template-columns: minmax(0, 1fr);
            }
            .assessment-section-heading {
              align-items: flex-start;
            }
            .assessment-section-heading > div:first-child {
              flex: 1 1 100%;
            }
            .assessment-section-heading h3 {
              flex: 1 1 200px;
            }
            .assessment-add-button,
            .assessment-remove-button {
              min-width: 40px;
              min-height: 40px;
              justify-content: center;
              touch-action: manipulation;
            }
            .assessment-add-button {
              padding: 8px 12px !important;
            }
            .assessment-item-input,
            .assessment-item-textarea {
              min-height: 40px;
              font-size: 16px !important;
            }
            .assessment-item-row {
              align-items: flex-start;
            }
            .assessment-edit-button {
              position: static !important;
              margin-bottom: 12px;
            }
            .assessment-identity-tags {
              flex-wrap: wrap;
            }
            .assessment-final-result {
              align-items: flex-start;
              flex-wrap: wrap;
            }
          }
          @media (max-width: 480px) {
            .assessment-grid-a {
              grid-template-columns: minmax(0, 1fr);
            }
            .assessment-grid-b {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }
            .assessment-score-actions {
              width: 100%;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100%", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0, boxSizing: "border-box" }}>
        
        {/* --- SIDEBAR DINAMIS / MANAGER BERDASARKAN KONDISI --- */}
        {isManagerAccess ? (
          <SidebarManager isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        ) : (
          <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        )}

        <main className="main-content-area" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, boxSizing: "border-box" }}>
          
         {/* HEADER */}
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; {breadcrumbRole} &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Detail Asesmen Karyawan</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />

          {/* KONTEN UTAMA */}
          <div className="assessment-detail-content" style={{ padding: "20px 24px", width: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "16px" }}>
            {detailError && (
              <Alert variant="error">{detailError}</Alert>
            )}
            {canAccessItemManagement && (
              <div role="note" style={{ backgroundColor: "#fff7ed", border: "1px solid #fdba74", borderRadius: "8px", padding: "10px 12px", color: "#9a3412", fontSize: "11px" }}>
                {isSda
                  ? "Perubahan item A–E hanya tersimpan sebagai draft tampilan untuk asesmen ini; muat ulang halaman akan menampilkan kembali data sumber yang tersimpan. Dokumen F dan catatan G tersimpan di server."
                  : "Perubahan item A–E hanya tersimpan sebagai draft tampilan untuk asesmen ini dan terpisah dari asesmen lain. Muat ulang halaman akan menampilkan kembali data sumber yang tersimpan. Dokumen F tersimpan di server dan dapat diunduh."}
              </div>
            )}

            <div style={{ textAlign: "left", width: "100%" }}>
              <button onClick={() => navigate(-1)} style={{ 
                backgroundColor: "#ffffff",
                color: "#334155",
                border: "1px solid #cbd5e1",
                padding: "6px 10px",
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "12px",
                fontWeight: "bold",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                boxShadow: "0 1px 2px rgba(0, 0, 0, 0.05)",
                width: "fit-content",
                marginRight: "auto"
              }}>
                ← Kembali
              </button>
            </div>

            <div className="assessment-section-card" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left", position: "relative" }}>
              
              {/* TOMBOL EDIT PENILAIAN KHUSUS ROLE SDA */}
              {isSda && !isManagerAccess && ["DRAFT", "PERLU_REVISI"].includes(assessmentRecord?.status) && (
                <button 
                  className="assessment-edit-button"
                  onClick={() => navigate("/penilaian", {
                    state: {
                      amil: assessmentRecord,
                      assessmentType: assessmentRecord?.assessment_type?.code,
                      from: location.state?.from ?? "/riwayat-penilaian",
                    },
                  })} 
                  style={{ 
                    position: "absolute", 
                    top: "18px", 
                    right: "20px", 
                    backgroundColor: "#ff5722", 
                    color: "white", 
                    border: "none", 
                    padding: "8px 16px", 
                    borderRadius: "8px", 
                    fontWeight: "bold", 
                    fontSize: "12px", 
                    cursor: "pointer", 
                    display: "flex", 
                    alignItems: "center", 
                    gap: "6px",
                    boxShadow: "0 2px 4px rgba(255, 87, 34, 0.2)"
                  }}
                >
                  {assessmentRecord?.status === "PERLU_REVISI" ? "✏️ Perbaiki asesmen" : "✏️ Edit asesmen"}
                </button>
              )}

              <div className="assessment-identity-tags" style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                <span style={{ border: "1px solid #fdba74", color: "#c2410c", padding: "2px 8px", borderRadius: "10px", fontWeight: "bold", fontSize: "10px", backgroundColor: "#fff7ed" }}>{amilData.id}</span>
                <span style={{ border: "1px solid #e9d5ff", color: "#a855f7", padding: "2px 8px", borderRadius: "10px", fontWeight: "bold", fontSize: "10px", backgroundColor: "#faf5ff" }}>{amilData.kategori || "—"}</span>
                <span style={{ border: "1px solid #bbf7d0", color: "#16a34a", padding: "2px 8px", borderRadius: "10px", fontWeight: "bold", fontSize: "10px", backgroundColor: "#f0fdf4" }}>● {statusLabel}</span>
              </div>

              <h2 style={{ margin: 0, fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>{amilData.nama}</h2>
              <p style={{ margin: "4px 0 0 0", color: "#64748b", fontSize: "11px" }}>{amilData.posisiSaatIni} • {amilData.divisi} | Periode: {amilData.periode}</p>
            </div>

            {/* ALUR PROGRES */}
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
              <h3 style={{ margin: "0 0 14px 0", fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>ALUR PROGRES PENILAIAN &amp; PERSETUJUAN</h3>
              <div className="assessment-progress-grid">
                {workflowSteps.map((step) => {
                  const tone = workflowTone(step);
                  return (
                    <div key={step.title} style={{ ...tone.box, padding: "12px", borderRadius: "8px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: "bold", color: tone.head, marginBottom: "4px" }}>
                        <span style={{ backgroundColor: tone.dot, color: "white", width: "16px", height: "16px", borderRadius: "50%", display: "inline-flex", justifyContent: "center", alignItems: "center", fontSize: "9px" }}>{tone.icon}</span> {step.title}
                      </div>
                      <p style={{ margin: 0, fontSize: "10px", color: tone.note }}>{step.note}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* A. DATA KARYAWAN */}
            <div className="assessment-section-card" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
              <div className="assessment-section-heading">
                <h3 style={{ margin: 0, fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>👤 Data Karyawan / Calon Amil</h3>
                {renderAddItemButton("A", "Tambah item")}
              </div>
              <div className="assessment-grid-a">
                {currentSectionItems.A.map((item, index) => (
                  <div className="assessment-item-row" key={item.localKey} style={{ minWidth: 0, display: "flex", alignItems: "flex-start", gap: "6px" }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      {item.isLocalDraft ? (
                        <input
                          value={item.label}
                          onChange={(event) => updateSectionItem("A", item.localKey, "label", event.target.value)}
                          aria-label="Nama item bagian A"
                          placeholder="Nama item"
                          className="assessment-item-input"
                          style={{ width: "100%", boxSizing: "border-box", marginBottom: "4px", border: "1px solid #cbd5e1", borderRadius: "5px", padding: "4px", fontSize: "10px" }}
                        />
                      ) : (
                        <span style={{ color: "#64748b", fontSize: "10px", display: "block" }}>{item.label}</span>
                      )}
                      {item.isLocalDraft ? (
                        <input
                          value={item.value}
                          onChange={(event) => updateSectionItem("A", item.localKey, "value", event.target.value)}
                          aria-label="Nilai item bagian A"
                          placeholder="Nilai"
                          className="assessment-item-input"
                          style={{ width: "100%", boxSizing: "border-box", border: "1px solid #cbd5e1", borderRadius: "5px", padding: "5px", fontSize: "11px" }}
                        />
                      ) : (
                        <strong style={{ color: "#0f172a" }}>{item.value}</strong>
                      )}
                    </div>
                    {renderRemoveItemButton("A", item, index)}
                  </div>
                ))}
              </div>
            </div>

            {/* B. ABSENSI */}
            {currentSectionItems.B.some(hasValue) && (
            <div className="assessment-section-card" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
              <div className="assessment-section-heading">
                <div className="assessment-section-title">
                  <h3 style={{ margin: "0 0 2px 0", fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>📅 Data Absensi &amp; Kedisiplinan</h3>
                  <p style={{ margin: 0, color: "#64748b", fontSize: "11px" }}>Rekapitulasi kehadiran amil selama masa observasi / evaluasi kerja</p>
                </div>
                <span style={{ backgroundColor: "#f0fdf4", color: "#16a34a", border: "1px solid #bbf7d0", padding: "4px 10px", borderRadius: "8px", fontWeight: "bold", fontSize: "11px" }}>
                  Persentase Kehadiran: {amilData.persentaseKehadiran}
                </span>
                {renderAddItemButton("B", "Tambah item")}
              </div>
              <div className="assessment-grid-b">
                {currentSectionItems.B.map((item, index) => (
                <div className="assessment-section-card" key={item.localKey} style={{ backgroundColor: item.label === "HADIR" ? "#f0fdf4" : "#f8fafc", padding: "10px", borderRadius: "6px", border: `1px solid ${item.label === "HADIR" ? "#bbf7d0" : "#e2e8f0"}`, minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "4px" }}>
                    {item.isLocalDraft ? (
                      <input
                        className="assessment-item-input"
                        value={item.label}
                        onChange={(event) => updateSectionItem("B", item.localKey, "label", event.target.value)}
                        aria-label="Nama item bagian B"
                        placeholder="Nama"
                        style={{ minWidth: 0, width: "100%", border: "1px solid #cbd5e1", borderRadius: "4px", padding: "3px", fontSize: "9px" }}
                      />
                    ) : (
                      <span style={{ fontSize: "10px", color: item.label === "HADIR" ? "#16a34a" : "#64748b", display: "block" }}>{item.label}</span>
                    )}
                    {renderRemoveItemButton("B", item, index)}
                  </div>
                  {item.isLocalDraft ? (
                    <input
                      className="assessment-item-input"
                      value={item.value}
                      onChange={(event) => updateSectionItem("B", item.localKey, "value", event.target.value)}
                      aria-label="Nilai item bagian B"
                      placeholder="Nilai"
                      style={{ width: "100%", boxSizing: "border-box", marginTop: "5px", border: "1px solid #cbd5e1", borderRadius: "4px", padding: "4px", fontSize: "12px" }}
                    />
                  ) : (
                    <strong style={{ fontSize: "13px", color: item.label === "HADIR" ? "#16a34a" : undefined }}>{item.value}</strong>
                  )}
                </div>
                ))}
              </div>
            </div>
            )}

            {assessmentId && (
              <AssessmentQuestionnairePanel
                assessmentId={assessmentId}
                status={String(incomingData?.status ?? "").toUpperCase()}
                readOnly
              />
            )}

            {/* C. PENILAIAN INDIKATOR */}
            {currentSectionItems.C.length > 0 && (
            <div className="assessment-section-card" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
              <div className="assessment-section-heading">
                <h3 style={{ margin: 0, fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>📋 Penilaian Angka Indikator (1–10)</h3>
                <div className="assessment-score-actions">
                {renderAddItemButton("C", "Tambah item")}
                  <span style={{ backgroundColor: "#fff7ed", color: "#c2410c", border: "1px solid #fdba74", padding: "4px 10px", borderRadius: "6px", fontWeight: "bold", fontSize: "11px" }}>Rata-rata: {amilData.rataRata}</span>
                  <span style={{ backgroundColor: "#f8fafc", color: "#334155", border: "1px solid #cbd5e1", padding: "4px 10px", borderRadius: "6px", fontWeight: "bold", fontSize: "11px" }}>Persentase: {amilData.persentaseSkor}</span>
                </div>
              </div>
              <div className="assessment-indicator-table-scroll">
              <table className="assessment-indicator-table">
                <thead>
                  <tr style={{ background: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", fontSize: "10px" }}>
                    <th style={{ padding: "8px 12px" }}>NO</th>
                    <th style={{ padding: "8px 12px" }}>NAMA INDIKATOR</th>
                    <th style={{ padding: "8px 12px" }}>DESKRIPSI ASPEK</th>
                    <th style={{ padding: "8px 12px" }}>BOBOT</th>
                    <th style={{ padding: "8px 12px" }}>NILAI ANGKA (1–10)</th>
                    {canAccessItemManagement && <th style={{ padding: "8px 12px" }}>AKSI</th>}
                  </tr>
                </thead>
                <tbody>
                  {currentSectionItems.C.length === 0 && (
                    <tr><td colSpan={canAccessItemManagement ? 6 : 5} style={{ padding: "12px", color: "#64748b", textAlign: "center" }}>Belum ada item penilaian indikator.</td></tr>
                  )}
                  {currentSectionItems.C.map((ind, idx) => (
                    <tr key={ind.localKey} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "10px 12px" }}>{ind.no ?? idx + 1}</td>
                      <td style={{ padding: "10px 12px", fontWeight: "bold", color: "#0f172a" }}>
                        {ind.isLocalDraft ? (
                          <input className="assessment-item-input" value={ind.nama} onChange={(event) => updateSectionItem("C", ind.localKey, "nama", event.target.value)} aria-label="Nama indikator baru" style={{ width: "100%", boxSizing: "border-box" }} />
                        ) : ind.nama}
                      </td>
                      <td style={{ padding: "10px 12px", color: "#64748b" }}>
                        {ind.isLocalDraft ? (
                          <input className="assessment-item-input" value={ind.deskripsi} onChange={(event) => updateSectionItem("C", ind.localKey, "deskripsi", event.target.value)} aria-label="Deskripsi indikator baru" style={{ width: "100%", boxSizing: "border-box" }} />
                        ) : ind.deskripsi}
                      </td>
                      <td style={{ padding: "10px 12px" }}>
                        {ind.isLocalDraft ? (
                          <input className="assessment-item-input" value={ind.bobot} onChange={(event) => updateSectionItem("C", ind.localKey, "bobot", event.target.value)} aria-label="Bobot indikator baru" type="number" step="0.01" style={{ width: "80px" }} />
                        ) : ind.bobot}
                      </td>
                      <td style={{ padding: "10px 12px", fontWeight: "bold", color: "#2563eb" }}>
                        {ind.isLocalDraft ? (
                          <input className="assessment-item-input" value={ind.nilai} onChange={(event) => updateSectionItem("C", ind.localKey, "nilai", event.target.value)} aria-label="Nilai indikator baru" type="number" step="0.01" style={{ width: "80px" }} />
                        ) : ind.nilai}
                      </td>
                      {canAccessItemManagement && <td style={{ padding: "6px 12px" }}>{renderRemoveItemButton("C", ind, idx)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
            )}

            {/* PERTANYAAN DAN JAWABAN (snapshot formulir yang diisi SDA) */}
            <div className="assessment-section-card" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
              <h3 style={{ margin: "0 0 10px 0", fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>🗒️ Pertanyaan dan Jawaban</h3>
              <QuestionAnswerList questionnaire={assessmentRecord?.questionnaire} />
            </div>

            {/* D. CATATAN WAWANCARA */}
            {visibleD.length > 0 && (
            <div className="assessment-section-card" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
              <div className="assessment-section-heading">
                <h3 style={{ margin: 0, fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>💬 Catatan Hasil Wawancara</h3>
                {renderAddItemButton("D", "Tambah item")}
              </div>
              <div className="assessment-grid-de">
                {visibleD.map((item, index) => (
                  <div className="assessment-section-card" key={item.localKey} style={{ backgroundColor: "#f8fafc", padding: "12px", borderRadius: "8px", border: "1px solid #e2e8f0", minWidth: 0 }}>
                    <div className="assessment-item-row" style={{ display: "flex", alignItems: "flex-start", gap: "6px" }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        {item.isLocalDraft ? (
                          <input className="assessment-item-input" value={item.label} onChange={(event) => updateSectionItem("D", item.localKey, "label", event.target.value)} aria-label="Nama item bagian D" placeholder="Nama item" style={{ width: "100%", boxSizing: "border-box", marginBottom: "5px" }} />
                        ) : (
                          <strong style={{ color: "#0f172a", display: "block", marginBottom: "4px" }}>{item.label}:</strong>
                        )}
                        {item.isLocalDraft ? (
                          <textarea className="assessment-item-textarea" rows="2" value={item.value} onChange={(event) => updateSectionItem("D", item.localKey, "value", event.target.value)} aria-label="Nilai item bagian D" placeholder="Catatan wawancara" style={{ width: "100%", boxSizing: "border-box", resize: "vertical" }} />
                        ) : (
                          <p className="assessment-item-value" style={{ margin: 0, color: "#475569" }}>{item.value}</p>
                        )}
                      </div>
                      {renderRemoveItemButton("D", item, index)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            )}

            {/* E. PSIKOTES */}
            {visibleE.length > 0 && (
            <div className="assessment-section-card" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
              <div className="assessment-section-heading">
                <h3 style={{ margin: 0, fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>🧠 Hasil Tes Psikotes &amp; Kognitif</h3>
                {renderAddItemButton("E", "Tambah item")}
              </div>
              <div className="assessment-grid-de">
                {visibleE.map((item, index) => (
                  <div className="assessment-section-card" key={item.localKey} style={{ backgroundColor: "#f0f9ff", padding: "12px", borderRadius: "8px", border: "1px solid #bae6fd", minWidth: 0 }}>
                    <div className="assessment-item-row" style={{ display: "flex", alignItems: "flex-start", gap: "6px" }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        {item.isLocalDraft ? (
                          <input className="assessment-item-input" value={item.label} onChange={(event) => updateSectionItem("E", item.localKey, "label", event.target.value)} aria-label="Nama item bagian E" placeholder="Nama item" style={{ width: "100%", boxSizing: "border-box", marginBottom: "5px" }} />
                        ) : (
                          <strong style={{ color: "#0369a1", display: "block", marginBottom: "4px" }}>{item.label}:</strong>
                        )}
                        {item.isLocalDraft ? (
                          <textarea className="assessment-item-textarea" rows="2" value={item.value} onChange={(event) => updateSectionItem("E", item.localKey, "value", event.target.value)} aria-label="Nilai item bagian E" placeholder="Hasil tes" style={{ width: "100%", boxSizing: "border-box", resize: "vertical" }} />
                        ) : (
                          <span className="assessment-item-value" style={{ color: "#334155" }}>{item.value}</span>
                        )}
                      </div>
                      {renderRemoveItemButton("E", item, index)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            )}

            {/* DOKUMEN PENDUKUNG (tersimpan di server; hanya lihat/unduh di halaman Detail) */}
            <AssessmentFilesPanel assessmentId={assessmentRecord?.id ?? assessmentId ?? null} className="assessment-section-card" readOnly />

            {/* G. CATATAN KESIMPULAN & REKOMENDASI SDA (tersimpan di server; hanya baca di halaman ini) */}
            <section aria-label="Catatan Kesimpulan & Rekomendasi SDA" className="assessment-section-card" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
              <h3 style={{ margin: "0 0 2px 0", fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>📝 Catatan Kesimpulan &amp; Rekomendasi SDA</h3>
              <span style={{ fontSize: "11px", color: "#64748b", display: "block", marginBottom: "10px" }}>Uraian argumen dan rekomendasi resmi SDA untuk pertimbangan Kepala Divisi dan Manager Eksekutif</span>
              {amilData.catatanSda ? (
                <div data-testid="sda-conclusion" style={{ backgroundColor: "#fffbeb", border: "1px solid #fde68a", padding: "12px 16px", borderRadius: "8px", color: "#78350f", whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: "12px", lineHeight: 1.6 }}>
                  {amilData.catatanSda}
                </div>
              ) : (
                <p data-testid="sda-conclusion-empty" style={{ margin: 0, padding: "12px 16px", borderRadius: "8px", border: "1px dashed #cbd5e1", color: "#64748b", fontSize: "12px" }}>
                  Belum ada catatan kesimpulan SDA.
                </p>
              )}
              {isSda && (
                <p style={{ margin: "8px 0 0", fontSize: "10px", color: "#64748b" }}>
                  Catatan diubah melalui Formulir Penilaian selama asesmen berstatus Draf atau Perlu Revisi.
                </p>
              )}
            </section>

            {/* H. REVIEW KADIV */}
            <div className="assessment-section-card" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
              <h3 style={{ margin: "0 0 10px 0", fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>👁️ H. Review Kepala Divisi (Kadiv)</h3>
              <div style={{ backgroundColor: "#f0fdf4", border: "1px solid #bbf7d0", padding: "12px 16px", borderRadius: "8px", color: "#166534" }}>
                <strong>Tindakan:</strong> {DECISION_LABELS[amilData.kadivReview.decision] || amilData.kadivReview.decision || amilData.kadivReview.status || "—"}{amilData.kadivReview.reviewed_at ? ` · ${String(amilData.kadivReview.reviewed_at).slice(0, 10)}` : ""} <br />
                <p style={{ margin: "4px 0 0 0", fontStyle: "italic" }}>"{amilData.kadivReview.note || amilData.kadivReview.comment || "—"}"</p>
              </div>
            </div>

            {/* I. KEPUTUSAN MANAGER EKSEKUTIF */}
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
              <div className="assessment-section-heading">
                <h3 style={{ margin: 0, fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>🛡️ I. Keputusan Persetujuan Manager Eksekutif</h3>
                <span style={{ backgroundColor: "#f0fdf4", color: "#16a34a", border: "1px solid #bbf7d0", padding: "4px 10px", borderRadius: "8px", fontWeight: "bold", fontSize: "11px" }}>
                  Keputusan: {DECISION_LABELS[amilData.managerDecision.decision] || amilData.managerDecision.decision || amilData.managerDecision.status || "—"}{amilData.managerDecision.reviewed_at ? ` · ${String(amilData.managerDecision.reviewed_at).slice(0, 10)}` : ""}
                </span>
              </div>
              
              <p style={{ margin: "0 0 10px 0", color: "#64748b", fontSize: "11px" }}>
                Otoritas Manager: <strong style={{ color: "#0f172a" }}>{amilData.managerDecision.reviewer_name || "—"}</strong>
              </p>

              <div style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", padding: "14px 16px", borderRadius: "20px" }}>
                <strong style={{ color: "#0f172a", display: "block", marginBottom: "4px" }}>Catatan Instruksi Eksekutif:</strong>
                <p style={{ margin: 0, color: "#334155", fontStyle: "italic" }}>
                  "{amilData.managerDecision.note || amilData.managerDecision.comment || "—"}"
                </p>
              </div>
            </div>

            {/* HASIL AKHIR ASESMEN */}
            <div className="assessment-final-result" style={{ backgroundColor: "#0b1329", color: "white", borderRadius: "10px", padding: "20px 24px", marginBottom: "30px", textAlign: "left" }}>
              <div>
                <span style={{ fontSize: "10px", color: "#ff5722", fontWeight: "bold", letterSpacing: "1px" }}>HASIL AKHIR ASESMEN</span>
                <h3 style={{ margin: "4px 0 2px 0", fontSize: "16px" }}>{amilData.finalResult || statusLabel}</h3>
                <p style={{ margin: 0, fontSize: "10px", color: "#94a3b8" }}>Status Berkas: <strong style={{ color: "#4ade80" }}>{amilData.status || "—"}</strong></p>
              </div>
              <div style={{ textAlign: "right" }}>
                <span style={{ fontSize: "10px", color: "#94a3b8", display: "block" }}>Skor Kumulatif</span>
                <strong style={{ fontSize: "22px", color: "#ff5722" }}>{amilData.persentaseSkor !== "" && amilData.persentaseSkor != null ? `${amilData.persentaseSkor}%` : "—"}</strong>
              </div>
            </div>

          </div>
        </main>
      </div>
    </>
  );
}