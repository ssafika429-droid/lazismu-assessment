import AssessmentAnswersView from "../../components/AssessmentAnswersView";
import { useEffect, useState } from "react";
import useApiList, { normalizeAssessmentRecord } from "../../services/useApiList";
import {
  approvalService,
  getApiErrorMessage,
  managerDashboardService,
  reportService,
} from "../../services/api";
import SidebarManager from "./SidebarManager";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";
import PaginationControls from "../../components/PaginationControls";
import Alert from "../../components/Alert";

const normalizeManagerAssessment = (record) => {
  const assessment = normalizeAssessmentRecord(record);
  const kadivReview = record.kadiv_review || {};

  return {
    ...assessment,
    jenis: typeof record.assessment_type === "object"
      ? record.assessment_type?.name || record.assessment_type?.code || ""
      : assessment.jenis,
    reviewerKadiv: ({ APPROVE: "Disetujui", REVISION: "Perlu Revisi", REJECT: "Ditolak" })[kadivReview.action] || kadivReview.action || "",
    catatanKadiv: kadivReview.comments || kadivReview.notes || "",
    skorSda: assessment.skor || null,
  };
};

export default function DashboardManager() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedAmil, setSelectedAmil] = useState(null);
  const [keputusan, setKeputusan] = useState("Disetujui");
  const [catatanManager, setCatatanManager] = useState("");
  const [actionError, setActionError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [summaryVersion, setSummaryVersion] = useState(0);
  const [summaryRequest, setSummaryRequest] = useState({ version: null, error: "" });
  const summaryLoading = summaryRequest.version !== summaryVersion;
  const summaryError = summaryRequest.version === summaryVersion ? summaryRequest.error : "";
  const [queuePage, setQueuePage] = useState(1);

  useEffect(() => {
    let active = true;

    managerDashboardService.summary()
      .then((response) => {
        if (active) setDashboardSummary(response.data?.data ?? null);
      })
      .catch((error) => {
        if (active) {
          setSummaryRequest({
            version: summaryVersion,
            error: getApiErrorMessage(error, "Gagal memuat ringkasan dashboard."),
          });
        }
      })
      .finally(() => {
        if (active) {
          setSummaryRequest((current) => ({
            version: summaryVersion,
            error: current.version === summaryVersion ? current.error : "",
          }));
        }
      });

    return () => {
      active = false;
    };
  }, [summaryVersion]);

  const handleOpenModal = (amil) => {
    setSelectedAmil(amil);
    setKeputusan("Disetujui");
    setCatatanManager("");
    setActionError("");
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    if (isSubmitting) return;
    setIsModalOpen(false);
    setSelectedAmil(null);
  };

  const handleSubmitApproval = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!catatanManager.trim() || !selectedAmil?.id) {
      setActionError("Pilih asesmen dari server dan isi catatan keputusan.");
      return;
    }
    setActionError("");
    setIsSubmitting(true);
    try {
      const payload = {
        comments: catatanManager.trim(),
      };
      if (keputusan === "Disetujui") {
        await approvalService.approve(selectedAmil.id, payload);
      } else if (keputusan === "Tolak") {
        await approvalService.reject(selectedAmil.id, payload);
      } else {
        await approvalService.requestRevision(selectedAmil.id, payload);
      }
      if (queuePage === 1) {
        await reloadPendingApproval();
      } else {
        setQueuePage(1);
      }
      setSummaryVersion((version) => version + 1);
      setKeputusan("Disetujui");
      setCatatanManager("");
      setIsModalOpen(false);
      setSelectedAmil(null);
    } catch (error) {
      setActionError(getApiErrorMessage(error, "Keputusan tidak berhasil disimpan."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const {
    data: dataPendingApproval,
    pagination: pendingApprovalPagination,
    isLoading: dataPendingApprovalLoading,
    error: dataPendingApprovalError,
    reload: reloadPendingApproval,
  } = useApiList(
    reportService.list,
    { status: "REVIEW_MANAGER", page: queuePage, per_page: 15 },
    normalizeManagerAssessment,
  );

  return (
    <>
      <style>
        {`
          .main-content-manager {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          .manager-decision-option:focus-within {
            outline: 3px solid #2563eb;
            outline-offset: 2px;
          }
          .manager-decision-radio {
            position: absolute;
            width: 1px;
            height: 1px;
            padding: 0;
            margin: -1px;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
          }
          @media (max-width: 1024px) {
            .main-content-manager {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
          @media (max-width: 900px) {
            .main-content-manager {
              width: 100% !important;
            }
            .manager-dashboard-layout {
              width: 100% !important;
            }
            .manager-dashboard-content {
              padding: 16px 18px !important;
              min-width: 0;
            }
            .manager-dashboard-hero,
            .manager-dashboard-stats,
            .manager-dashboard-table-shell,
            .manager-dashboard-state {
              min-width: 0;
              max-width: 100%;
              box-sizing: border-box;
            }
            .manager-dashboard-hero h2,
            .manager-dashboard-hero p,
            .manager-dashboard-table-heading p,
            .manager-dashboard-state {
              overflow-wrap: anywhere;
            }
            .manager-dashboard-stat {
              min-width: 0;
              overflow-wrap: anywhere;
            }
            .manager-dashboard-table-heading > span {
              max-width: 100%;
              white-space: normal;
              overflow-wrap: anywhere;
            }
            .manager-dashboard-table-scroll {
              max-width: 100%;
              overflow-x: auto;
              -webkit-overflow-scrolling: touch;
            }
            .manager-dashboard-content button,
            .manager-modal-actions button,
            .manager-modal-header button {
              min-height: 44px;
              touch-action: manipulation;
            }
            .manager-modal-summary > div {
              flex-wrap: wrap;
              gap: 4px;
            }
            .manager-modal-summary strong {
              overflow-wrap: anywhere;
              text-align: right;
            }
          }
          @media (max-width: 600px) {
            .manager-dashboard-content {
              padding: 12px !important;
              gap: 12px !important;
            }
            .manager-dashboard-hero {
              padding: 16px !important;
            }
            .manager-dashboard-hero h2 {
              font-size: 17px !important;
            }
            .manager-dashboard-stats {
              grid-template-columns: minmax(0, 1fr) !important;
              gap: 12px !important;
            }
            .manager-dashboard-table-shell {
              padding: 12px !important;
            }
            .manager-dashboard-table-heading {
              align-items: flex-start !important;
              flex-direction: column;
            }
            .manager-modal-header {
              padding: 14px !important;
              gap: 8px;
            }
            .manager-modal-header h3 {
              min-width: 0;
              overflow-wrap: anywhere;
            }
            .manager-modal-body {
              padding: 14px !important;
            }
            .manager-modal-actions {
              padding: 12px 14px !important;
              flex-wrap: wrap;
            }
            .manager-modal-actions button {
              flex: 1 1 130px;
              justify-content: center;
            }
          }
        `}
      </style>

      <div className="manager-dashboard-layout" style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0, boxSizing: "border-box", overflowX: "hidden" }}>
        
        <SidebarManager isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="main-content-manager" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Dashboard Utama</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />


          <div className="manager-dashboard-content" style={{ padding: "20px 24px", width: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "16px" }}>
            {dataPendingApprovalLoading && <p className="manager-dashboard-state" role="status">Memuat antrean persetujuan...</p>}
            {dataPendingApprovalError && <Alert variant="error">{dataPendingApprovalError}</Alert>}
            {summaryLoading && <p className="manager-dashboard-state" role="status">Memuat statistik dashboard...</p>}
            {summaryError && <Alert variant="error">{summaryError}</Alert>}
            
            <div className="manager-dashboard-hero" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0" }}>
              <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Dashboard Manager Eksekutif</h2>
              <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Otoritas tertinggi penentuan hasil akhir seleksi rekrutmen, pengangkatan amil kontrak, dan penetapan Kepala Divisi Lazismu.</p>
            </div>

            <div className="manager-dashboard-stats" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px" }}>
              <div className="manager-dashboard-stat" style={{ backgroundColor: "white", padding: "16px 20px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Laporan Masuk</span>
                  <span style={{ color: "#2563eb" }}>📄</span>
                </div>
                <h3 style={{ margin: "8px 0 4px 0", fontSize: "22px", fontWeight: "bold", color: "#0f172a" }}>{dashboardSummary?.total_assessments ?? "—"}</h3>
                <span style={{ fontSize: "10px", color: "#94a3b8" }}>Total berkas dalam sistem</span>
              </div>

              <div className="manager-dashboard-stat" style={{ backgroundColor: "white", padding: "16px 20px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Menunggu Approval</span>
                  <span style={{ color: "#ea580c" }}>🕒</span>
                </div>
                <h3 style={{ margin: "8px 0 4px 0", fontSize: "22px", fontWeight: "bold", color: "#0f172a" }}>{dashboardSummary?.waiting_manager_approval ?? "—"}</h3>
                <span style={{ fontSize: "10px", color: "#94a3b8" }}>Telah direview Kadiv</span>
              </div>

              <div className="manager-dashboard-stat" style={{ backgroundColor: "white", padding: "16px 20px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Pengajuan Promosi</span>
                  <span style={{ color: "#9333ea" }}>📈</span>
                </div>
                <h3 style={{ margin: "8px 0 4px 0", fontSize: "22px", fontWeight: "bold", color: "#0f172a" }}>{dashboardSummary?.promotion_assessments ?? "—"}</h3>
                <span style={{ fontSize: "10px", color: "#94a3b8" }}>Kandidat promosi pimpinan</span>
              </div>

              <div className="manager-dashboard-stat" style={{ backgroundColor: "white", padding: "16px 20px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Selesai Diputuskan</span>
                  <span style={{ color: "#16a34a" }}>✓</span>
                </div>
                <h3 style={{ margin: "8px 0 4px 0", fontSize: "22px", fontWeight: "bold", color: "#0f172a" }}>{dashboardSummary?.completed_decisions ?? "—"}</h3>
                <span style={{ fontSize: "10px", color: "#94a3b8" }}>Arsip persetujuan amil</span>
              </div>
            </div>

            <div className="manager-dashboard-table-shell" style={{ backgroundColor: "white", borderRadius: "10px", padding: "16px", border: "1px solid #e2e8f0", overflowX: "auto" }}>
              <div className="manager-dashboard-table-heading" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
                <div>
                  <h3 style={{ margin: "0 0 2px 0", fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>Assessment Menunggu Approval</h3>
                  <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Berkas yang telah selesai ditelaah oleh Kepala Divisi dan siap untuk penetapan keputusan akhir</p>
                </div>
                <span style={{ backgroundColor: "#eff6ff", color: "#2563eb", border: "1px solid #bfdbfe", padding: "4px 10px", borderRadius: "8px", fontSize: "10px", fontWeight: "bold" }}>
                  {dashboardSummary?.waiting_manager_approval ?? "—"} Menunggu Keputusan
                </span>
              </div>
              
              <div className="manager-dashboard-table-scroll" style={{ width: "100%", overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px", textAlign: "left", minWidth: "650px" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", fontSize: "9px", fontWeight: "bold", textTransform: "uppercase" }}>
                      <th style={{ padding: "10px 8px" }}>Nama Amil</th>
                      <th style={{ padding: "10px 8px" }}>ID Karyawan</th>
                      <th style={{ padding: "10px 8px" }}>Jenis Asesmen</th>
                      <th style={{ padding: "10px 8px" }}>Keputusan Kadiv</th>
                      <th style={{ padding: "10px 8px" }}>Catatan Kadiv</th>
                      <th style={{ padding: "10px 8px" }}>Skor Resmi</th>
                      <th style={{ padding: "10px 8px", textAlign: "right" }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataPendingApproval.map((item, idx) => (
                      <tr key={idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "12px 8px" }}>
                          <strong style={{ display: "block", color: "#0f172a" }}>{item.nama}</strong>
                          <span style={{ color: "#94a3b8", fontSize: "9px" }}>{item.posisi}</span>
                        </td>
                        <td style={{ padding: "12px 8px", color: "#475569" }}>{item.uniqueId}</td>
                        <td style={{ padding: "12px 8px" }}>
                          <span style={{ backgroundColor: "#f0f9ff", color: "#0284c7", border: "1px solid #bae6fd", padding: "3px 8px", borderRadius: "6px", fontSize: "10px", fontWeight: "bold", whiteSpace: "nowrap" }}>
                            {item.jenis}
                          </span>
                        </td>
                        <td style={{ padding: "12px 8px", color: "#475569" }}>{item.reviewerKadiv || "—"}</td>
                        <td style={{ padding: "12px 8px", color: "#475569", fontStyle: "italic", maxWidth: "260px" }}>
                          {item.catatanKadiv ? `"${item.catatanKadiv}"` : "—"}
                        </td>
                        <td style={{ padding: "12px 8px", fontWeight: "bold", color: "#0f172a" }}>{item.skorSda ?? "—"}</td>
                        <td style={{ padding: "12px 8px", textAlign: "right" }}>
                          <button 
                            onClick={() => handleOpenModal(item)} 
                            style={{ backgroundColor: "#4f46e5", color: "white", border: "none", padding: "6px 14px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", cursor: "pointer", whiteSpace: "nowrap" }}
                          >
                            Buka Approval →
                          </button>
                        </td>
                      </tr>
                    ))}
                    {!dataPendingApprovalLoading && !dataPendingApprovalError && dataPendingApproval.length === 0 && (
                      <tr>
                        <td colSpan="7" style={{ padding: 18, textAlign: "center", color: "#64748b" }}>
                          Tidak ada asesmen yang menunggu persetujuan Manager.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <PaginationControls
                pagination={pendingApprovalPagination}
                isLoading={dataPendingApprovalLoading}
                onPageChange={setQueuePage}
                itemLabel="asesmen"
                ariaLabel="Navigasi halaman antrean persetujuan manager"
              />
            </div>

          </div>
        </main>

        {/* MODAL APPROVAL MANAGER EKSEKUTIF */}
        {isModalOpen && selectedAmil && (
          <div className="manager-modal-overlay" style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.65)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000, padding: "16px" }}>
            <div className="manager-modal" style={{ backgroundColor: "white", borderRadius: "20px", width: "100%", maxWidth: "680px", display: "flex", flexDirection: "column", boxShadow: "0 25px 50px -12px rgba(0,0,0,0.3)", boxSizing: "border-box", maxHeight: "90vh", overflow: "hidden" }}>
              
              <div className="manager-modal-header" style={{ padding: "20px 24px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "white" }}>
                <h3 style={{ margin: 0, fontSize: "16px", color: "#0f172a", fontWeight: "bold" }}>Review &amp; Keputusan Approval Manager Eksekutif</h3>
                <button disabled={isSubmitting} onClick={handleCloseModal} style={{ background: "none", border: "none", fontSize: "16px", cursor: isSubmitting ? "wait" : "pointer", color: "#64748b", padding: "4px", display: "flex", alignItems: "center", justifyContent: "center" }}>✕</button>
              </div>

              <div className="manager-modal-body" style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "18px", fontSize: "11px", overflowY: "auto", flex: 1 }}>
                
                <div style={{ backgroundColor: "#eff6ff", border: "1px solid #bfdbfe", padding: "12px", borderRadius: "8px", color: "#1e40af", lineHeight: "1.5" }}>
                  <strong>Otoritas Eksekutif:</strong> Keputusan Manager adalah keputusan asesmen dan tidak mengubah jabatan atau status karyawan. Nilai indikator bersifat <i>read-only</i>.
                </div>

                <div className="manager-modal-summary" style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", padding: "14px 18px", borderRadius: "12px", display: "flex", flexDirection: "column", gap: "6px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "#64748b" }}>Amil yang Dinilai:</span>
                    <strong style={{ color: "#0f172a", fontSize: "12px" }}>{selectedAmil.nama} ({selectedAmil.uniqueId})</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "#64748b" }}>Keputusan Kadiv:</span>
                    <strong style={{ color: "#0f172a" }}>{selectedAmil.reviewerKadiv}</strong>
                  </div>
                  <div style={{ fontStyle: "italic", color: "#475569", marginTop: "4px", borderTop: "1px dashed #cbd5e1", paddingTop: "6px" }}>
                    "{selectedAmil.catatanKadiv}"
                  </div>
                </div>

                <AssessmentAnswersView key={selectedAmil.id} assessmentId={selectedAmil.id} />

                <form onSubmit={handleSubmitApproval} id="manager-approval-form" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  {actionError && <Alert variant="error">{actionError}</Alert>}
                  <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
                    <legend style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "8px", textTransform: "uppercase", fontSize: "10px", letterSpacing: "0.5px" }}>KEPUTUSAN AKHIR MANAGER *</legend>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "12px" }}>
                      
                      <label className="manager-decision-option" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", cursor: "pointer", border: keputusan === "Disetujui" ? "2px solid #16a34a" : "1px solid #cbd5e1", padding: "14px 10px", borderRadius: "12px", backgroundColor: keputusan === "Disetujui" ? "#f0fdf4" : "white", textAlign: "center", transition: "all 0.2s" }}>
                        <input className="manager-decision-radio" type="radio" name="keputusan" value="Disetujui" checked={keputusan === "Disetujui"} onChange={(e) => setKeputusan(e.target.value)} />
                        <div style={{ width: "22px", height: "22px", borderRadius: "50%", border: "2px solid #16a34a", display: "flex", alignItems: "center", justifyContent: "center", color: "#16a34a", fontSize: "12px", backgroundColor: keputusan === "Disetujui" ? "#dcfce7" : "white" }}>✓</div>
                        <span style={{ fontWeight: "bold", color: "#15803d", fontSize: "11px" }}>Approve / Setujui</span>
                      </label>

                      <label className="manager-decision-option" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", cursor: "pointer", border: keputusan === "Perlu Revisi" ? "2px solid #ea580c" : "1px solid #cbd5e1", padding: "14px 10px", borderRadius: "12px", backgroundColor: keputusan === "Perlu Revisi" ? "#fff7ed" : "white", textAlign: "center", transition: "all 0.2s" }}>
                        <input className="manager-decision-radio" type="radio" name="keputusan" value="Perlu Revisi" checked={keputusan === "Perlu Revisi"} onChange={(e) => setKeputusan(e.target.value)} />
                        <div style={{ width: "22px", height: "22px", borderRadius: "50%", border: "2px solid #ea580c", display: "flex", alignItems: "center", justifyContent: "center", color: "#ea580c", fontSize: "12px", backgroundColor: keputusan === "Perlu Revisi" ? "#ffedd5" : "white" }}>⚠️</div>
                        <span style={{ fontWeight: "bold", color: "#c2410c", fontSize: "11px" }}>Perlu Revisi</span>
                      </label>

                      <label className="manager-decision-option" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", cursor: "pointer", border: keputusan === "Tolak" ? "2px solid #dc2626" : "1px solid #cbd5e1", padding: "14px 10px", borderRadius: "12px", backgroundColor: keputusan === "Tolak" ? "#fef2f2" : "white", textAlign: "center", transition: "all 0.2s" }}>
                        <input className="manager-decision-radio" type="radio" name="keputusan" value="Tolak" checked={keputusan === "Tolak"} onChange={(e) => setKeputusan(e.target.value)} />
                        <div style={{ width: "22px", height: "22px", borderRadius: "50%", border: "2px solid #dc2626", display: "flex", alignItems: "center", justifyContent: "center", color: "#dc2626", fontSize: "12px", backgroundColor: keputusan === "Tolak" ? "#fee2e2" : "white" }}>✕</div>
                        <span style={{ fontWeight: "bold", color: "#dc2626", fontSize: "11px" }}>Tolak</span>
                      </label>

                    </div>
                  </fieldset>

                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "6px", textTransform: "uppercase", fontSize: "10px", letterSpacing: "0.5px" }}>CATATAN KEPUTUSAN EKSEKUTIF *</label>
                    <textarea 
                      rows="3" 
                      placeholder="Instruksi penertiban SK, arahan kerja, atau alasan penolakan..." 
                      value={catatanManager} 
                      onChange={(e) => setCatatanManager(e.target.value)} 
                      required 
                      style={{ color:"#000000", width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", backgroundColor: "#ffffff", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit", lineHeight: "1.4" }} 
                    />
                  </div>

                  <p style={{ margin: 0, color: "#64748b", fontSize: "10px" }}>
                    Keputusan ini hanya mencatat hasil asesmen. Jabatan dan status karyawan tidak berubah otomatis.
                  </p>
                </form>
              </div>

              <div className="manager-modal-actions" style={{ padding: "16px 24px", borderTop: "1px solid #e2e8f0", display: "flex", justifyContent: "flex-end", gap: "10px", backgroundColor: "#f8fafc" }}>
                <button disabled={isSubmitting} type="button" onClick={handleCloseModal} style={{ backgroundColor: "white", border: "1px solid #cbd5e1", padding: "8px 16px", borderRadius: "8px", fontSize: "11px", cursor: isSubmitting ? "wait" : "pointer", color: "#475569", fontWeight: "600" }}>Batal</button>
                <button disabled={isSubmitting} aria-busy={isSubmitting} type="submit" form="manager-approval-form" style={{ backgroundColor: "#4f46e5", color: "white", border: "none", padding: "8px 18px", borderRadius: "8px", fontWeight: "bold", fontSize: "11px", cursor: isSubmitting ? "wait" : "pointer", display: "flex", alignItems: "center", gap: "6px", boxShadow: "0 4px 6px -1px rgba(79, 70, 229, 0.2)" }}>
                  <span>🛡️</span> {isSubmitting ? "Mengirim keputusan..." : "Kirim Keputusan Akhir"}
                </button>
              </div>

            </div>
          </div>
        )}

      </div>
    </>
  );
}