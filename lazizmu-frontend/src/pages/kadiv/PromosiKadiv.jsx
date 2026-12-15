import { useState } from "react";
import { useNavigate } from "react-router-dom";
import useApiList, { normalizeAssessmentReportRecord } from "../../services/useApiList";
import { reportService } from "../../services/api";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import PaginationControls from "../../components/PaginationControls";
import "../../styles/global.css";
import Alert from "../../components/Alert";

export default function PromosiKadiv() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [page, setPage] = useState(1);
  const { data: promotionRecords, pagination, isLoading, error } = useApiList(
    reportService.list,
    { assessment_type_code: "PROMOSI_KADIV", page, per_page: 15 },
    normalizeAssessmentReportRecord,
  );

  return (
    <>
      <style>
        {`
          .main-content-promosikadiv {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          @media (max-width: 1024px) {
            .main-content-promosikadiv {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0, boxSizing: "border-box", overflowX: "hidden" }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="main-content-promosikadiv" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Dashboard Utama</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />


          <div style={{ padding: "24px 32px", width: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "20px" }}>
            
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "20px 24px", border: "1px solid #e2e8f0", display: "flex", alignItems: "center", gap: "14px" }}>
             
              <div>
                <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Pengajuan Promosi Kepala Divisi (Kadiv)</h2>
                <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Alur karir amil persyarikatan menuju posisi pimpinan divisi Lazismu</p>
              </div>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "20px 24px", border: "1px solid #e2e8f0" }}>
              <span style={{ fontSize: "10px", fontWeight: "bold", color: "#64748b", textTransform: "uppercase", display: "block", marginBottom: "12px" }}>SIKLUS PROMOSI JABATAN:</span>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px" }}>
                
                <div style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", padding: "12px", borderRadius: "8px" }}>
                  <span style={{ fontSize: "10px", fontWeight: "bold", color: "#0f172a", display: "block", marginBottom: "4px" }}>1. SDA Menilai:</span>
                  <span style={{ fontSize: "10px", color: "#64748b" }}>Pengukuran kompetensi, absensi, &amp; loyalitas AIK</span>
                </div>

                <div style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", padding: "12px", borderRadius: "8px" }}>
                  <span style={{ fontSize: "10px", fontWeight: "bold", color: "#0f172a", display: "block", marginBottom: "4px" }}>2. Kadiv Review:</span>
                  <span style={{ fontSize: "10px", color: "#64748b" }}>Rekomendasi kesiapan manajerial &amp; kepemimpinan</span>
                </div>

                <div style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", padding: "12px", borderRadius: "8px" }}>
                  <span style={{ fontSize: "10px", fontWeight: "bold", color: "#0f172a", display: "block", marginBottom: "4px" }}>3. Manager Approval:</span>
                  <span style={{ fontSize: "10px", color: "#64748b" }}>Fit &amp; proper test serta persetujuan direksi</span>
                </div>

                <div style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", padding: "12px", borderRadius: "8px" }}>
                  <span style={{ fontSize: "10px", fontWeight: "bold", color: "#0f172a", display: "block", marginBottom: "4px" }}>4. SK &amp; Pelantikan:</span>
                  <span style={{ fontSize: "10px", color: "#64748b" }}>Penerbitan SK resmi Kepala Divisi Lazismu</span>
                </div>

              </div>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "20px 24px", border: "1px solid #e2e8f0", overflowX: "auto" }}>
              <div style={{ width: "100%", overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px", textAlign: "left", minWidth: "750px" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", fontSize: "9px", fontWeight: "bold", textTransform: "uppercase" }}>
                      <th style={{ padding: "10px 12px" }}>Kandidat Amil</th>
                      <th style={{ padding: "10px 12px" }}>Unique ID</th>
                      <th style={{ padding: "10px 12px" }}>Posisi Saat Ini</th>
                      <th style={{ padding: "10px 12px" }}>Jabatan Tujuan</th>
                      <th style={{ padding: "10px 12px" }}>Divisi</th>
                      <th style={{ padding: "10px 12px" }}>Tgl Pengajuan</th>
                      <th style={{ padding: "10px 12px" }}>Review Kadiv</th>
                      <th style={{ padding: "10px 12px" }}>Approval Manager</th>
                      <th style={{ padding: "10px 12px" }}>Status Alur</th>
                      <th style={{ padding: "10px 12px", textAlign: "right" }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isLoading && <tr><td colSpan="10" style={{ padding: 14 }}>Memuat data promosi...</td></tr>}
                    {error && <tr><td colSpan="10"><Alert variant="error">{error}</Alert></td></tr>}
                    {!isLoading && !error && promotionRecords.length === 0 && <tr><td colSpan="10" style={{ padding: 14, textAlign: "center" }}>Tidak ada data promosi.</td></tr>}
                    {promotionRecords.map((item) => (
                      <tr key={item.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "12px" }}><strong style={{ display: "block", color: "#0f172a" }}>{item.nama}</strong></td>
                        <td style={{ padding: "12px", color: "#c2410c", fontWeight: "bold" }}>{item.uniqueId}</td>
                        <td style={{ padding: "12px", color: "#334155" }}>{item.posisiLama}</td>
                        <td style={{ padding: "12px", color: "#2563eb", fontWeight: "bold" }}>{item.posisiBaru || "Belum diisi"}</td>
                        <td style={{ padding: "12px", color: "#334155" }}>{item.divisi}</td>
                        <td style={{ padding: "12px", color: "#475569" }}>{item.tglSubmit}</td>
                        <td style={{ padding: "12px", color: "#16a34a", fontWeight: "bold" }}>{item.review_status || "—"}</td>
                        <td style={{ padding: "12px", color: "#2563eb", fontWeight: "bold" }}>{item.approval_status || "—"}</td>
                        <td style={{ padding: "12px" }}>{item.status || "—"}</td>
                        <td style={{ padding: "12px", textAlign: "right" }}>
                          <button
                            onClick={() => navigate("/detail-asesmen", { state: { amil: item, from: "/kadiv/promosi" } })}
                            style={{ backgroundColor: "white", border: "1px solid #cbd5e1", padding: "6px 12px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", cursor: "pointer", color: "#334155", whiteSpace: "nowrap" }}
                          >
                            Buka Detail →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <PaginationControls
              pagination={pagination}
              isLoading={isLoading}
              onPageChange={setPage}
              itemLabel="asesmen promosi"
            />

          </div>
        </main>

      </div>
    </>
  );
}