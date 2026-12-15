import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import useApiList, { fetchAssessmentSummary, normalizeAssessmentRecord } from "../../services/useApiList";
import { assessmentService, getApiErrorMessage } from "../../services/api";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";
import Alert from "../../components/Alert";

export default function ReviewPenilaianKadiv() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const [summary, setSummary] = useState({ loaded: false, error: "", total: 0, pending: 0, reviewed: 0, promotions: 0 });
  const pendingQuery = useApiList(assessmentService.list, { status: "REVIEW_KADIV", per_page: 15 }, normalizeAssessmentRecord);
  const pendingReviews = pendingQuery.data;

  useEffect(() => {
    let active = true;
    fetchAssessmentSummary(assessmentService.summary)
      .then((counts) => {
        if (active) {
          setSummary({
            loaded: true,
            error: "",
            total: counts.total,
            pending: counts.byStatus("REVIEW_KADIV"),
            reviewed: ["REVIEW_MANAGER", "PERLU_REVISI", "DISETUJUI", "DITOLAK", "SELESAI"]
              .reduce((sum, status) => sum + counts.byStatus(status), 0),
            promotions: counts.byType("PROMOSI_KADIV"),
          });
        }
      })
      .catch((requestError) => {
        if (active) setSummary((current) => ({ ...current, loaded: true, error: getApiErrorMessage(requestError, "Gagal memuat ringkasan asesmen.") }));
      });
    return () => { active = false; };
  }, []);

  const shown = (value) => (summary.loaded && !summary.error ? value : "—");

  return (
    <>
      <style>
        {`
          .main-content-reviewkadiv {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          @media (max-width: 1024px) {
            .main-content-reviewkadiv {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0, boxSizing: "border-box", overflowX: "hidden" }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="main-content-reviewkadiv" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
         <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; Kadiv &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Review Penilaian</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />


          <div style={{ padding: "16px 24px", width: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "14px" }}>
            
            <div style={{ backgroundColor: "white", borderRadius: "8px", padding: "14px 20px", border: "1px solid #e2e8f0", textAlign: "center" }}>
              <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Review Penilaian</h2>
              <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Telaah hasil penilaian dari SDA, berikan catatan rekomendasi amil, dan teruskan untuk persetujuan Manager Eksekutif.</p>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px" }}>
              <div style={{ backgroundColor: "white", padding: "12px 16px", borderRadius: "8px", border: "1px solid #e2e8f0", position: "relative" }}>
                <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Laporan Masuk</span>
                <h3 style={{ margin: "6px 0 2px 0", fontSize: "20px", fontWeight: "bold", color: "#0f172a" }}>{shown(summary.total)}</h3>
                <span style={{ fontSize: "9px", color: "#94a3b8" }}>Total berkas diajukan SDA</span>
              </div>

              <div style={{ backgroundColor: "white", padding: "12px 16px", borderRadius: "8px", border: "1px solid #ffedd5", position: "relative" }}>
                <span style={{ fontSize: "10px", color: "#c2410c", fontWeight: "bold" }}>Perlu Direview</span>
                <h3 style={{ margin: "6px 0 2px 0", fontSize: "20px", fontWeight: "bold", color: "#ea580c" }}>{shown(summary.pending)}</h3>
                <span style={{ fontSize: "9px", color: "#ea580c" }}>Menunggu tindakan Anda</span>
              </div>

              <div style={{ backgroundColor: "white", padding: "12px 16px", borderRadius: "8px", border: "1px solid #e2e8f0", position: "relative" }}>
                <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Sudah Direview</span>
                <h3 style={{ margin: "6px 0 2px 0", fontSize: "20px", fontWeight: "bold", color: "#16a34a" }}>{shown(summary.reviewed)}</h3>
                <span style={{ fontSize: "9px", color: "#94a3b8" }}>Diteruskan ke tahap lanjut</span>
              </div>

              <div style={{ backgroundColor: "white", padding: "12px 16px", borderRadius: "8px", border: "1px solid #e2e8f0", position: "relative" }}>
                <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Pengajuan Promosi</span>
                <h3 style={{ margin: "6px 0 2px 0", fontSize: "20px", fontWeight: "bold", color: "#9333ea" }}>{shown(summary.promotions)}</h3>
                <span style={{ fontSize: "9px", color: "#94a3b8" }}>Kandidat promosi amil</span>
              </div>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "8px", padding: "18px 20px", border: "1px solid #e2e8f0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "8px" }}>
                <div>
                  <h3 style={{ margin: "0 0 2px 0", fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>Assessment yang Perlu Direview</h3>
                  <p style={{ margin: 0, fontSize: "10px", color: "#64748b" }}>Silakan periksa indikator, absensi, dan wawancara untuk memberikan review telaah</p>
                </div>
                <span style={{ backgroundColor: "#ffedd5", color: "#c2410c", padding: "2px 8px", borderRadius: "10px", fontSize: "10px", fontWeight: "bold" }}>{pendingReviews.length} Berkas</span>
              </div>

              {summary.error || pendingQuery.error ? (
                <Alert variant="error">{summary.error || String(pendingQuery.error)}</Alert>
              ) : pendingReviews.length > 0 ? (
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px" }}>
                  <thead>
                    <tr style={{ textAlign: "left", color: "#64748b" }}>
                      <th style={{ padding: "8px" }}>NAMA</th><th style={{ padding: "8px" }}>ID KARYAWAN</th><th style={{ padding: "8px" }}>JENIS ASESMEN</th><th style={{ padding: "8px" }}>TGL SUBMIT SDA</th><th style={{ padding: "8px" }}>SKOR</th><th style={{ padding: "8px", textAlign: "right" }}>TINDAKAN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingReviews.map((item) => (
                      <tr key={item.id} style={{ borderTop: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "10px 8px" }}><strong style={{ color: "#0f172a" }}>{item.nama}</strong></td>
                        <td style={{ padding: "10px 8px", color: "#475569" }}>{item.uniqueId}</td>
                        <td style={{ padding: "10px 8px", color: "#475569" }}>{item.jenis}</td>
                        <td style={{ padding: "10px 8px", color: "#475569" }}>{item.tglSubmit}</td>
                        <td style={{ padding: "10px 8px", fontWeight: "bold", color: "#c2410c" }}>{item.skor}</td>
                        <td style={{ padding: "10px 8px", textAlign: "right" }}>
                          <button type="button" onClick={() => navigate("/kadiv/dashboard", { state: { openAssessmentId: item.id } })} style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "6px 14px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", cursor: "pointer" }}>Buka Review →</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "28px 16px", textAlign: "center" }}>
                <div style={{ backgroundColor: "#f0fdf4", border: "2px solid #bbf7d0", color: "#16a34a", width: "38px", height: "38px", borderRadius: "50%", display: "flex", justifyContent: "center", alignItems: "center", fontSize: "16px", fontWeight: "bold", marginBottom: "12px" }}>
                  ✓
                </div>
                <h4 style={{ margin: "0 0 4px 0", fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>
                  Tidak ada penilaian yang menunggu review saat ini
                </h4>
                <p style={{ margin: 0, fontSize: "10px", color: "#64748b", maxWidth: "440px" }}>
                  Semua berkas yang diajukan SDA telah Anda review atau belum ada pengajuan baru.
                </p>
              </div>
              )}
            </div>

          </div>
        </main>

      </div>
    </>
  );
}