import { useMemo, useState } from "react";
import useApiList, { toNumber } from "../../services/useApiList";
import { getApiErrorMessage, reportService } from "../../services/api";
import PaginationControls from "../../components/PaginationControls";
import { downloadReportWorkbook } from "../../services/reportExport";
import { useNavigate } from "react-router-dom";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import { FiSearch } from "react-icons/fi";
import { useAuth } from "../../auth/auth";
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

const assessmentTypeLabels = {
  REKRUTMEN: "Rekrutmen",
  STUDI_KONTRAK: "Karyawan Kontrak",
  PROMOSI_KADIV: "Promosi Kadiv",
};

function reviewLabel(review) {
  if (!review) return "Belum direview";
  if (review.action === "APPROVE") return "DISETUJUI";
  if (review.action === "REVISION") return "PERLU REVISI";
  if (review.action === "REJECT") return "DITOLAK";
  return review.action;
}

function normalizeDivisionReport(record) {
  const attendance = record.attendance_percentage;

  return {
    ...record,
    nama: record.employee?.name || "—",
    uniqueId: record.employee?.employee_code || "—",
    jenis: assessmentTypeLabels[record.assessment_type?.code] || record.assessment_type?.name || "—",
    skor: record.score_percentage == null ? "—" : `${Number(record.score_percentage).toFixed(2)}%`,
    skorNumerik: toNumber(record.score_percentage),
    totalMentah: toNumber(record.total_score),
    rataRata: toNumber(record.average_score),
    persenSkor: record.average_score == null ? "—" : `Rata-rata ${Number(record.average_score)}`,
    kehadiran: attendance == null ? "—" : `${attendance}%`,
    reviewKadiv: reviewLabel(record.kadiv_review),
    approvalManager: reviewLabel(record.manager_review),
    hasilAkhir: record.final_result || "—",
    statusBadge: statusLabels[record.status] || record.status || "—",
  };
}

