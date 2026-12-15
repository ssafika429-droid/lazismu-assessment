import { useState } from "react";
import useApiList, { normalizeAssessmentReportRecord } from "../../services/useApiList";
import { reportService } from "../../services/api";
import { useNavigate } from "react-router-dom";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import PaginationControls from "../../components/PaginationControls";
import "../../styles/global.css";
import Alert from "../../components/Alert";

export default function PengajuanPromosi() {
  const navigate = useNavigate();

  // STATE WAJIB UNTUK TOMBOL GARIS TIGA (HAMBURGER)
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [page, setPage] = useState(1);

  const { data: dataPromosi, pagination, isLoading: dataPromosiLoading, error: dataPromosiError } = useApiList(
    reportService.list,
    { assessment_type_code: "PROMOSI_KADIV", page, per_page: 15 },
    normalizeAssessmentReportRecord,
  );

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
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0 }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* AREA UTAMA MEMENUHI KANAN */}
        <main className="main-content-area" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
          {/* TOP HEADER */}
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Pengajuan Promosi Kadiv</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />

          {/* CONTAINER KONTEN UTAMA FULL WIDTH */}
          <div style={{ padding: "24px 32px", width: "100%", boxSizing: "border-box" }}>
            {dataPromosiLoading && <p role="status">Memuat pengajuan promosi...</p>}
            {dataPromosiError && <Alert variant="error">{dataPromosiError}</Alert>}
            
           {/* HEADER BANNER */}
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "20px 24px", border: "1px solid #e2e8f0", marginBottom: "16px", display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", boxSizing: "border-box" }}>
              
              {/* Spacer kosong di kiri agar teks benar-benar di tengah */}
              <div style={{ width: "160px" }}></div>

              {/* Bagian Teks di Tengah */}
              <div style={{ textAlign: "center", flex: 1 }}>
                <h1 style={{ 
                  margin: "0 0 6px 0", 
                  fontSize: "18px", 
                  color: "#0f172a", 
                  fontWeight: "bold", 
                  fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
                  letterSpacing: "normal"
                }}>
                  Pengajuan Promosi Kepala Divisi (Kadiv)
                </h1>
                <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>
                  Alur karir amil persyarikatan menuju posisi pimpinan divisi Lazismu
                </p>
              </div>

              {/* Tombol Ungu di Kanan */}
              <div style={{ display: "flex", justifyContent: "flex-end", width: "160px" }}>
                <button 
                  onClick={() => navigate("/formulir-asesmen")} 
                  style={{ 
                    backgroundColor: "#7c3aed", 
                    color: "white", 
                    border: "none", 
                    padding: "8px 16px", 
                    borderRadius: "6px", 
                    fontSize: "11px", 
                    fontWeight: "bold", 
                    cursor: "pointer", 
                    display: "flex", 
                    alignItems: "center", 
                    gap: "6px",
                    whiteSpace: "nowrap" 
                  }}
                >
                  ⊕ Ajukan Promosi Amil
                </button>
              </div>

            </div>

            {/* SIKLUS PROMOSI CARD */}
            <div style={{ backgroundColor: "#faf5ff", border: "1px solid #f3e8ff", borderRadius: "10px", padding: "16px 20px", marginBottom: "16px", width: "100%", boxSizing: "border-box" }}>
              <div style={{ fontSize: "10px", fontWeight: "bold", color: "#7e22ce", textAlign: "center", marginBottom: "12px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                SIKLUS PROMOSI JABATAN
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px" }}>
                <div style={{ backgroundColor: "white", borderRadius: "8px", padding: "12px", border: "1px solid #e9d5ff", textAlign: "center" }}>
                  <div style={{ fontWeight: "bold", color: "#0f172a", fontSize: "11px", marginBottom: "4px" }}>1. SDA Menilai:</div>
                  <div style={{ color: "#64748b", fontSize: "10px" }}>Pengukuran kompetensi, absensi, &amp; loyalitas AIK</div>
                </div>
                <div style={{ backgroundColor: "white", borderRadius: "8px", padding: "12px", border: "1px solid #e9d5ff", textAlign: "center" }}>
                  <div style={{ fontWeight: "bold", color: "#0f172a", fontSize: "11px", marginBottom: "4px" }}>2. Kadiv Review:</div>
                  <div style={{ color: "#64748b", fontSize: "10px" }}>Rekomendasi kesiapan manajerial &amp; kepemimpinan</div>
                </div>
                <div style={{ backgroundColor: "white", borderRadius: "8px", padding: "12px", border: "1px solid #e9d5ff", textAlign: "center" }}>
                  <div style={{ fontWeight: "bold", color: "#0f172a", fontSize: "11px", marginBottom: "4px" }}>3. Manager Approval:</div>
                  <div style={{ color: "#64748b", fontSize: "10px" }}>Fit &amp; proper test serta persetujuan direksi</div>
                </div>
                <div style={{ backgroundColor: "white", borderRadius: "8px", padding: "12px", border: "1px solid #e9d5ff", textAlign: "center" }}>
                  <div style={{ fontWeight: "bold", color: "#0f172a", fontSize: "11px", marginBottom: "4px" }}>4. SK &amp; Pelantikan:</div>
                  <div style={{ color: "#64748b", fontSize: "10px" }}>Penerbitan SK resmi Kepala Divisi Lazismu</div>
                </div>
              </div>
            </div>

            {/* TABEL DATA PROMOSI */}
            <div style={{ backgroundColor: "white", borderRadius: "10px", border: "1px solid #e2e8f0", overflow: "hidden", width: "100%" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px", textAlign: "left" }}>
                <thead>
                  <tr style={{ background: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", fontSize: "9px", fontWeight: "bold" }}>
                    <th style={{ padding: "10px 16px" }}>KANDIDAT AMIL</th>
                    <th style={{ padding: "10px 16px" }}>UNIQUE ID</th>
                    <th style={{ padding: "10px 16px" }}>POSISI SAAT INI</th>
                    <th style={{ padding: "10px 16px" }}>DIVISI</th>
                    <th style={{ padding: "10px 16px" }}>TGL PENGAJUAN</th>
                    <th style={{ padding: "10px 16px" }}>REVIEW KADIV</th>
                    <th style={{ padding: "10px 16px" }}>APPROVAL MANAGER</th>
                    <th style={{ padding: "10px 16px" }}>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {dataPromosi.map((item) => (
                    <tr key={item.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "12px 16px", fontWeight: "bold", color: "#0f172a" }}>{item.nama}</td>
                      <td style={{ padding: "12px 16px", color: "#dc2626", fontWeight: "bold" }}>{item.uniqueId}</td>
                      <td style={{ padding: "12px 16px", color: "#334155" }}>{item.posisiSaatIni}</td>
                      <td style={{ padding: "12px 16px", color: "#334155" }}>{item.divisi}</td>
                      <td style={{ padding: "12px 16px", color: "#334155" }}>{item.tglPengajuan}</td>
                      <td style={{ padding: "12px 16px", fontWeight: "bold", color: "#16a34a" }}>{item.reviewKadiv}</td>
                      <td style={{ padding: "12px 16px", fontWeight: "bold", color: "#2563eb" }}>{item.approvalManager}</td>
                      <td style={{ padding: "12px 16px" }}>
                        <span style={{ border: "1px solid #bbf7d0", backgroundColor: "#f0fdf4", color: "#16a34a", padding: "3px 10px", borderRadius: "10px", fontWeight: "bold", fontSize: "10px", display: "inline-block" }}>
                          ● {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationControls
              pagination={pagination}
              isLoading={dataPromosiLoading}
              onPageChange={setPage}
              itemLabel="pengajuan promosi"
            />

          </div>
        </main>
      </div>
    </>
  );
}