import { useState } from "react";
import useApiList, { normalizeAssessmentRecord } from "../../services/useApiList";
import { assessmentService } from "../../services/api";
import { useNavigate } from "react-router-dom";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import { FiSearch } from "react-icons/fi";
import "../../styles/global.css";
import PaginationControls from "../../components/PaginationControls";
import Alert from "../../components/Alert";

export default function RiwayatPenilaian() {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);

  // STATE WAJIB UNTUK TOMBOL GARIS TIGA (HAMBURGER)
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const {
    data: riwayatData,
    pagination,
    isLoading: riwayatDataLoading,
    error: riwayatDataError,
  } = useApiList(
    assessmentService.list,
    { search: searchTerm.trim() || undefined, page, per_page: 15 },
    normalizeAssessmentRecord,
  );

  const getStatusBadge = (status) => {
    switch (status) {
      case "Review Kadiv":
        return { bg: "#fff7ed", color: "#c2410c", border: "#fdba74" };
      case "Review Manager":
        return { bg: "#eff6ff", color: "#2563eb", border: "#bfdbfe" };
      case "Disetujui":
        return { bg: "#f0fdf4", color: "#15803d", border: "#bbf7d0" };
      case "Perlu Revisi":
        return { bg: "#fef2f2", color: "#dc2626", border: "#fecaca" };
      default:
        return { bg: "#f1f5f9", color: "#64748b", border: "#cbd5e1" };
    }
  };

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
          .history-page-content {
            min-width: 0;
          }
          .history-mobile-cards {
            display: none;
          }
          @media (max-width: 900px) {
            .history-page-content {
              padding: 18px 20px !important;
            }
            .history-desktop-table {
              display: none !important;
            }
            .history-mobile-cards {
              display: flex;
              flex-direction: column;
              gap: 12px;
            }
            .history-header {
              flex-wrap: wrap;
              padding: 16px 18px !important;
            }
            .history-header > div {
              min-width: 0;
            }
            .history-header p {
              overflow-wrap: anywhere;
            }
            .history-search-panel {
              width: 100%;
              box-sizing: border-box;
            }
            .history-search-input {
              min-width: 0;
              min-height: 44px;
              font-size: 14px !important;
            }
            .history-card {
              min-width: 0;
              overflow-wrap: anywhere;
            }
            .history-card-fields {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 10px;
            }
            .history-card-field {
              min-width: 0;
              overflow-wrap: anywhere;
            }
            .history-card-action {
              min-height: 44px;
              width: 100%;
              justify-content: center;
              touch-action: manipulation;
            }
          }
          @media (max-width: 600px) {
            .history-page-content {
              padding: 12px !important;
            }
            .history-header {
              padding: 14px !important;
            }
            .history-search-panel {
              padding: 12px !important;
            }
            .history-search-input {
              font-size: 16px !important;
            }
            .history-card {
              padding: 14px !important;
            }
          }
          @media (max-width: 380px) {
            .history-card-fields {
              grid-template-columns: minmax(0, 1fr);
            }
          }
        `}
      </style>

      <div style={{ display: "flex", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", width: "100vw" }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* AREA UTAMA */}
        <main className="main-content-area" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
          {/* TOP HEADER */}
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Riwayat &amp; Arsip Penilaian</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />

          {/* CONTAINER KONTEN UTAMA */}
          <div className="history-page-content" style={{ padding: "20px", width: "100%", boxSizing: "border-box" }}>
            {riwayatDataLoading && <p role="status">Memuat riwayat penilaian...</p>}
            {riwayatDataError && <Alert variant="error">{riwayatDataError}</Alert>}
            
            {/* HEADER BANNER CARD */}
            <div className="history-header" style={{ backgroundColor: "white", borderRadius: "10px", padding: "20px 24px", border: "1px solid #e2e8f0", marginBottom: "16px", display: "flex", alignItems: "center", gap: "20px" }}>
              
              <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", width: "100%" }}>
                <h1 style={{ margin: "0 0 6px 0", fontSize: "17px", color: "#0f172a", fontWeight: "bold", letterSpacing: "0.2px" }}>
                  Riwayat &nbsp;&amp;&nbsp; Arsip Penilaian SDA
                </h1>
                <p style={{ margin: 0, fontSize: "12px", color: "#64748b", lineHeight: "1.5" }}>
                  Daftar rekaman seluruh proses penilaian kinerja amil yang pernah Anda proses dalam sistem
                </p>
              </div>
            </div>

            {/* BAR PENCARIAN */}
            <div className="history-search-panel" style={{ backgroundColor: "white", borderRadius: "10px", padding: "12px 16px", border: "1px solid #e2e8f0", marginBottom: "16px", display: "flex", alignItems: "center" }}>
              <div style={{ flex: 1, position: "relative", minWidth: 0 }}>
                <span style={{ 
                    position: "absolute", 
                    left: "10px", 
                    top: "50%", 
                    transform: "translateY(-50%)", 
                    color: "#94a3b8", 
                    fontSize: "11px",
                    display: "flex",
                    alignItems: "center"
                  }}> <FiSearch aria-hidden="true" /></span>
                <input
                  className="history-search-input"
                  type="text" 
                  placeholder="Cari berdasarkan nama amil, ID amil, atau ID asesmen..." 
                  value={searchTerm}
                  maxLength={100}
                  onChange={(e) => {
                    setPage(1);
                    setSearchTerm(e.target.value);
                  }}
                  style={{ color:"#000000", backgroundColor:"#ffffff", width: "100%", padding: "6px 10px 6px 30px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", boxSizing: "border-box" }}
                />
              </div>
            </div>

            {/* TABEL DATA RIWAYAT */}
            <div className="history-desktop-table" style={{ backgroundColor: "white", borderRadius: "10px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px", textAlign: "left" }}>
                <thead>
                  <tr style={{ background: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", fontSize: "9px", fontWeight: "bold" }}>
                    <th style={{ padding: "10px 14px" }}>ID ASESMEN</th>
                    <th style={{ padding: "10px 14px" }}>NAMA AMIL</th>
                    <th style={{ padding: "10px 14px" }}>JENIS ASESMEN</th>
                    <th style={{ padding: "10px 14px" }}>TANGGAL BERKAS</th>
                    <th style={{ padding: "10px 14px" }}>SKOR RESMI</th>
                    <th style={{ padding: "10px 14px" }}>STATUS ALUR</th>
                    <th style={{ padding: "10px 14px" }}>HASIL AKHIR</th>
                    <th style={{ padding: "10px 14px", textAlign: "center" }}>DETAIL</th>
                  </tr>
                </thead>
                <tbody>
                  {riwayatData.map((item, index) => {
                    const badge = getStatusBadge(item.status);
                    return (
                      <tr key={index} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "12px 14px", fontWeight: "bold", color: "#c2410c", whiteSpace: "nowrap" }}>{item.assessmentCode || item.id}</td>
                        <td style={{ padding: "12px 14px" }}>
                          <div style={{ fontWeight: "bold", color: "#0f172a" }}>{item.nama}</div>
                          <div style={{ fontSize: "9px", color: "#64748b" }}>{item.uniqueId}</div>
                        </td>
                        <td style={{ padding: "12px 14px" }}>
                          <span style={{ border: "1px solid #cbd5e1", padding: "2px 8px", borderRadius: "8px", fontSize: "10px", fontWeight: "bold", color: "#334155", backgroundColor: "#f8fafc", whiteSpace: "nowrap" }}>
                            {item.jenis}
                          </span>
                        </td>
                        <td style={{ padding: "12px 14px", color: "#334155", whiteSpace: "nowrap" }}>{item.tanggal}</td>
                        <td style={{ padding: "12px 14px", fontWeight: "bold", color: "#0f172a", whiteSpace: "nowrap" }}>{item.skor}</td>
                        <td style={{ padding: "12px 14px" }}>
                          <span style={{ border: `1px solid ${badge.border}`, backgroundColor: badge.bg, color: badge.color, padding: "3px 10px", borderRadius: "10px", fontWeight: "bold", fontSize: "10px", whiteSpace: "nowrap", display: "inline-block" }}>
                            ● {item.status}
                          </span>
                        </td>
                        <td style={{ padding: "12px 14px", color: "#334155", whiteSpace: "nowrap" }}>{item.hasilAkhir || "—"}</td>
                        <td style={{ padding: "12px 14px", textAlign: "center" }}>
                          <button 
                            onClick={() => navigate("/detail-asesmen", { state: { amil: item } })}
                            style={{ backgroundColor: "#f1f5f9", border: "1px solid #cbd5e1", padding: "4px 10px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", cursor: "pointer", color: "#334155", display: "inline-flex", alignItems: "center", gap: "4px" }}
                          >
                            👁️ Buka Detail
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="history-mobile-cards">
              {riwayatData.map((item, index) => {
                const badge = getStatusBadge(item.status);
                return (
                  <article
                    className="history-card"
                    key={index}
                    style={{ backgroundColor: "white", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "16px" }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", flexWrap: "wrap", marginBottom: "12px" }}>
                      <div style={{ minWidth: 0 }}>
                        <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>ID Asesmen</span>
                        <strong style={{ color: "#c2410c", fontSize: "13px", overflowWrap: "anywhere" }}>{item.id}</strong>
                      </div>
                      <span style={{ border: `1px solid ${badge.border}`, backgroundColor: badge.bg, color: badge.color, padding: "4px 9px", borderRadius: "10px", fontWeight: "bold", fontSize: "10px", display: "inline-block", overflowWrap: "anywhere" }}>
                        ● {item.status}
                      </span>
                    </div>

                    <div style={{ minWidth: 0, marginBottom: "12px" }}>
                      <h2 style={{ margin: "0 0 4px", fontSize: "15px", lineHeight: 1.4, color: "#0f172a", overflowWrap: "anywhere" }}>{item.nama || "—"}</h2>
                      <span style={{ color: "#64748b", fontSize: "11px", overflowWrap: "anywhere" }}>ID Karyawan: {item.uniqueId || "—"}</span>
                    </div>

                    <div className="history-card-fields" style={{ borderTop: "1px solid #f1f5f9", borderBottom: "1px solid #f1f5f9", padding: "12px 0", marginBottom: "12px" }}>
                      <div className="history-card-field">
                        <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "4px" }}>Jenis Asesmen</span>
                        <span style={{ display: "inline-block", border: "1px solid #cbd5e1", padding: "3px 8px", borderRadius: "8px", fontSize: "10px", fontWeight: "bold", color: "#334155", backgroundColor: "#f8fafc", overflowWrap: "anywhere" }}>{item.jenis || "—"}</span>
                      </div>
                      <div className="history-card-field">
                        <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "4px" }}>Tanggal Berkas</span>
                        <span style={{ color: "#334155", overflowWrap: "anywhere" }}>{item.tanggal || "—"}</span>
                      </div>
                      <div className="history-card-field">
                        <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "4px" }}>Skor Kumulatif</span>
                        <strong style={{ color: "#0f172a", overflowWrap: "anywhere" }}>{item.skor ?? "—"}</strong>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="history-card-action"
                      onClick={() => navigate("/detail-asesmen", { state: { amil: item } })}
                      aria-label={`Buka detail asesmen ${item.id}`}
                      style={{ backgroundColor: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "12px", fontWeight: "bold", cursor: "pointer", color: "#334155", display: "inline-flex", alignItems: "center", gap: "4px" }}
                    >
                      👁️ Buka Detail
                    </button>
                  </article>
                );
              })}
            </div>

            <PaginationControls
              pagination={pagination}
              isLoading={riwayatDataLoading}
              onPageChange={setPage}
              itemLabel="asesmen"
              ariaLabel="Navigasi halaman riwayat asesmen"
            />

          </div>
        </main>
      </div>
    </>
  );
}