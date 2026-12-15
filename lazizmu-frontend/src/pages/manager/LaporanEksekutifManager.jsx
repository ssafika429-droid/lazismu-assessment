import { useMemo, useState } from "react";
import useApiList, { normalizeReportRecord } from "../../services/useApiList";
import { getApiErrorMessage, reportService } from "../../services/api";
import PaginationControls from "../../components/PaginationControls";
import { downloadReportWorkbook } from "../../services/reportExport";
import { useNavigate } from "react-router-dom";
import SidebarManager from "./SidebarManager";
import NavbarHeader from "../../layouts/NavbarHeader";
import { FiSearch } from "react-icons/fi";
import "../../styles/global.css";
import Alert from "../../components/Alert";

const statusLabels = {
  DRAFT: "Draft",
  DIAJUKAN: "Diajukan",
  REVIEW_KADIV: "Review Kadiv",
  REVIEW_MANAGER: "Review Manager",
  PERLU_REVISI: "Perlu Revisi",
  DISETUJUI: "Disetujui",
  DITOLAK: "Ditolak",
  SELESAI: "Selesai",
};

export default function LaporanEksekutifManager() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  const reportFilters = search.trim() ? { search: search.trim() } : {};
  const {
    data: dataLaporan,
    pagination,
    isLoading: dataLaporanLoading,
    error: dataLaporanError,
  } = useApiList(
    reportService.list,
    { ...reportFilters, page: currentPage, per_page: 15 },
    normalizeReportRecord,
  );

  const filteredData = dataLaporan;
  const averageScore = useMemo(() => {
    const scores = filteredData
      .map((item) => item.skorNumerik)
      .filter((value) => value !== null && value !== undefined && Number.isFinite(value));
    return scores.length
      ? `${(scores.reduce((total, score) => total + score, 0) / scores.length).toFixed(2)}%`
      : "—";
  }, [filteredData]);
  const averageAttendance = useMemo(() => {
    const values = filteredData
      .map((item) => Number(String(item.kehadiran).replace("%", "")))
      .filter(Number.isFinite);
    return values.length
      ? `${(values.reduce((total, value) => total + value, 0) / values.length).toFixed(1)}%`
      : "—";
  }, [filteredData]);

  const handleExportExcel = async () => {
    setIsExporting(true);
    setExportError("");

    try {
      const allReports = (await reportService.listAll(reportFilters)).map(normalizeReportRecord);
      const headers = [
        "ID",
        "Nama Amil",
        "Unique ID",
        "Jenis Asesmen",
        "Skor Resmi (%)",
        "Total Mentah",
        "Rata-rata Pendukung",
        "Kehadiran",
        "Review Kadiv",
        "Approval Manager",
        "Hasil Akhir",
        "Status",
      ];
      const rows = allReports.map((row) => [
        row.id,
        row.nama,
        row.uniqueId,
        row.jenis,
        row.skorNumerik,
        row.totalMentah,
        row.rataRata,
        row.kehadiran,
        row.reviewKadiv,
        row.approvalManager,
        row.hasilAkhir,
        row.status,
      ]);

      await downloadReportWorkbook("Laporan_Rekapitulasi_Asesmen_Lazismu.xlsx", headers, rows);
    } catch (error) {
      setExportError(getApiErrorMessage(error, "Ekspor laporan gagal. Coba kembali."));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <>
      <style>
        {`
          .main-content-laporan-manager {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          @media (max-width: 1024px) {
            .main-content-laporan-manager {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0, boxSizing: "border-box", overflowX: "hidden" }}>
        
        <SidebarManager isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="main-content-laporan-manager" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Dashboard Utama</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />


          <div style={{ padding: "20px 24px", width: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "16px", flex: 1 }}>
            {dataLaporanLoading && <p role="status">Memuat laporan eksekutif...</p>}
            {dataLaporanError && <Alert variant="error">{dataLaporanError}</Alert>}
            
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Laporan &amp; Rekapitulasi Asesmen</h2>
                <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Laporan lengkap capaian penilaian nilai indikator, absensi amil, dan riwayat persetujuan akhir.</p>
              </div>
              <button type="button" onClick={handleExportExcel} disabled={isExporting || dataLaporanLoading} style={{ backgroundColor: "#16a34a", color: "white", border: "none", padding: "8px 14px", borderRadius: "8px", fontWeight: "bold", fontSize: "11px", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
                <span>📥</span> {isExporting ? "Menyiapkan ekspor..." : "Export Laporan ke Excel"}
              </button>
              {exportError && <Alert variant="error" style={{ flexBasis: "100%" }}>{exportError}</Alert>}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px" }}>
              <div style={{ backgroundColor: "white", padding: "16px 20px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold", textTransform: "uppercase" }}>Total Berkas Asesmen</span>
                <h3 style={{ margin: "8px 0 4px 0", fontSize: "22px", fontWeight: "bold", color: "#0f172a" }}>{pagination?.total ?? 0}</h3>
                <span style={{ fontSize: "10px", color: "#94a3b8" }}>Sesuai kriteria filter saat ini</span>
              </div>

              <div style={{ backgroundColor: "white", padding: "16px 20px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold", textTransform: "uppercase" }}>Rata-Rata Nilai Indikator</span>
                <h3 style={{ margin: "8px 0 4px 0", fontSize: "22px", fontWeight: "bold", color: "#ea580c" }}>{averageScore}</h3>
                <span style={{ fontSize: "10px", color: "#94a3b8" }}>Rata-rata di halaman ini</span>
              </div>

              <div style={{ backgroundColor: "white", padding: "16px 20px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold", textTransform: "uppercase" }}>Rata-Rata Kehadiran Absensi</span>
                <h3 style={{ margin: "8px 0 4px 0", fontSize: "22px", fontWeight: "bold", color: "#16a34a" }}>{averageAttendance}</h3>
                <span style={{ fontSize: "10px", color: "#94a3b8" }}>Rata-rata di halaman ini</span>
              </div>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "14px 18px", border: "1px solid #e2e8f0", display: "flex", gap: "12px", alignItems: "center" }}>
              <div style={{ position: "relative", flex: 1 }}>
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
                  placeholder="Cari berdasarkan nama amil, ID amil, atau ID berkas..." 
                  value={search}
                  maxLength={100}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  style={{ width: "100%", padding: "7px 10px 7px 30px", borderRadius: "6px", border: "1px solid #cbd5e1", color: "#0f172a", fontSize: "11px", boxSizing: "border-box", backgroundColor: "#f8fafc" }}
                />
              </div>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "16px", border: "1px solid #e2e8f0", overflowX: "auto" }}>
              <div style={{ width: "100%", overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px", textAlign: "left", minWidth: "750px" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", fontSize: "9px", fontWeight: "bold", textTransform: "uppercase" }}>
                      <th style={{ padding: "10px 8px" }}>ID</th>
                      <th style={{ padding: "10px 8px" }}>Nama Amil</th>
                      <th style={{ padding: "10px 8px" }}>Jenis</th>
                      <th style={{ padding: "10px 8px" }}>Nilai Skor</th>
                      <th style={{ padding: "10px 8px" }}>Kehadiran</th>
                      <th style={{ padding: "10px 8px" }}>Review Kadiv</th>
                      <th style={{ padding: "10px 8px" }}>Approval Manager</th>
                      <th style={{ padding: "10px 8px" }}>Hasil Akhir</th>
                      <th style={{ padding: "10px 8px" }}>Status</th>
                      <th style={{ padding: "10px 8px", textAlign: "right" }}>Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredData.map((item, idx) => (
                      <tr key={idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "12px 8px", color: "#c2410c", fontWeight: "bold", fontSize: "10px" }}>{item.id}</td>
                        <td style={{ padding: "12px 8px" }}>
                          <strong style={{ display: "block", color: "#0f172a" }}>{item.nama}</strong>
                          <span style={{ color: "#94a3b8", fontSize: "9px" }}>{item.uniqueId}</span>
                        </td>
                        <td style={{ padding: "12px 8px" }}>
                          <span style={{ backgroundColor: item.jenisBg, color: item.jenisColor, border: `1px solid ${item.jenisBorder}`, padding: "3px 8px", borderRadius: "6px", fontSize: "10px", fontWeight: "bold", whiteSpace: "nowrap" }}>
                            {item.jenis}
                          </span>
                        </td>
                        <td style={{ padding: "12px 8px" }}>
                          <strong style={{ color: "#0f172a" }}>{item.nilaiSkor}</strong>
                          <span style={{ color: "#64748b", fontSize: "9px", display: "block" }}>{item.detailMentah}</span>
                        </td>
                        <td style={{ padding: "12px 8px", color: "#16a34a", fontWeight: "bold" }}>{item.kehadiran}</td>
                        <td style={{ padding: "12px 8px", fontWeight: "bold", color: "#2563eb", fontSize: "10px" }}>{item.reviewKadiv}</td>
                        <td style={{ padding: "12px 8px", fontWeight: "bold", color: "#2563eb", fontSize: "10px" }}>{item.approvalManager}</td>
                        <td style={{ padding: "12px 8px", color: "#475569", maxWidth: "200px" }}>{item.hasilAkhir}</td>
                        <td style={{ padding: "12px 8px" }}>
                          {item.statusType === "disetujui" ? (
                            <span style={{ backgroundColor: "#f0fdf4", color: "#16a34a", border: "1px solid #bbf7d0", padding: "3px 8px", borderRadius: "12px", fontSize: "9px", fontWeight: "bold", whiteSpace: "nowrap", display: "inline-block" }}>
                              ● {statusLabels[item.status] || item.status || "—"}
                            </span>
                          ) : item.statusType === "perlu_revisi" ? (
                            <span style={{ backgroundColor: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", padding: "3px 8px", borderRadius: "12px", fontSize: "9px", fontWeight: "bold", whiteSpace: "nowrap", display: "inline-block" }}>
                              ● {statusLabels[item.status] || item.status || "—"}
                            </span>
                          ) : (
                            <span style={{ backgroundColor: "#f8fafc", color: "#475569", border: "1px solid #cbd5e1", padding: "3px 8px", borderRadius: "12px", fontSize: "9px", fontWeight: "bold", whiteSpace: "nowrap", display: "inline-block" }}>
                              ● {statusLabels[item.status] || item.status || "—"}
                            </span>
                          )}
                        </td>
                        <td style={{ padding: "12px 8px", textAlign: "right" }}>
                          <button 
                            onClick={() => {
                              navigate("/detail-asesmen", {
                                state: {
                                  amil: item,
                                  assessmentId: item.assessmentId,
                                  from: "/manager/laporan",
                                },
                              });
                            }}
                            style={{ backgroundColor: "white", border: "1px solid #cbd5e1", width: "28px", height: "28px", borderRadius: "4px", cursor: "pointer", fontWeight: "bold", color: "#475569" }}
                            title="Buka Detail Asesmen"
                          >
                            →
                          </button>
                        </td>
                      </tr>
                    ))}
                    {!dataLaporanLoading && !dataLaporanError && filteredData.length === 0 && (
                      <tr>
                        <td colSpan="10" style={{ padding: 18, textAlign: "center", color: "#64748b" }}>
                          Tidak ada laporan asesmen untuk pencarian ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <PaginationControls
              pagination={pagination}
              isLoading={dataLaporanLoading}
              onPageChange={setCurrentPage}
              itemLabel="laporan"
              ariaLabel="Navigasi halaman laporan"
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