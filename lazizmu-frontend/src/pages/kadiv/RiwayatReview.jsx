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

// Halaman ini membaca idAsesmen dan statusType; keduanya diturunkan dari data asesmen dari server.
function normalizeRiwayatKadiv(record) {
  const row = normalizeAssessmentRecord(record);
  const statusType = ["DISETUJUI", "SELESAI"].includes(row.status)
    ? "disetujui"
    : row.status === "PERLU_REVISI"
      ? "revisi"
      : row.status === "REVIEW_MANAGER"
        ? "manager"
        : "lainnya";
  return { ...row, idAsesmen: row.assessmentCode || row.id, statusType };
}

export default function RiwayatReview() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [page, setPage] = useState(1);

  const {
    data: dataRiwayat,
    pagination,
    isLoading: dataRiwayatLoading,
    error: dataRiwayatError,
  } = useApiList(
    assessmentService.list,
    { search: search.trim() || undefined, page, per_page: 15 },
    normalizeRiwayatKadiv,
  );

  return (
    <>
      <style>
        {`
          .main-content-riwayat {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          @media (max-width: 1024px) {
            .main-content-riwayat {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0, boxSizing: "border-box", overflowX: "hidden" }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="main-content-riwayat" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
         <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Dashboard Utama</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />


          <div style={{ padding: "20px 24px", width: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "16px" }}>
            {dataRiwayatLoading && <p role="status">Memuat riwayat review...</p>}
            {dataRiwayatError && <Alert variant="error">{dataRiwayatError}</Alert>}
            
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0" }}>
              <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Riwayat &amp; Arsip Review Kadiv</h2>
              <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Daftar rekaman seluruh proses penilaian kinerja amil yang pernah Anda proses dalam sistem</p>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "12px 18px", border: "1px solid #e2e8f0" }}>
              <div style={{ position: "relative", width: "100%" }}>
                <span style={{ 
                    position: "absolute", 
                    left: "10px", 
                    top: "50%", 
                    transform: "translateY(-50%)", 
                    color: "#94a3b8", 
                    fontSize: "11px",
                    display: "flex",
                    alignItems: "center"
                  }}><FiSearch aria-hidden="true" /></span>
                <input 
                  type="text" 
                  placeholder="Cari berdasarkan nama amil, ID amil, atau ID assessment..." 
                  value={search}
                  maxLength={100}
                  onChange={(e) => {
                    setPage(1);
                    setSearch(e.target.value);
                  }}
                  style={{ color: "#0f172a", width: "100%", padding: "8px 10px 8px 32px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", boxSizing: "border-box", backgroundColor: "#f8fafc" }}
                />
              </div>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "16px", border: "1px solid #e2e8f0", overflowX: "auto" }}>
              <div style={{ width: "100%", overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px", textAlign: "left", minWidth: "700px" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", fontSize: "9px", fontWeight: "bold", textTransform: "uppercase" }}>
                      <th style={{ padding: "10px 10px" }}>ID Asesmen</th>
                      <th style={{ padding: "10px 10px" }}>Nama Amil</th>
                      <th style={{ padding: "10px 10px" }}>Jenis Asesmen</th>
                      <th style={{ padding: "10px 10px" }}>Tanggal Berkas</th>
                      <th style={{ padding: "10px 10px" }}>Skor Resmi</th>
                      <th style={{ padding: "10px 10px" }}>Status Alur</th>
                      <th style={{ padding: "10px 10px" }}>Hasil Akhir</th>
                      <th style={{ padding: "10px 10px", textAlign: "right" }}>Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataRiwayat.map((item, idx) => (
                      <tr key={idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "12px 10px", color: "#c2410c", fontWeight: "bold", fontSize: "10px", whiteSpace: "nowrap" }}>{item.idAsesmen}</td>
                        <td style={{ padding: "12px 10px" }}>
                          <strong style={{ display: "block", color: "#0f172a" }}>{item.nama}</strong>
                          <span style={{ color: "#94a3b8", fontSize: "9px" }}>{item.uniqueId}</span>
                        </td>
                        <td style={{ padding: "12px 10px" }}>
                          <span style={{
                            padding: "3px 8px", borderRadius: "6px", fontSize: "10px", fontWeight: "500", whiteSpace: "nowrap",
                            backgroundColor: item.jenis === "Rekrutmen" ? "#fff7ed" : item.jenis === "Karyawan Kontrak" ? "#f0f9ff" : "#faf5ff",
                            color: item.jenis === "Rekrutmen" ? "#c2410c" : item.jenis === "Karyawan Kontrak" ? "#0284c7" : "#9333ea",
                            border: `1px solid ${item.jenis === "Rekrutmen" ? "#ffedd5" : item.jenis === "Karyawan Kontrak" ? "#e0f2fe" : "#f3e8ff"}`
                          }}>
                            {item.jenis === "Karyawan Kontrak" ? "Karyawan Kontrak" : item.jenis}
                          </span>
                        </td>
                        <td style={{ padding: "12px 10px", color: "#475569", whiteSpace: "nowrap" }}>{item.tanggal}</td>
                        <td style={{ padding: "12px 10px", fontWeight: "bold", color: "#0f172a", whiteSpace: "nowrap" }}>{item.skor}</td>
                        <td style={{ padding: "12px 10px" }}>
                          {item.statusType === "manager" && (
                            <span style={{ backgroundColor: "#eff6ff", color: "#2563eb", border: "1px solid #bfdbfe", padding: "3px 8px", borderRadius: "12px", fontSize: "9px", fontWeight: "bold", whiteSpace: "nowrap", display: "inline-block" }}>
                              ● Review Manager
                            </span>
                          )}
                          {item.statusType === "disetujui" && (
                            <span style={{ backgroundColor: "#f0fdf4", color: "#16a34a", border: "1px solid #bbf7d0", padding: "3px 8px", borderRadius: "12px", fontSize: "9px", fontWeight: "bold", whiteSpace: "nowrap", display: "inline-block" }}>
                              ● Disetujui
                            </span>
                          )}
                          {item.statusType === "lainnya" && (
                            <span style={{ backgroundColor: "#f8fafc", color: "#475569", border: "1px solid #e2e8f0", padding: "3px 8px", borderRadius: "12px", fontSize: "9px", fontWeight: "bold", whiteSpace: "nowrap" }}>
                              ● {item.status}
                            </span>
                          )}
                          {item.statusType === "revisi" && (
                            <span style={{ backgroundColor: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", padding: "3px 8px", borderRadius: "12px", fontSize: "9px", fontWeight: "bold", whiteSpace: "nowrap", display: "inline-block" }}>
                              ● Perlu Revisi
                            </span>
                          )}
                        </td>
                        <td style={{ padding: "12px 10px", color: "#334155", whiteSpace: "nowrap" }}>{item.hasilAkhir || "—"}</td>
                        <td style={{ padding: "12px 10px", textAlign: "right" }}>
                          <button 
                            onClick={() => {
                              navigate("/detail-asesmen", { state: { amil: item, from: "/kadiv/riwayat" } });
                            }} 
                            style={{ backgroundColor: "white", border: "1px solid #cbd5e1", padding: "5px 10px", borderRadius: "6px", fontSize: "10px", fontWeight: "bold", cursor: "pointer", color: "#334155", whiteSpace: "nowrap" }}
                          >
                            👁 Buka Detail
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
              isLoading={dataRiwayatLoading}
              onPageChange={setPage}
              itemLabel="asesmen"
              ariaLabel="Navigasi halaman riwayat review"
            />

          </div>
        </main>

      </div>
    </>
  );
}