export default function LaporanDivisi() {
  const navigate = useNavigate();
  const { user } = useAuth();

  // State untuk toggle sidebar responsif
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // State Filter & Search
  const [search, setSearch] = useState("");
  const [jenisFilter, setJenisFilter] = useState("Semua");
  const [statusFilter, setStatusFilter] = useState("Semua");
  const [currentPage, setCurrentPage] = useState(1);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  // Data Rekapitulasi Berkas
  const reportFilters = {
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(jenisFilter !== "Semua" ? { assessment_type_code: jenisFilter } : {}),
    ...(statusFilter !== "Semua" ? { status: statusFilter } : {}),
  };
  const {
    data: dataLaporan,
    pagination,
    isLoading: dataLaporanLoading,
    error: dataLaporanError,
  } = useApiList(
    reportService.list,
    { ...reportFilters, page: currentPage, per_page: 15 },
    normalizeDivisionReport,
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
    const attendanceValues = filteredData
      .filter((item) => item.attendance_percentage !== null && item.attendance_percentage !== undefined)
      .map((item) => Number(item.attendance_percentage))
      .filter(Number.isFinite);
    return attendanceValues.length
      ? `${(attendanceValues.reduce((total, value) => total + value, 0) / attendanceValues.length).toFixed(1)}%`
      : "—";
  }, [filteredData]);

  // Ekspor semua halaman laporan yang sesuai filter.
  const handleExportExcel = async () => {
    setIsExporting(true);
    setExportError("");

    try {
      const allReports = (await reportService.listAll(reportFilters)).map(normalizeDivisionReport);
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
      const rows = allReports.map((item) => [
        item.assessment_code,
        item.nama,
        item.uniqueId,
        item.jenis,
        item.skorNumerik,
        item.totalMentah,
        item.rataRata,
        item.kehadiran,
        item.reviewKadiv,
        item.approvalManager,
        item.hasilAkhir,
        item.statusBadge,
      ]);

      await downloadReportWorkbook("Laporan_Rekapitulasi_Asesmen_Kadiv.xlsx", headers, rows);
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
          .main-content-laporan {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          @media (max-width: 1024px) {
            .main-content-laporan {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0, boxSizing: "border-box", overflowX: "hidden" }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* MAIN CONTENT */}
        <main className="main-content-laporan" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
          <NavbarHeader 
            breadcrumbText={<>Lazismu &gt; Kepala Divisi &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Laporan Divisi</strong></>}
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />


          {/* CONTAINER KONTEN */}
          <div style={{ padding: "20px 24px", width: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "16px" }}>
            {dataLaporanLoading && <p role="status">Memuat laporan...</p>}
            {dataLaporanError && <Alert variant="error">{dataLaporanError}</Alert>}
            
            {/* BANNER ATAS & EXPORT BUTTON */}
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
              <div style={{ textAlign: "center", flex: 1 }}>
                <h2 style={{ margin: "0 0 6px 0", 
                  fontSize: "18px", 
                  color: "#0f172a", 
                  fontWeight: "bold", 
                  fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
                  letterSpacing: "normal"}}
              >Laporan &amp; Rekapitulasi Asesmen</h2>
                <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Laporan lengkap capaian penilaian nilai indikator, absensi amil, dan riwayat persetujuan akhir.</p>
              </div>
              <button type="button" onClick={handleExportExcel} disabled={isExporting || dataLaporanLoading} style={{ backgroundColor: "#16a34a", color: "white", border: "none", padding: "8px 16px", borderRadius: "8px", fontWeight: "bold", fontSize: "11px", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
                <span>📥</span> {isExporting ? "Menyiapkan ekspor..." : "Export Laporan ke Excel"}
              </button>
              {exportError && <Alert variant="error" style={{ flexBasis: "100%" }}>{exportError}</Alert>}
            </div>

            {/* KARTU RINGKASAN REKAPITULASI (3 STATS) */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px" }}>
              <div style={{ backgroundColor: "white", padding: "16px 20px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Total Berkas Asesmen</span>
                <h3 style={{ margin: "8px 0 4px 0", fontSize: "22px", fontWeight: "bold", color: "#0f172a" }}>{pagination?.total ?? 0}</h3>
                <span style={{ fontSize: "10px", color: "#94a3b8" }}>Sesuai filter yang dipilih</span>
              </div>

              <div style={{ backgroundColor: "white", padding: "16px 20px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Rata-Rata Nilai Indikator</span>
                <h3 style={{ margin: "8px 0 4px 0", fontSize: "22px", fontWeight: "bold", color: "#ea580c" }}>{averageScore}</h3>
                <span style={{ fontSize: "10px", color: "#94a3b8" }}>Rata-rata di halaman ini</span>
              </div>

              <div style={{ backgroundColor: "white", padding: "16px 20px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Rata-Rata Kehadiran Absensi</span>
                <h3 style={{ margin: "8px 0 4px 0", fontSize: "22px", fontWeight: "bold", color: "#16a34a" }}>{averageAttendance}</h3>
                <span style={{ fontSize: "10px", color: "#94a3b8" }}>Rata-rata di halaman ini</span>
              </div>
            </div>

            {/* AREA FILTER & SEARCH */}
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "14px 18px", border: "1px solid #e2e8f0", display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ position: "relative", flex: 1, minWidth: "200px" }}>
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
                  style={{ color:"#000000", width: "100%", padding: "7px 10px 7px 30px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", boxSizing: "border-box", backgroundColor: "#f8fafc" }}
                />
              </div>

              <select value={jenisFilter} onChange={(e) => {
                setJenisFilter(e.target.value);
                setCurrentPage(1);
              }} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "#f8fafc", color: "#334155" }}>
                <option value="Semua">Semua Jenis Asesmen</option>
                <option value="REKRUTMEN">Rekrutmen</option>
                <option value="STUDI_KONTRAK">Karyawan Kontrak</option>
                <option value="PROMOSI_KADIV">Promosi Kadiv</option>
              </select>

              <select value={statusFilter} onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "#f8fafc", color: "#334155" }}>
                <option value="Semua">Semua Status</option>
                {Object.entries(statusLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>

              <span style={{ color: "#475569", fontSize: "11px" }}>
                Divisi: {user?.division?.name || "Tidak ditetapkan"}
              </span>
            </div>

            {/* TABEL REKAPITULASI */}
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "16px", border: "1px solid #e2e8f0", overflowX: "auto" }}>
              <div style={{ width: "100%", overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px", textAlign: "left", minWidth: "750px" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", fontSize: "9px", fontWeight: "bold", textTransform: "uppercase" }}>
                      <th style={{ padding: "10px 8px" }}>ID</th>
                      <th style={{ padding: "10px 8px" }}>NAMA AMIL</th>
                      <th style={{ padding: "10px 8px" }}>JENIS</th>
                      <th style={{ padding: "10px 8px" }}>SKOR RESMI</th>
                      <th style={{ padding: "10px 8px" }}>RATA-RATA PENDUKUNG</th>
                      <th style={{ padding: "10px 8px" }}>KEHADIRAN</th>
                      <th style={{ padding: "10px 8px" }}>REVIEW KADIV</th>
                      <th style={{ padding: "10px 8px" }}>APPROVAL MANAGER</th>
                      <th style={{ padding: "10px 8px" }}>HASIL AKHIR</th>
                      <th style={{ padding: "10px 8px" }}>STATUS</th>
                      <th style={{ padding: "10px 8px", textAlign: "center" }}>DETAIL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredData.map((item, idx) => (
                      <tr key={idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "10px 8px", color: "#475569", fontWeight: "bold", fontSize: "10px" }}>{item.assessment_code}</td>
                        <td style={{ padding: "10px 8px" }}>
                          <strong style={{ display: "block", color: "#0f172a" }}>{item.nama}</strong>
                          <span style={{ color: "#94a3b8", fontSize: "9px" }}>{item.uniqueId}</span>
                        </td>
                        <td style={{ padding: "10px 8px" }}>
                          <span style={{
                            padding: "3px 8px", borderRadius: "6px", fontSize: "10px", fontWeight: "500", whiteSpace: "nowrap",
                            backgroundColor: item.jenis === "Rekrutmen" ? "#fff7ed" : item.jenis === "Karyawan Kontrak" ? "#f0f9ff" : "#faf5ff",
                            color: item.jenis === "Rekrutmen" ? "#c2410c" : item.jenis === "Karyawan Kontrak" ? "#0284c7" : "#9333ea",
                            border: `1px solid ${item.jenis === "Rekrutmen" ? "#ffedd5" : item.jenis === "Karyawan Kontrak" ? "#e0f2fe" : "#f3e8ff"}`
                          }}>
                            {item.jenis === "Karyawan Kontrak" ? "Karyawan Kontrak" : item.jenis}
                          </span>
                        </td>
                        <td style={{ padding: "10px 8px", fontWeight: "bold", color: "#0f172a" }}>
                          {item.skor ?? "—"}
                        </td>
                        <td style={{ padding: "10px 8px", color: "#64748b" }}>{item.persenSkor}</td>
                        <td style={{ padding: "10px 8px", color: "#16a34a", fontWeight: "bold" }}>{item.kehadiran}</td>
                        <td style={{ padding: "10px 8px", color: item.reviewKadiv === "DISETUJUI" ? "#334155" : "#c2410c", fontWeight: "500" }}>{item.reviewKadiv}</td>
                        <td style={{ padding: "10px 8px", color: item.approvalManager === "DISETUJUI" ? "#334155" : "#64748b" }}>{item.approvalManager}</td>
                        <td style={{ padding: "10px 8px", color: "#475569", maxWidth: "200px" }}>{item.hasilAkhir}</td>
                        <td style={{ padding: "10px 8px" }}>
                          <span style={{ backgroundColor: item.status === "DITOLAK" ? "#fef2f2" : item.status === "DISETUJUI" || item.status === "SELESAI" ? "#f0fdf4" : "#eff6ff", color: item.status === "DITOLAK" ? "#dc2626" : item.status === "DISETUJUI" || item.status === "SELESAI" ? "#16a34a" : "#2563eb", border: "1px solid #bfdbfe", padding: "3px 8px", borderRadius: "12px", fontSize: "9px", fontWeight: "bold", whiteSpace: "nowrap", display: "inline-block" }}>
                            {item.statusBadge}
                          </span>
                        </td>
                        <td style={{ padding: "10px 8px", textAlign: "center" }}>
                          <button 
                            onClick={() => {
                              navigate("/detail-asesmen", { state: { amil: item, assessmentId: item.id, from: "/kadiv/laporan" } });
                            }} 
                            style={{ background: "none", border: "none", color: "#64748b", fontSize: "14px", cursor: "pointer", fontWeight: "bold" }}
                          >
                            →
                          </button>
                        </td>
                      </tr>
                    ))}
                    {!dataLaporanLoading && !dataLaporanError && filteredData.length === 0 && (
                      <tr>
                        <td colSpan="10" style={{ padding: 18, textAlign: "center", color: "#64748b" }}>
                          Tidak ada laporan asesmen untuk filter yang dipilih.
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
        </main>

      </div>
    </>
  );
}