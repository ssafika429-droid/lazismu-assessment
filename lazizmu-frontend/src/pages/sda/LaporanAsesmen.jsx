import { useMemo, useState } from "react";
import useApiList, { normalizeReportRecord } from "../../services/useApiList";
import { getApiErrorMessage, reportService } from "../../services/api";
import PaginationControls from "../../components/PaginationControls";
import { downloadReportWorkbook } from "../../services/reportExport";
import { useNavigate } from "react-router-dom";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import { FiSearch } from "react-icons/fi";
import "../../styles/global.css";
import Alert from "../../components/Alert";

export default function LaporanAsesmen() {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  // STATE WAJIB UNTUK TOMBOL GARIS TIGA (HAMBURGER)
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const reportFilters = {
    ...(searchTerm.trim() ? { search: searchTerm.trim() } : {}),
    ...(typeFilter ? { assessment_type_code: typeFilter } : {}),
    ...(statusFilter ? { status: statusFilter } : {}),
  };
  const {
    data: laporanData,
    pagination,
    isLoading: laporanDataLoading,
    error: laporanDataError,
  } = useApiList(
    reportService.list,
    { ...reportFilters, page: currentPage, per_page: 15 },
    normalizeReportRecord,
  );

  const averageScore = useMemo(() => {
    const scores = laporanData
      .map((item) => item.skorNumerik)
      .filter((value) => value !== null && value !== undefined && Number.isFinite(value));
    return scores.length
      ? `${(scores.reduce((total, score) => total + score, 0) / scores.length).toFixed(2)}%`
      : "—";
  }, [laporanData]);
  const averageAttendance = useMemo(() => {
    const values = laporanData
      .map((item) => Number(String(item.kehadiran).replace("%", "")))
      .filter(Number.isFinite);
    return values.length
      ? `${(values.reduce((total, value) => total + value, 0) / values.length).toFixed(1)}%`
      : "—";
  }, [laporanData]);

  const handleExportExcel = async () => {
    setIsExporting(true);
    setExportError("");

    try {
      const records = (await reportService.listAll(reportFilters)).map(normalizeReportRecord);
      const headers = [
        "ID Asesmen",
        "ID Karyawan",
        "Nama Amil",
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
      const rows = records.map((item) => [
        item.id,
        item.uniqueId,
        item.nama,
        item.jenis,
        item.skorNumerik,
        item.totalMentah,
        item.rataRata,
        item.kehadiran,
        item.reviewKadiv,
        item.approvalManager,
        item.hasilAkhir,
        item.status,
      ]);

      await downloadReportWorkbook(
        `Laporan_Rekapitulasi_Asesmen_${new Date().toISOString().split("T")[0]}.xlsx`,
        headers,
        rows,
      );
    } catch (error) {
      setExportError(getApiErrorMessage(error, "Ekspor laporan gagal. Coba kembali."));
    } finally {
      setIsExporting(false);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case "REVIEW_KADIV":
        return { bg: "#fff7ed", color: "#c2410c", border: "#fdba74" };
      case "REVIEW_MANAGER":
        return { bg: "#eff6ff", color: "#2563eb", border: "#bfdbfe" };
      case "DISETUJUI":
      case "SELESAI":
        return { bg: "#f0fdf4", color: "#15803d", border: "#bbf7d0" };
      case "PERLU_REVISI":
      case "DITOLAK":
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
          .report-page-content {
            min-width: 0;
          }
          .report-mobile-cards {
            display: none;
          }
          .report-empty-mobile {
            display: none;
          }
          @media (max-width: 900px) {
            .report-page-content {
              padding: 18px 20px !important;
            }
            .report-header {
              flex-wrap: wrap;
              justify-content: center !important;
              gap: 12px;
            }
            .report-header > div:first-child {
              flex: 1 1 100%;
              min-width: 0;
            }
            .report-header > div:first-child p {
              overflow-wrap: anywhere;
            }
            .report-header > button {
              min-height: 44px;
              touch-action: manipulation;
            }
            .report-stats-grid {
              grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            }
            .report-stat-card {
              min-width: 0;
            }
            .report-stat-card span {
              overflow-wrap: anywhere;
            }
            .report-filter-panel {
              display: grid !important;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              align-items: stretch !important;
            }
            .report-filter-search {
              grid-column: 1 / -1;
              min-width: 0;
            }
            .report-filter-search input {
              min-height: 44px;
              font-size: 14px !important;
            }
            .report-filter-select {
              width: 100%;
              min-width: 0;
              min-height: 44px;
              font-size: 14px !important;
            }
            .report-desktop-table {
              display: none !important;
            }
            .report-mobile-cards {
              display: flex;
              flex-direction: column;
              gap: 12px;
            }
            .report-empty-mobile {
              display: block;
            }
            .report-card {
              min-width: 0;
              overflow-wrap: anywhere;
            }
            .report-card-fields {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 10px;
            }
            .report-card-detail {
              min-width: 0;
              overflow-wrap: anywhere;
            }
            .report-card-detail-action {
              min-height: 44px;
              min-width: 88px;
              touch-action: manipulation;
            }
          }
          @media (max-width: 600px) {
            .report-page-content {
              padding: 12px !important;
            }
            .report-header {
              padding: 14px !important;
            }
            .report-header > button {
              width: 100%;
              justify-content: center;
              white-space: normal !important;
            }
            .report-filter-panel {
              grid-template-columns: minmax(0, 1fr);
              padding: 12px !important;
            }
            .report-filter-search {
              grid-column: auto;
            }
            .report-filter-search input,
            .report-filter-select {
              min-height: 44px;
              font-size: 16px !important;
            }
            .report-stat-card {
              padding: 12px !important;
            }
            .report-card {
              padding: 14px !important;
            }
          }
          @media (max-width: 380px) {
            .report-stats-grid,
            .report-card-fields {
              grid-template-columns: minmax(0, 1fr) !important;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", width: "100vw" }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* AREA UTAMA */}
        <main className="main-content-area" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
          
          {/* TOP HEADER */}
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Laporan &amp; Rekapitulasi</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />

          {/* CONTAINER KONTEN UTAMA */}
          <div className="report-page-content" style={{ padding: "16px 20px", width: "100%", boxSizing: "border-box" }}>
            {laporanDataLoading && <p role="status">Memuat laporan asesmen...</p>}
            {laporanDataError && <Alert variant="error">{laporanDataError}</Alert>}
            
            {/* HEADER KARTU HALAMAN */}
            <div className="report-header" style={{ backgroundColor: "white", borderRadius: "10px", padding: "10px 10px", border: "1px solid #e2e8f0", marginBottom: "15px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", width: "100%" }}>
                <h1 style={{ fontSize: "18px", 
                    color: "#0f172a", 
                    fontWeight: "bold", 
                    fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
                    letterSpacing: "normal"}}
        >Laporan &amp; Rekapitulasi Asesmen</h1>
                <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Laporan lengkap capaian penilaian nilai indikator, absensi amil, dan riwayat persetujuan akhir.</p>
              </div>
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={isExporting || laporanDataLoading}
                style={{ backgroundColor: "#10b981", color: "white", border: "none", padding: "6px 12px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", cursor: "pointer", display: "flex", alignItems: "center", gap: "5px", whiteSpace: "nowrap" }}
              >
                {isExporting ? "Menyiapkan ekspor..." : "📥 Export Laporan ke Excel"}
              </button>
              {exportError && <Alert variant="error" style={{ flexBasis: "100%" }}>{exportError}</Alert>}
            </div>

            {/* 3 KARTU STATISTIK */}
            <div className="report-stats-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "12px", marginBottom: "14px" }}>
              <div className="report-stat-card" style={{ backgroundColor: "white", borderRadius: "10px", padding: "14px 16px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <span style={{ fontSize: "9px", color: "#64748b", fontWeight: "bold", textTransform: "uppercase" }}>Total Berkas Asesmen</span>
                <div style={{ fontSize: "22px", fontWeight: "bold", color: "#0f172a", margin: "4px 0 2px 0" }}>{pagination?.total ?? 0}</div>
                <span style={{ fontSize: "10px", color: "#64748b" }}>Sesuai filter yang dipilih</span>
              </div>

              <div className="report-stat-card" style={{ backgroundColor: "white", borderRadius: "10px", padding: "14px 16px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <span style={{ fontSize: "9px", color: "#64748b", fontWeight: "bold", textTransform: "uppercase" }}>Rata-Rata Nilai Indikator</span>
                <div style={{ fontSize: "22px", fontWeight: "bold", color: "#dc2626", margin: "4px 0 2px 0" }}>{averageScore}</div>
                <span style={{ fontSize: "10px", color: "#64748b" }}>Rata-rata di halaman ini</span>
              </div>

              <div className="report-stat-card" style={{ backgroundColor: "white", borderRadius: "10px", padding: "14px 16px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <span style={{ fontSize: "9px", color: "#64748b", fontWeight: "bold", textTransform: "uppercase" }}>Rata-Rata Kehadiran Absensi</span>
                <div style={{ fontSize: "22px", fontWeight: "bold", color: "#16a34a", margin: "4px 0 2px 0" }}>{averageAttendance}</div>
                <span style={{ fontSize: "10px", color: "#64748b" }}>Rata-rata di halaman ini</span>
              </div>
            </div>

            {/* BAR PENCARIAN */}
            <div className="report-filter-panel" style={{ backgroundColor: "white", borderRadius: "10px", padding: "10px 14px", border: "1px solid #e2e8f0", marginBottom: "14px", display: "flex", gap: "8px", alignItems: "center" }}>
              <div className="report-filter-search" style={{ flex: 1, position: "relative" }}>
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
                  value={searchTerm}
                  maxLength={100}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  style={{backgroundColor: "white", color: "#0e0d0d", width: "100%", padding: "5px 8px 5px 28px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", boxSizing: "border-box" }}
                />
              </div>
              
              <select
                className="report-filter-select"
                value={typeFilter}
                onChange={(event) => {
                  setTypeFilter(event.target.value);
                  setCurrentPage(1);
                }}
                style={{ padding: "5px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#334155" }}
              >
                <option value="">Semua Jenis Asesmen</option>
                <option value="REKRUTMEN">Rekrutmen</option>
                <option value="STUDI_KONTRAK">Karyawan Kontrak</option>
                <option value="PROMOSI_KADIV">Promosi Kadiv</option>
                <option value="PROMOSI_MANAGER">Promosi Manager</option>
              </select>
              <select
                className="report-filter-select"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setCurrentPage(1);
                }}
                style={{ padding: "5px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#334155" }}
              >
                <option value="">Semua Status</option>
                <option value="DRAFT">Draft</option>
                <option value="DIAJUKAN">Diajukan</option>
                <option value="REVIEW_KADIV">Review Kadiv</option>
                <option value="REVIEW_MANAGER">Review Manager</option>
                <option value="DISETUJUI">Disetujui</option>
                <option value="PERLU_REVISI">Perlu Revisi</option>
                <option value="DITOLAK">Ditolak</option>
                <option value="SELESAI">Selesai</option>
              </select>
            </div>

            {/* TABEL DATA LAPORAN */}
            <div className="report-desktop-table" style={{ backgroundColor: "white", borderRadius: "10px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px", textAlign: "left" }}>
                <thead>
                  <tr style={{ background: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", fontSize: "9px", fontWeight: "bold" }}>
                    <th style={{ padding: "8px 10px" }}>ID</th>
                    <th style={{ padding: "8px 10px" }}>NAMA AMIL</th>
                    <th style={{ padding: "8px 10px" }}>JENIS</th>
                    <th style={{ padding: "8px 10px" }}>SKOR</th>
                    <th style={{ padding: "8px 10px" }}>KEHADIRAN</th>
                    <th style={{ padding: "8px 10px" }}>KADIV</th>
                    <th style={{ padding: "8px 10px" }}>MANAGER</th>
                    <th style={{ padding: "8px 10px" }}>HASIL AKHIR</th>
                    <th style={{ padding: "8px 10px" }}>STATUS</th>
                    <th style={{ padding: "8px 10px", textAlign: "center" }}>DETAIL</th>
                  </tr>
                </thead>
                <tbody>
                  {laporanData.map((item, index) => {
                    const badge = getStatusBadge(item.status);
                    return (
                      <tr key={index} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "8px 10px", fontWeight: "bold", color: "#0f172a", whiteSpace: "nowrap" }}>{item.id}</td>
                        <td style={{ padding: "8px 10px" }}>
                          <div style={{ fontWeight: "bold", color: "#0f172a" }}>{item.nama}</div>
                          <div style={{ fontSize: "9px", color: "#64748b" }}>{item.uniqueId}</div>
                        </td>
                        <td style={{ padding: "8px 10px" }}>
                          <span style={{ border: "1px solid #cbd5e1", padding: "2px 6px", borderRadius: "6px", fontSize: "10px", fontWeight: "bold", color: "#334155", backgroundColor: "#f8fafc", whiteSpace: "nowrap" }}>
                            {item.jenis}
                          </span>
                        </td>
                        <td style={{ padding: "8px 10px", whiteSpace: "nowrap" }}>
                          <div style={{ fontWeight: "bold", color: "#0f172a" }}>{item.skor}</div>
                          <div style={{ fontSize: "9px", color: "#64748b" }}>{item.detailMentah}</div>
                        </td>
                        <td style={{ padding: "8px 10px", fontWeight: "bold", color: "#16a34a" }}>{item.kehadiran}</td>
                        <td style={{ padding: "8px 10px", color: item.reviewKadiv === "DISETUJUI" ? "#16a34a" : item.reviewKadiv === "PERLU_REVISI" ? "#dc2626" : "#b45309", fontWeight: "bold", fontSize: "10px" }}>
                          {item.reviewKadiv}
                        </td>
                        <td style={{ padding: "8px 10px", color: item.approvalManager === "DISETUJUI" ? "#16a34a" : "#64748b", fontWeight: "bold", fontSize: "10px" }}>
                          {item.approvalManager}
                        </td>
                        <td style={{ padding: "8px 10px", color: "#334155", fontSize: "10px" }}>{item.hasilAkhir}</td>
                        <td style={{ padding: "8px 10px" }}>
                          <span style={{ border: `1px solid ${badge.border}`, backgroundColor: badge.bg, color: badge.color, padding: "2px 8px", borderRadius: "8px", fontWeight: "bold", fontSize: "10px", whiteSpace: "nowrap", display: "inline-block" }}>
                            ● {item.status}
                          </span>
                        </td>
                        <td style={{ padding: "8px 10px", textAlign: "center" }}>
                          <button 
                            onClick={() => navigate("/detail-asesmen", {
                              state: { amil: item, assessmentId: item.assessmentId },
                            })}
                            style={{ background: "none", border: "none", cursor: "pointer", fontSize: "13px", color: "#64748b", fontWeight: "bold" }}
                          >
                            →
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {!laporanDataLoading && !laporanDataError && laporanData.length === 0 && (
                    <tr>
                      <td colSpan="10" style={{ padding: 18, textAlign: "center", color: "#64748b" }}>
                        Tidak ada laporan asesmen untuk filter yang dipilih.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="report-mobile-cards">
              {laporanData.map((item, index) => {
                const badge = getStatusBadge(item.status);
                return (
                  <article
                    className="report-card"
                    key={index}
                    style={{ backgroundColor: "white", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "16px" }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", flexWrap: "wrap", marginBottom: "12px" }}>
                      <div style={{ minWidth: 0 }}>
                        <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>ID Asesmen</span>
                        <strong style={{ color: "#0f172a", fontSize: "13px", overflowWrap: "anywhere" }}>{item.id}</strong>
                      </div>
                      <span style={{ border: `1px solid ${badge.border}`, backgroundColor: badge.bg, color: badge.color, padding: "4px 9px", borderRadius: "8px", fontWeight: "bold", fontSize: "10px", display: "inline-block", overflowWrap: "anywhere" }}>
                        ● {item.status}
                      </span>
                    </div>

                    <div style={{ minWidth: 0, marginBottom: "12px" }}>
                      <h2 style={{ margin: "0 0 4px", fontSize: "15px", lineHeight: 1.4, color: "#0f172a", overflowWrap: "anywhere" }}>{item.nama || "—"}</h2>
                      <span style={{ color: "#64748b", fontSize: "11px", overflowWrap: "anywhere" }}>ID Karyawan: {item.uniqueId || "—"}</span>
                    </div>

                    <div style={{ marginBottom: "12px" }}>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "4px" }}>Jenis Asesmen</span>
                      <span style={{ border: "1px solid #cbd5e1", padding: "3px 8px", borderRadius: "6px", fontSize: "10px", fontWeight: "bold", color: "#334155", backgroundColor: "#f8fafc", display: "inline-block", overflowWrap: "anywhere" }}>
                        {item.jenis || "—"}
                      </span>
                    </div>

                    <div className="report-card-fields" style={{ borderTop: "1px solid #f1f5f9", borderBottom: "1px solid #f1f5f9", padding: "12px 0", marginBottom: "12px" }}>
                      <div className="report-card-detail">
                        <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Skor</span>
                        <strong style={{ display: "block", color: "#0f172a" }}>{item.skor ?? "—"}</strong>
                        <span style={{ color: "#64748b", fontSize: "10px" }}>{item.detailMentah || "—"}</span>
                      </div>
                      <div className="report-card-detail">
                        <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Kehadiran</span>
                        <strong style={{ color: "#16a34a", overflowWrap: "anywhere" }}>{item.kehadiran ?? "—"}</strong>
                      </div>
                      <div className="report-card-detail">
                        <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Review Kadiv</span>
                        <strong style={{ color: item.reviewKadiv === "DISETUJUI" ? "#16a34a" : item.reviewKadiv === "PERLU_REVISI" ? "#dc2626" : "#b45309", fontSize: "10px", overflowWrap: "anywhere" }}>
                          {item.reviewKadiv || "—"}
                        </strong>
                      </div>
                      <div className="report-card-detail">
                        <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Approval Manager</span>
                        <strong style={{ color: item.approvalManager === "DISETUJUI" ? "#16a34a" : "#64748b", fontSize: "10px", overflowWrap: "anywhere" }}>
                          {item.approvalManager || "—"}
                        </strong>
                      </div>
                      <div className="report-card-detail">
                        <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Hasil Akhir</span>
                        <span style={{ color: "#334155", fontSize: "10px", overflowWrap: "anywhere" }}>{item.hasilAkhir ?? "—"}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="report-card-detail-action"
                      onClick={() => navigate("/detail-asesmen", {
                        state: { amil: item, assessmentId: item.assessmentId },
                      })}
                      aria-label={`Lihat detail asesmen ${item.id}`}
                      style={{ width: "100%", backgroundColor: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "8px", cursor: "pointer", fontSize: "12px", color: "#334155", fontWeight: "bold" }}
                    >
                      Detail
                    </button>
                  </article>
                );
              })}
              {!laporanDataLoading && !laporanDataError && laporanData.length === 0 && (
                <p role="status" className="report-empty-mobile" style={{ color: "#64748b" }}>
                  Tidak ada laporan asesmen untuk filter yang dipilih.
                </p>
              )}
            </div>

            <PaginationControls
              pagination={pagination}
              isLoading={laporanDataLoading}
              onPageChange={setCurrentPage}
              itemLabel="laporan"
              ariaLabel="Navigasi halaman laporan"
            />
          </div>
        </main>
      </div>
    </>
  );
}