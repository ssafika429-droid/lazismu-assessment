import { useState } from "react";
import useApiList, { normalizeAssessmentReportRecord } from "../../services/useApiList";
import { reportService } from "../../services/api";
import { useNavigate } from "react-router-dom";
import SidebarManager from "./SidebarManager";
import NavbarHeader from "../../layouts/NavbarHeader";
import PaginationControls from "../../components/PaginationControls";
import "../../styles/global.css";
import Alert from "../../components/Alert";

export default function PengajuanPromosiManager() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [page, setPage] = useState(1);

  const {
    data: dataPengajuanPromosi,
    pagination,
    isLoading: dataPengajuanPromosiLoading,
    error: dataPengajuanPromosiError,
  } = useApiList(
    reportService.list,
    { assessment_type_code: "PROMOSI_KADIV", page, per_page: 15 },
    normalizeAssessmentReportRecord,
  );

  return (
    <>
      <style>
        {`
          .main-content-promosi-manager {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          @media (max-width: 1024px) {
            .main-content-promosi-manager {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0, boxSizing: "border-box", overflowX: "hidden" }}>
        
        <SidebarManager isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="main-content-promosi-manager" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Dashboard Utama</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />


          <div style={{ padding: "20px 24px", width: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "16px", flex: 1 }}>
            
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0" }}>
              <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Pengajuan Promosi Kepala Divisi (Kadiv)</h2>
              <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Daftar pengajuan promosi Kepala Divisi yang telah direview oleh Kadiv dan menunggu keputusan akhir dari Manager Eksekutif.</p>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "16px 20px", border: "1px solid #e2e8f0" }}>
              <span style={{ fontSize: "10px", fontWeight: "bold", color: "#64748b", textTransform: "uppercase", display: "block", marginBottom: "12px" }}>SIKLUS PROMOSI JABATAN:</span>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px" }}>
                <div style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", padding: "10px 12px", borderRadius: "8px" }}>
                  <strong style={{ fontSize: "10px", color: "#0f172a", display: "block", marginBottom: "2px" }}>1. SDA Menilai</strong>
                  <span style={{ fontSize: "9px", color: "#64748b" }}>Pengukuran kompetensi, absensi, &amp; loyalitas AIK</span>
                </div>
                <div style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", padding: "10px 12px", borderRadius: "8px" }}>
                  <strong style={{ fontSize: "10px", color: "#0f172a", display: "block", marginBottom: "2px" }}>2. Kadiv Review</strong>
                  <span style={{ fontSize: "9px", color: "#64748b" }}>Rekomendasi kesiapan manajerial &amp; kepemimpinan</span>
                </div>
                <div style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", padding: "10px 12px", borderRadius: "8px" }}>
                  <strong style={{ fontSize: "10px", color: "#0f172a", display: "block", marginBottom: "2px" }}>3. Manager Approval</strong>
                  <span style={{ fontSize: "9px", color: "#64748b" }}>Fit &amp; proper test serta persetujuan direksi</span>
                </div>
                <div style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", padding: "10px 12px", borderRadius: "8px" }}>
                  <strong style={{ fontSize: "10px", color: "#0f172a", display: "block", marginBottom: "2px" }}>4. SK &amp; Pelantikan</strong>
                  <span style={{ fontSize: "9px", color: "#64748b" }}>Penerbitan SK resmi Kepala Divisi Lazismu</span>
                </div>
              </div>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "16px", border: "1px solid #e2e8f0", overflowX: "auto" }}>
              <div style={{ width: "100%", overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px", textAlign: "left", minWidth: "750px" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", fontSize: "9px", fontWeight: "bold", textTransform: "uppercase" }}>
                      <th style={{ padding: "10px 8px" }}>Kandidat Amil</th>
                      <th style={{ padding: "10px 8px" }}>Unique ID</th>
                      <th style={{ padding: "10px 8px" }}>Posisi Saat Ini</th>
                      <th style={{ padding: "10px 8px" }}>Jabatan Tujuan</th>
                      <th style={{ padding: "10px 8px" }}>Divisi</th>
                      <th style={{ padding: "10px 8px" }}>Tgl Pengajuan</th>
                      <th style={{ padding: "10px 8px" }}>Review Kadiv</th>
                      <th style={{ padding: "10px 8px" }}>Approval Manager</th>
                      <th style={{ padding: "10px 8px" }}>Status Alur</th>
                      <th style={{ padding: "10px 8px", textAlign: "right" }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataPengajuanPromosiLoading && <tr><td colSpan="10" style={{ padding: 14 }}>Memuat pengajuan promosi...</td></tr>}
                    {dataPengajuanPromosiError && <tr><td colSpan="10"><Alert variant="error">{dataPengajuanPromosiError}</Alert></td></tr>}
                    {!dataPengajuanPromosiLoading && !dataPengajuanPromosiError && dataPengajuanPromosi.length === 0 && <tr><td colSpan="10" style={{ padding: 14, textAlign: "center" }}>Tidak ada pengajuan promosi.</td></tr>}
                    {dataPengajuanPromosi.map((item) => (
                      <tr key={item.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "12px 8px" }}><strong style={{ display: "block", color: "#0f172a" }}>{item.nama}</strong></td>
                        <td style={{ padding: "12px 8px", color: "#c2410c", fontWeight: "bold" }}>{item.uniqueId}</td>
                        <td style={{ padding: "12px 8px", color: "#475569" }}>{item.posisiLama}</td>
                        <td style={{ padding: "12px 8px", color: "#2563eb", fontWeight: "bold" }}>{item.posisiBaru || "Belum diisi"}</td>
                        <td style={{ padding: "12px 8px", color: "#475569" }}>{item.divisi}</td>
                        <td style={{ padding: "12px 8px", color: "#475569" }}>{item.tglSubmit}</td>
                        <td style={{ padding: "12px 8px", fontWeight: "bold", color: "#2563eb" }}>{item.review_status || "—"}</td>
                        <td style={{ padding: "12px 8px", fontWeight: "bold", color: "#2563eb" }}>{item.approval_status || "—"}</td>
                        <td style={{ padding: "12px 8px" }}>{item.status || "—"}</td>
                        <td style={{ padding: "12px 8px", textAlign: "right" }}>
                          <button
                            onClick={() => navigate("/detail-asesmen", { state: { amil: item, from: "/manager/promosi" } })}
                            style={{ backgroundColor: "#f8fafc", color: "#0f172a", border: "1px solid #cbd5e1", padding: "5px 12px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "4px", whiteSpace: "nowrap" }}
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
              isLoading={dataPengajuanPromosiLoading}
              onPageChange={setPage}
              itemLabel="pengajuan promosi"
            />

          </div>

          <footer style={{ textAlign: "center", padding: "16px", fontSize: "10px", color: "#94a3b8", borderTop: "1px solid #e2e8f0", marginTop: "auto" }}>
            Sistem Penilaian dan Asesmen Karyawan Lazismu &copy; 2026 &bull; Lembaga Amil Zakat Infaq dan Shadaqah Muhammadiyah
          </footer>
        </main>

      </div>
    </>
  );
}