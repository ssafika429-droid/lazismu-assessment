import AssessmentAnswersView from "../../components/AssessmentAnswersView";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import useApiList, {
  fetchAssessmentSummary,
  normalizeAssessmentRecord,
} from "../../services/useApiList";
import { approvalService, assessmentService, getApiErrorMessage } from "../../services/api";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";
import PaginationControls from "../../components/PaginationControls";
import Alert from "../../components/Alert";

export default function DashboardKadiv() {
  // State untuk toggle sidebar responsif di layar kecil
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // State untuk modal review langsung dari dashboard
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedAmil, setSelectedAmil] = useState(null);
  const [tindakan, setTindakan] = useState("Setuju & Teruskan ke Manager");
  const [komentar, setKomentar] = useState("");
  const [catatanInternal, setCatatanInternal] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [page, setPage] = useState(1);
  const [summaryVersion, setSummaryVersion] = useState(0);
  const [assessmentSummary, setAssessmentSummary] = useState(null);
  const [summaryRequest, setSummaryRequest] = useState({ version: null, error: "" });
  const summaryLoading = summaryRequest.version !== summaryVersion;
  const summaryError = summaryRequest.version === summaryVersion ? summaryRequest.error : "";
  const assessmentQuery = useApiList(
    assessmentService.list,
    { status: "REVIEW_KADIV", page, per_page: 15 },
    normalizeAssessmentRecord,
  );
  const { data: assessments, pagination, isLoading, error, reload } = assessmentQuery;
  const pendingReviews = assessments.filter((item) => {
    const status = String(item.status || "").toLowerCase();
    return ["pending_kadiv", "review_kadiv", "menunggu review kadiv"].includes(status);
  });

  useEffect(() => {
    let active = true;
    fetchAssessmentSummary(assessmentService.summary)
      .then((counts) => {
        if (active) {
          setAssessmentSummary({
            total: counts.total,
            pending: counts.byStatus("REVIEW_KADIV"),
            reviewed: ["REVIEW_MANAGER", "PERLU_REVISI", "DISETUJUI", "DITOLAK", "SELESAI"]
              .reduce((sum, status) => sum + counts.byStatus(status), 0),
            promotions: counts.byType("PROMOSI_KADIV"),
          });
        }
      })
      .catch((requestError) => {
        if (active) {
          setSummaryRequest({
            version: summaryVersion,
            error: getApiErrorMessage(requestError, "Gagal memuat ringkasan asesmen."),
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
    setTindakan("Setuju & Teruskan ke Manager");
    setKomentar("");
    setCatatanInternal("");
    setActionError("");
    setActionSuccess("");
    setIsModalOpen(true);
  };

  // "Buka Review" dari halaman Review Penilaian membuka asesmen terpilih langsung.
  const location = useLocation();
  const navigateRoute = useNavigate();
  const requestedAssessmentId = location.state?.openAssessmentId ?? null;
  useEffect(() => {
    if (requestedAssessmentId === null) return undefined;
    let active = true;
    assessmentService
      .get(requestedAssessmentId)
      .then((response) => {
        const detail = response.data?.data;
        if (active && detail) handleOpenModal(normalizeAssessmentRecord(detail));
      })
      .catch((requestError) => {
        if (active) setActionError(getApiErrorMessage(requestError, "Gagal membuka asesmen yang dipilih."));
      })
      .finally(() => {
        if (active) navigateRoute(location.pathname, { replace: true, state: null });
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedAssessmentId]);

  const handleCloseModal = () => {
    if (isSubmitting) return;
    setIsModalOpen(false);
    setSelectedAmil(null);
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!komentar.trim() || !selectedAmil?.id) {
      setActionError("Pilih asesmen dari server dan isi komentar review.");
      return;
    }

    setActionError("");
    setActionSuccess("");
    setIsSubmitting(true);
    try {
      const payload = {
        comments: komentar.trim(),
        notes: catatanInternal.trim() || null,
      };
      if (tindakan === "Setuju & Teruskan ke Manager") {
        await approvalService.kadivReview(selectedAmil.id, {
          ...payload,
          action: "APPROVE",
        });
      } else {
        await approvalService.requestRevision(selectedAmil.id, payload);
      }
      if (page === 1) {
        await reload();
      } else {
        setPage(1);
      }
      setSummaryVersion((version) => version + 1);
      setIsModalOpen(false);
      setSelectedAmil(null);
      setTindakan("Setuju & Teruskan ke Manager");
      setKomentar("");
      setCatatanInternal("");
      setActionSuccess("Review berhasil disimpan oleh server.");
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, "Review tidak berhasil disimpan."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <style>
        {`
          .main-content-kadiv {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          @media (max-width: 1024px) {
            .main-content-kadiv {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
          @media (max-width: 900px) {
            .main-content-kadiv {
              width: 100% !important;
            }
            .kadiv-dashboard-layout {
              width: 100% !important;
            }
            .kadiv-dashboard-content {
              padding: 18px !important;
              min-width: 0;
            }
            .kadiv-dashboard-hero,
            .kadiv-dashboard-stats,
            .kadiv-dashboard-table-shell {
              min-width: 0;
              max-width: 100%;
              box-sizing: border-box;
            }
            .kadiv-dashboard-hero h2,
            .kadiv-dashboard-hero p,
            .kadiv-dashboard-state {
              overflow-wrap: anywhere;
            }
            .kadiv-dashboard-stat {
              min-width: 0;
              overflow-wrap: anywhere;
            }
            .kadiv-dashboard-table-scroll {
              max-width: 100%;
              overflow-x: auto;
              -webkit-overflow-scrolling: touch;
            }
            .kadiv-dashboard-content button,
            .kadiv-modal-actions button,
            .kadiv-modal-header button {
              min-height: 44px;
              touch-action: manipulation;
            }
            .kadiv-modal-summary > div {
              flex-wrap: wrap;
              gap: 4px;
            }
            .kadiv-modal-summary strong {
              overflow-wrap: anywhere;
              text-align: right;
            }
          }
          @media (max-width: 600px) {
            .kadiv-dashboard-content {
              padding: 12px !important;
              gap: 12px !important;
            }
            .kadiv-dashboard-hero {
              padding: 16px !important;
            }
            .kadiv-dashboard-hero h2 {
              font-size: 17px !important;
            }
            .kadiv-dashboard-stats {
              grid-template-columns: minmax(0, 1fr) !important;
              gap: 12px !important;
            }
            .kadiv-dashboard-table-shell {
              padding: 14px !important;
            }
            .kadiv-modal-header {
              padding: 14px !important;
              gap: 8px;
            }
            .kadiv-modal-header h3 {
              min-width: 0;
              overflow-wrap: anywhere;
            }
            .kadiv-modal-body {
              padding: 14px !important;
            }
            .kadiv-modal-actions {
              padding: 12px 14px !important;
              flex-wrap: wrap;
            }
            .kadiv-modal-actions button {
              flex: 1 1 130px;
              justify-content: center;
            }
          }
        `}
      </style>

      <div className="kadiv-dashboard-layout" style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0, boxSizing: "border-box", overflowX: "hidden" }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* AREA UTAMA */}
        <main className="main-content-kadiv" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
          <NavbarHeader 
                      breadcrumbText={
                        <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Dashboard Utama</strong></>
                      }
                      onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
                    />
          
            
          

          {/* KONTEN DASHBOARD */}
          <div className="kadiv-dashboard-content" style={{ padding: "24px 32px", width: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "20px" }}>
            
            <div className="kadiv-dashboard-hero" style={{ backgroundColor: "white", borderRadius: "10px", padding: "20px 24px", border: "1px solid #e2e8f0", textAlign: "center" }}>
              <h2 style={{ margin: "0 0 6px 0", fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Dashboard Kepala Divisi (Kadiv)</h2>
              <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Telaah hasil penilaian dari SDA, berikan catatan rekomendasi amil, dan teruskan untuk persetujuan Manager Eksekutif.</p>
            </div>
            {actionError && <Alert variant="error">{actionError}</Alert>}
            {actionSuccess && <p className="kadiv-dashboard-state" role="status" style={{ color: "#15803d" }}>{actionSuccess}</p>}
            {summaryError && <Alert variant="error">{summaryError}</Alert>}

            <div className="kadiv-dashboard-stats" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px" }}>
              <div className="kadiv-dashboard-stat" style={{ backgroundColor: "white", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", textAlign: "center" }}>
                <span style={{ fontSize: "10px", color: "#64748b", textTransform: "uppercase" }}>LAPORAN MASUK</span>
                <h3 style={{ margin: "6px 0 2px 0", fontSize: "22px", fontWeight: "bold", color: "#0f172a" }}>{summaryLoading ? "…" : assessmentSummary?.total ?? "—"}</h3>
              </div>
              <div className="kadiv-dashboard-stat" style={{ backgroundColor: "white", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", textAlign: "center" }}>
                <span style={{ fontSize: "10px", color: "#64748b", textTransform: "uppercase" }}>PERLU DIREVIEW</span>
                <h3 style={{ margin: "6px 0 2px 0", fontSize: "22px", fontWeight: "bold", color: "#c2410c" }}>{summaryLoading ? "…" : assessmentSummary?.pending ?? "—"}</h3>
              </div>
              <div className="kadiv-dashboard-stat" style={{ backgroundColor: "white", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", textAlign: "center" }}>
                <span style={{ fontSize: "10px", color: "#64748b", textTransform: "uppercase" }}>SUDAH DIREVIEW</span>
                <h3 style={{ margin: "6px 0 2px 0", fontSize: "22px", fontWeight: "bold", color: "#15803d" }}>{summaryLoading ? "…" : assessmentSummary?.reviewed ?? "—"}</h3>
              </div>
              <div className="kadiv-dashboard-stat" style={{ backgroundColor: "white", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", textAlign: "center" }}>
                <span style={{ fontSize: "10px", color: "#64748b", textTransform: "uppercase" }}>PENGAJUAN PROMOSI</span>
                <h3 style={{ margin: "6px 0 2px 0", fontSize: "22px", fontWeight: "bold", color: "#0f172a" }}>{summaryLoading ? "…" : assessmentSummary?.promotions ?? "—"}</h3>
              </div>
              <PaginationControls
                pagination={pagination}
                isLoading={isLoading}
                onPageChange={setPage}
                itemLabel="asesmen"
                ariaLabel="Navigasi halaman asesmen yang perlu direview"
              />
            </div>

            <div className="kadiv-dashboard-table-shell" style={{ backgroundColor: "white", borderRadius: "10px", padding: "20px 24px", border: "1px solid #e2e8f0", overflowX: "auto" }}>
              <h3 style={{ margin: "0 0 14px 0", fontSize: "14px", color: "#0f172a", fontWeight: "bold", textAlign: "center" }}>Assessment yang Perlu Direview</h3>
              <div className="kadiv-dashboard-table-scroll" style={{ width: "100%", overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px", textAlign: "left", minWidth: "600px" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", fontSize: "9px", fontWeight: "bold", textTransform: "uppercase" }}>
                      <th style={{ padding: "10px 12px" }}>NAMA AMIL</th>
                      <th style={{ padding: "10px 12px" }}>ID KARYAWAN</th>
                      <th style={{ padding: "10px 12px" }}>JENIS ASESMEN</th>
                      <th style={{ padding: "10px 12px" }}>TGL SUBMIT SDA</th>
                      <th style={{ padding: "10px 12px" }}>SKOR NILAI</th>
                      <th style={{ padding: "10px 12px" }}>STATUS</th>
                      <th style={{ padding: "10px 12px", textAlign: "right" }}>TINDAKAN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isLoading && <tr><td colSpan="7" style={{ padding: 14 }}>Memuat asesmen...</td></tr>}
                    {error && <tr><td colSpan="7"><Alert variant="error">{error}</Alert></td></tr>}
                    {!isLoading && !error && pendingReviews.length === 0 && <tr><td colSpan="7" style={{ padding: 14, textAlign: "center" }}>Tidak ada asesmen yang perlu direview.</td></tr>}
                    {pendingReviews.map((item) => (
                      <tr key={item.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "12px" }}>
                          <strong style={{ display: "block", color: "#0f172a" }}>{item.nama}</strong>
                          <span style={{ color: "#64748b", fontSize: "10px" }}>{item.posisi}</span>
                        </td>
                        <td style={{ padding: "12px", color: "#475569" }}>{item.uniqueId}</td>
                        <td style={{ padding: "12px", color: "#475569" }}>{item.jenis}</td>
                        <td style={{ padding: "12px", color: "#475569" }}>{item.tglSubmit}</td>
                        <td style={{ padding: "12px", fontWeight: "bold", color: "#c2410c" }}>{item.skor}</td>
                        <td style={{ padding: "12px" }}>{item.status}</td>
                        <td style={{ padding: "12px", textAlign: "right" }}>
                          <button
                            onClick={() => handleOpenModal(item)}
                            style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "6px 14px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", cursor: "pointer", whiteSpace: "nowrap" }}
                          >
                            Lihat Review →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        </main>

        {/* MODAL REVIEW KADIV */}
        {isModalOpen && selectedAmil && (
          <div className="kadiv-modal-overlay" style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.6)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000, padding: "16px" }}>
            <div className="kadiv-modal" style={{ backgroundColor: "white", borderRadius: "16px", width: "100%", maxWidth: "580px", maxHeight: "90vh", display: "flex", flexDirection: "column", boxShadow: "0 20px 25px -5px rgba(0,0,0,0.15)", boxSizing: "border-box", overflow: "hidden" }}>
              
              <div className="kadiv-modal-header" style={{ padding: "16px 20px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "white" }}>
                <h3 style={{ margin: 0, fontSize: "14px", color: "#0f172a", fontWeight: "bold" }}>Review Penilaian Kepala Divisi (Kadiv)</h3>
                <button disabled={isSubmitting} onClick={handleCloseModal} style={{ background: "none", border: "none", fontSize: "16px", cursor: isSubmitting ? "wait" : "pointer", color: "#64748b" }}>✕</button>
              </div>

              <div className="kadiv-modal-body" style={{ padding: "20px", overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: "16px", fontSize: "11px", backgroundColor: "white" }}>
                <div style={{ backgroundColor: "#fff7ed", border: "1px solid #fdba74", padding: "12px", borderRadius: "8px", color: "#9a3412", lineHeight: "1.5" }}>
                  <strong>Catatan Keamanan Peran:</strong> Kadiv bertindak sebagai penelaah rekomendasi. Nilai angka indikator yang diberikan SDA bersifat <i>read-only</i> dan tidak dapat diubah oleh Kadiv.
                </div>

                <div className="kadiv-modal-summary" style={{ backgroundColor: "white", border: "1px solid #e2e8f0", padding: "12px", borderRadius: "8px", display: "flex", flexDirection: "column", gap: "6px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "#64748b" }}>Amil yang Dinilai:</span>
                    <strong style={{ color: "#0f172a" }}>{selectedAmil.nama} ({selectedAmil.uniqueId})</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "#64748b" }}>Skor Resmi (persentase berbobot):</span>
                    <strong style={{ color: "#c2410c" }}>{selectedAmil.skor}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "#64748b" }}>Kehadiran Absensi:</span>
                    <strong style={{ color: "#15803d" }}>{selectedAmil.kehadiran || "—"}</strong>
                  </div>
                </div>

                <AssessmentAnswersView key={selectedAmil.id} assessmentId={selectedAmil.id} />

                {actionError && <Alert variant="error">{actionError}</Alert>}
                <form onSubmit={handleSubmitReview} id="review-form" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "6px", textTransform: "uppercase", fontSize: "10px" }}>TINDAKAN REVIEW KADIV *</label>
                    <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
                      <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer", border: tindakan === "Setuju & Teruskan ke Manager" ? "1px solid #16a34a" : "1px solid #cbd5e1", padding: "8px 12px", borderRadius: "8px", flex: 1, minWidth: "200px", backgroundColor: tindakan === "Setuju & Teruskan ke Manager" ? "#f0fdf4" : "white" }}>
                        <input type="radio" name="tindakan" value="Setuju & Teruskan ke Manager" checked={tindakan === "Setuju & Teruskan ke Manager"} onChange={(e) => setTindakan(e.target.value)} />
                        <span style={{ fontWeight: tindakan === "Setuju & Teruskan ke Manager" ? "bold" : "normal", color: "#000000" }}>Setujui &amp; Teruskan ke Manager</span>
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer", border: tindakan === "Minta Review ke SDA" ? "1px solid #16a34a" : "1px solid #cbd5e1", padding: "8px 12px", borderRadius: "8px", flex: 1, minWidth: "200px", backgroundColor: tindakan === "Minta Review ke SDA" ? "#f0fdf4" : "white" }}>
                        <input type="radio" name="tindakan" value="Minta Review ke SDA" checked={tindakan === "Minta Review ke SDA"} onChange={(e) => setTindakan(e.target.value)} />
                        <span style={{ fontWeight: tindakan === "Minta Review ke SDA" ? "bold" : "normal", color: "#000000" }}>Minta Revisi ke SDA</span>
                      </label>
                    </div>
                  </div>

                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", textTransform: "uppercase", fontSize: "10px" }}>KOMENTAR REVIEW KADIV *</label>
                    <textarea rows="3" placeholder="Berikan analisis kelayakan, pandangan atas etos kerja amil, atau catatan yang perlu diperbaiki..." value={komentar} onChange={(e) => setKomentar(e.target.value)} required style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit", backgroundColor: "white", color:"#000000" }} />
                  </div>

                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", textTransform: "uppercase", fontSize: "10px" }}>CATATAN REKOMENDASI INTERNAL (OPSIONAL)</label>
                    <input type="text" placeholder="Catatan penugasan khusus, rekomendasi penempatan divisi..." value={catatanInternal} onChange={(e) => setCatatanInternal(e.target.value)} style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", boxSizing: "border-box", backgroundColor: "white", color:"#000000" }} />
                  </div>
                </form>
              </div>

              <div className="kadiv-modal-actions" style={{ padding: "14px 20px", borderTop: "1px solid #e2e8f0", display: "flex", justifyContent: "flex-end", gap: "8px", backgroundColor: "white" }}>
                <button disabled={isSubmitting} type="button" onClick={handleCloseModal} style={{ backgroundColor: "white", border: "1px solid #cbd5e1", padding: "7px 14px", borderRadius: "6px", fontSize: "11px", cursor: isSubmitting ? "wait" : "pointer", color: "#475569" }}>Batal</button>
                <button disabled={isSubmitting} aria-busy={isSubmitting} type="submit" form="review-form" style={{ backgroundColor: "#15803d", color: "white", border: "none", padding: "7px 16px", borderRadius: "6px", fontWeight: "bold", fontSize: "11px", cursor: isSubmitting ? "wait" : "pointer" }}>
                  {isSubmitting ? "Mengirim review..." : tindakan === "Setuju & Teruskan ke Manager" ? "Lanjutkan ke Manager →" : "Minta Revisi ke SDA →"}
                </button>
              </div>

            </div>
          </div>
        )}

      </div>
    </>
  );
}