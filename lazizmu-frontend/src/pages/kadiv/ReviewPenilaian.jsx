import { useState } from "react";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";

export default function ReviewPenilaianKadiv() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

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
                <h3 style={{ margin: "6px 0 2px 0", fontSize: "20px", fontWeight: "bold", color: "#0f172a" }}>4</h3>
                <span style={{ fontSize: "9px", color: "#94a3b8" }}>Total berkas diajukan SDA</span>
              </div>

              <div style={{ backgroundColor: "white", padding: "12px 16px", borderRadius: "8px", border: "1px solid #ffedd5", position: "relative" }}>
                <span style={{ fontSize: "10px", color: "#c2410c", fontWeight: "bold" }}>Perlu Direview</span>
                <h3 style={{ margin: "6px 0 2px 0", fontSize: "20px", fontWeight: "bold", color: "#ea580c" }}>0</h3>
                <span style={{ fontSize: "9px", color: "#ea580c" }}>Menunggu tindakan Anda</span>
              </div>

              <div style={{ backgroundColor: "white", padding: "12px 16px", borderRadius: "8px", border: "1px solid #e2e8f0", position: "relative" }}>
                <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Sudah Direview</span>
                <h3 style={{ margin: "6px 0 2px 0", fontSize: "20px", fontWeight: "bold", color: "#16a34a" }}>3</h3>
                <span style={{ fontSize: "9px", color: "#94a3b8" }}>Diteruskan ke tahap lanjut</span>
              </div>

              <div style={{ backgroundColor: "white", padding: "12px 16px", borderRadius: "8px", border: "1px solid #e2e8f0", position: "relative" }}>
                <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Pengajuan Promosi</span>
                <h3 style={{ margin: "6px 0 2px 0", fontSize: "20px", fontWeight: "bold", color: "#9333ea" }}>1</h3>
                <span style={{ fontSize: "9px", color: "#94a3b8" }}>Kandidat promosi amil</span>
              </div>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "8px", padding: "18px 20px", border: "1px solid #e2e8f0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "8px" }}>
                <div>
                  <h3 style={{ margin: "0 0 2px 0", fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>Assessment yang Perlu Direview</h3>
                  <p style={{ margin: 0, fontSize: "10px", color: "#64748b" }}>Silakan periksa indikator, absensi, dan wawancara untuk memberikan review telaah</p>
                </div>
                <span style={{ backgroundColor: "#ffedd5", color: "#c2410c", padding: "2px 8px", borderRadius: "10px", fontSize: "10px", fontWeight: "bold" }}>0 Berkas</span>
              </div>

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
            </div>

          </div>
        </main>

      </div>
    </>
  );
}