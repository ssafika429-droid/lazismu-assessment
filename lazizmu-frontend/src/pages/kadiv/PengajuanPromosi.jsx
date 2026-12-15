import { useState } from "react";
import { useNavigate } from "react-router-dom";
import useApiList, { normalizeAssessmentRecord } from "../../services/useApiList";
import { assessmentService } from "../../services/api";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";
import Alert from "../../components/Alert";

export default function PengajuanPromosiKadiv() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { data: daftarPromosi, isLoading, error } = useApiList(
    assessmentService.list,
    { assessment_type: "PROMOSI_KADIV" },
    normalizeAssessmentRecord,
  );

  return (
    <>
      <style>
        {`
          .main-content-pengajuan {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          @media (max-width: 1024px) {
            .main-content-pengajuan {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", boxSizing: "border-box", overflowX: "hidden" }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="main-content-pengajuan" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Dashboard Utama</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />


          <div style={{ padding: "24px", width: "100%", boxSizing: "border-box" }}>
            
            <div style={{ backgroundColor: "white", borderRadius: "12px", padding: "20px", border: "1px solid #e2e8f0", marginBottom: "20px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
              <div style={{ textAlign: "center", flex: 1 }}>
                <h2 style={{ 
                  margin: "0 0 6px 0", 
                  fontSize: "18px", 
                  color: "#0f172a", 
                  fontWeight: "bold", 
                  fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
                  letterSpacing: "normal"}}>Usulan Promosi Amil Divisi</h2>
                <p style={{ margin: "4px 0 0 0", color: "#64748b", fontSize: "12px" }}>Kelola dan ajukan rekomendasi kenaikan jabatan staf di bawah divisi Anda.</p>
              </div>
              <button type="button" disabled title="Endpoint pembuatan usulan promosi perlu dikonfirmasi backend." style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "8px 16px", borderRadius: "6px", fontWeight: "bold", fontSize: "12px", cursor: "not-allowed", opacity: 0.65 }}>
                + Buat Usulan Promosi
              </button>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "12px", border: "1px solid #e2e8f0", padding: "20px", overflowX: "auto" }}>
              <div style={{ width: "100%", overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "12px", minWidth: "650px" }}>
                  <thead>
                    <tr style={{ color: "#64748b", borderBottom: "1px solid #e2e8f0", textTransform: "uppercase", fontSize: "10px" }}>
                      <th style={{ padding: "10px" }}>ID Pengajuan</th>
                      <th style={{ padding: "10px" }}>Nama Amil</th>
                      <th style={{ padding: "10px" }}>Jabatan Asal</th>
                      <th style={{ padding: "10px" }}>Target Jabatan</th>
                      <th style={{ padding: "10px" }}>Skor Kinerja</th>
                      <th style={{ padding: "10px" }}>Status</th>
                      <th style={{ padding: "10px", textAlign: "right" }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isLoading && <tr><td colSpan="7" style={{ padding: 12 }}>Memuat usulan promosi...</td></tr>}
                    {error && <tr><td colSpan="7"><Alert variant="error">{error}</Alert></td></tr>}
                    {!isLoading && !error && daftarPromosi.length === 0 && <tr><td colSpan="7" style={{ padding: 12, textAlign: "center" }}>Tidak ada usulan promosi.</td></tr>}
                    {daftarPromosi.map((item) => (
                      <tr key={item.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "12px", color: "#64748b", fontWeight: "bold" }}>{item.id}</td>
                        <td style={{ padding: "12px", fontWeight: "bold", color: "#0f172a" }}>{item.nama}</td>
                        <td style={{ padding: "12px", color: "#475569" }}>{item.posisiLama}</td>
                        <td style={{ padding: "12px", color: "#2563eb", fontWeight: "bold" }}>{item.posisiBaru}</td>
                        <td style={{ padding: "12px", fontWeight: "bold", color: "#16a34a" }}>{item.skor}</td>
                        <td style={{ padding: "12px" }}>
                          <span style={{ backgroundColor: "#d4edda", color: "#155724", padding: "4px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", whiteSpace: "nowrap" }}>
                            {item.status}
                          </span>
                        </td>
                        <td style={{ padding: "12px", textAlign: "right" }}>
                          <button onClick={() => navigate("/detail-asesmen", { state: { amil: item, from: "/kadiv/pengajuan-promosi" } })} style={{ backgroundColor: "#0b1329", color: "white", border: "none", padding: "6px 12px", borderRadius: "6px", fontSize: "11px", cursor: "pointer", fontWeight: "bold" }}>
                            Detail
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
      </div>
    </>
  );
}