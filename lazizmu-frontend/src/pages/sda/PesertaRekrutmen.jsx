import { useState } from "react";
import { useNavigate } from "react-router-dom";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import { FiSearch } from "react-icons/fi";
import "../../styles/global.css";
import { assessmentService } from "../../services/api";
import useApiList, { normalizeAssessmentRecord } from "../../services/useApiList";
import DeleteDraftAction from "../../components/DeleteDraftAction";
import PaginationControls from "../../components/PaginationControls";
import AutoParticipantsPanel from "../../components/AutoParticipantsPanel";
import FormulirStatusBanner from "../../components/FormulirStatusBanner";
import Alert from "../../components/Alert";

export default function PenilaianRekrutmen() {
  const navigate = useNavigate();
  
  // STATE WAJIB UNTUK TOMBOL GARIS TIGA (HAMBURGER)
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("Semua Status");
  const [page, setPage] = useState(1);

  // Modal Flow States: 0 = Tutup, 1 = Upload Form, 2 = Preview Kartu Kandidat
  const [modalStep, setModalStep] = useState(0); 
  const [selectedFile, setSelectedFile] = useState(null);
  const [kategoriAsesmen, setKategoriAsesmen] = useState("recruitment");
  const [previewCandidates] = useState([]);
  const [actionError, setActionError] = useState("");
  const { data: asesmenList, pagination, isLoading, error: errorMessage, reload } = useApiList(
    assessmentService.list,
    {
      assessment_type: "REKRUTMEN",
      search: searchQuery.trim() || undefined,
      status: filterStatus === "Semua Status" ? undefined : filterStatus,
      page,
      per_page: 15,
    },
    normalizeAssessmentRecord,
  );
  const [deleteNotice, setDeleteNotice] = useState("");
  const handleDraftDeleted = (text) => {
    setDeleteNotice(text);
    reload();
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const handleProceedToPreview = (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setActionError("Pilih file Excel terlebih dahulu.");
      return;
    }
    setActionError("");
    setModalStep(2);
  };

  const handleFinalSaveFromPreview = () => {
    setActionError("Impor Excel belum tersedia di backend. File tidak dikirim dan tidak ada data yang diubah.");
  };

  const filteredData = asesmenList;

  const handleDownloadTemplate = () => {
    setActionError("Template Excel belum tersedia di backend.");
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
          .recruitment-page-content {
            min-width: 0;
          }
          .recruitment-mobile-cards {
            display: none;
          }
          @media (max-width: 900px) {
            .recruitment-page-content {
              padding: 18px 20px !important;
            }
            .recruitment-desktop-table {
              display: none !important;
            }
            .recruitment-mobile-cards {
              display: flex;
              flex-direction: column;
              gap: 12px;
            }
            .recruitment-page-heading {
              flex-wrap: wrap;
              justify-content: center !important;
            }
            .recruitment-page-heading > div:first-child {
              flex: 1 1 100%;
            }
            .recruitment-page-actions {
              width: 100%;
              flex-wrap: wrap;
              justify-content: center;
            }
            .recruitment-page-actions button {
              min-height: 44px;
              touch-action: manipulation;
            }
            .recruitment-card-actions {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 8px;
            }
            .recruitment-card-actions button {
              min-width: 0;
              min-height: 44px;
              white-space: normal;
              touch-action: manipulation;
            }
            .recruitment-indicator-grid {
              grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            }
          }
          @media (max-width: 600px) {
            .recruitment-page-content {
              padding: 12px !important;
            }
            .recruitment-page-heading {
              padding: 16px 14px !important;
            }
            .recruitment-page-heading > div:first-child {
              width: 100%;
              min-width: 0;
            }
            .recruitment-page-heading > div:first-child p {
              overflow-wrap: anywhere;
            }
            .recruitment-page-actions {
              flex-direction: column;
            }
            .recruitment-page-actions button {
              width: 100%;
              justify-content: center;
              white-space: normal !important;
            }
            .recruitment-filter-panel {
              align-items: stretch !important;
              padding: 12px !important;
            }
            .recruitment-filter-search,
            .recruitment-filter-status {
              width: 100%;
              min-width: 100% !important;
            }
            .recruitment-filter-search input {
              min-height: 44px;
              font-size: 16px !important;
            }
            .recruitment-filter-status {
              display: grid !important;
              grid-template-columns: auto minmax(0, 1fr);
            }
            .recruitment-filter-status select {
              min-width: 0;
              min-height: 44px;
              font-size: 16px !important;
            }
            .recruitment-card {
              padding: 14px !important;
            }
            .recruitment-card-fields {
              grid-template-columns: minmax(0, 1fr) !important;
            }
            .recruitment-modal-backdrop {
              padding: 12px !important;
              align-items: flex-start !important;
              overflow-y: auto;
            }
            .recruitment-upload-modal,
            .recruitment-preview-modal {
              width: 100% !important;
              max-width: 100% !important;
              max-height: calc(100vh - 24px) !important;
              max-height: calc(100dvh - 24px) !important;
              overflow-y: auto;
            }
            .recruitment-upload-modal {
              padding: 16px !important;
            }
            .recruitment-upload-grid {
              grid-template-columns: minmax(0, 1fr) !important;
            }
            .recruitment-modal input,
            .recruitment-modal select,
            .recruitment-modal button {
              min-height: 44px;
              font-size: 16px !important;
              touch-action: manipulation;
            }
            .recruitment-modal textarea {
              font-size: 16px !important;
            }
            .recruitment-modal-close {
              min-width: 40px;
              flex-shrink: 0;
            }
            .recruitment-modal-actions {
              flex-wrap: wrap;
            }
            .recruitment-modal-actions button {
              flex: 1 1 140px;
              justify-content: center;
            }
            .recruitment-preview-header,
            .recruitment-preview-footer {
              flex-wrap: wrap;
              gap: 10px;
            }
            .recruitment-upload-modal > div:first-child h3,
            .recruitment-preview-header h3 {
              flex: 1 1 0;
              min-width: 0;
              overflow-wrap: anywhere;
            }
            .recruitment-preview-notice {
              flex-wrap: wrap;
              gap: 8px;
            }
            .recruitment-preview-footer {
              padding: 12px !important;
            }
            .recruitment-preview-footer > span {
              flex: 1 1 100%;
            }
            .recruitment-preview-body {
              padding: 14px !important;
              min-height: 0;
            }
          }
          @media (max-width: 430px) {
            .recruitment-psych-test-grid {
              grid-template-columns: minmax(0, 1fr) !important;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0 }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* AREA UTAMA */}
        <main className="main-content-area" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "visible" }}>
          
          {/* TOP HEADER */}
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Penilaian Rekrutmen Karyawan Baru</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />

          {/* KONTEN UTAMA */}
          <div className="recruitment-page-content" style={{ padding: "24px 32px", width: "100%", boxSizing: "border-box" }}>
            
            <div className="recruitment-page-heading" style={{ backgroundColor: "white", borderRadius: "12px", padding: "20px 24px", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "12px", width: "100%", boxSizing: "border-box" }}>
              <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", width: "100%" }}>
                <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: "999px", backgroundColor: "#fc6c0d", color: "white", fontSize: "11px", fontWeight: 800, marginBottom: "6px" }}>Objek: Rekrutmen</span>
                <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Penilaian SDA Rekrutmen</h2>
                <p style={{ margin: 0, color: "#64748b", fontSize: "11px" }}>Evaluasi calon amil baru berdasarkan hasil tes psikotes, AIK, wawancara mendalam, dan observasi.</p>
              </div>
              <div className="recruitment-page-actions" style={{ display: "flex", gap: "8px" }}>
                <button onClick={() => setModalStep(1)} style={{ backgroundColor: "#16a34a", color: "white", border: "none", padding: "9px 14px", borderRadius: "10px", fontWeight: "bold", fontSize: "11px", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
                  📊 Upload Excel
                </button>
                <button onClick={() => navigate("/penilaian", { state: { assessmentType: "REKRUTMEN", from: "/rekrutmen" } })} style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "9px 16px", borderRadius: "10px", fontWeight: "bold", fontSize: "11px", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
                  <span>+</span> Input Penilaian Baru
                </button>
              </div>
            </div>

            <FormulirStatusBanner assessmentTypeCode="REKRUTMEN" />

            <AutoParticipantsPanel assessmentTypeCode="REKRUTMEN" />

            {/* FILTER SEARCH & STATUS (DISESUAIKAN SEPERTI HALAMAN DATA KARYAWAN) */}
            <div className="recruitment-filter-panel" style={{ backgroundColor: "white", borderRadius: "12px", padding: "14px 20px", border: "1px solid #e2e8f0", marginBottom: "20px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", width: "100%", boxSizing: "border-box", position: "relative", zIndex: 50, overflow: "visible" }}>
              <div className="recruitment-filter-search" style={{ flex: 1, position: "relative", minWidth: "220px" }}>
                <span style={{ 
                    position: "absolute", 
                    left: "12px", 
                    top: "50%", 
                    transform: "translateY(-50%)", 
                    color: "#94a3b8", 
                    fontSize: "11px",
                    display: "flex",
                    alignItems: "center"
                  }}><FiSearch aria-hidden="true" /></span>
                <input 
                  type="text" 
                  placeholder="Cari nama, kode amil, atau kode asesmen..." 
                  value={searchQuery}
                  maxLength={100}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  style={{ backgroundColor: "#ffffff", width: "100%", padding: "8px 12px 8px 32px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", boxSizing: "border-box", color: "#0f172a" }}
                />
              </div>

              <div className="recruitment-filter-status" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <label style={{ fontSize: "11px", color: "#64748b", fontWeight: "bold" }}>Status:</label>
                <select value={filterStatus} onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setPage(1);
                }} style={{ padding: "8px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a" }}>
                  <option value="Semua Status">Semua Status</option>
                  <option value="DRAFT">Draft</option>
                  <option value="DIAJUKAN">Diajukan</option>
                  <option value="REVIEW_KADIV">Review Kadiv</option>
                  <option value="REVIEW_MANAGER">Review Manager</option>
                  <option value="PERLU_REVISI">Perlu Revisi</option>
                  <option value="DISETUJUI">Disetujui</option>
                  <option value="DITOLAK">Ditolak</option>
                  <option value="SELESAI">Selesai</option>
                </select>
              </div>
            </div>

            {errorMessage && <Alert variant="error">{errorMessage}</Alert>}
            {actionError && <Alert variant="error">{actionError}</Alert>}
            {deleteNotice && <Alert variant="success" onClose={() => {}}>{deleteNotice}</Alert>}
            {isLoading && <p role="status">Memuat penilaian...</p>}
            <div className="recruitment-desktop-table" style={{ backgroundColor: "white", borderRadius: "12px", border: "1px solid #e2e8f0", overflow: "hidden", width: "100%", boxSizing: "border-box" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "11px" }}>
                <thead>
                  <tr style={{ backgroundColor: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", textTransform: "uppercase", fontSize: "9px", fontWeight: "bold" }}>
                    <th style={{ padding: "12px 16px" }}>ID ASESMEN</th>
                    <th style={{ padding: "12px 16px" }}>NAMA AMIL</th>
                    <th style={{ padding: "12px 16px" }}>UNIQUE ID</th>
                    <th style={{ padding: "12px 16px" }}>PERIODE</th>
                    <th style={{ padding: "12px 16px" }}>SKOR SDA</th>
                    <th style={{ padding: "12px 16px" }}>KEHADIRAN</th>
                    <th style={{ padding: "12px 16px" }}>STATUS ALUR</th>
                    <th style={{ padding: "12px 16px", textAlign: "right" }}>AKSI</th>
                  </tr>
                </thead>
                <tbody>
                  {!isLoading && !errorMessage && filteredData.length === 0 && (
                    <tr><td colSpan="8" style={{ padding: 20, textAlign: "center", color: "#64748b" }}>Belum ada data penilaian.</td></tr>
                  )}
                  {filteredData.map((item) => (
                    <tr key={item.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "12px 16px", fontWeight: "bold", color: "#c2410c", whiteSpace: "nowrap" }}>{item.assessmentCode || item.id}</td>
                      <td style={{ padding: "12px 16px" }}>
                        <strong style={{ color: "#0f172a", display: "block", fontSize: "12px" }}>{item.nama}</strong>
                        <span style={{ color: "#64748b", fontSize: "10px" }}>{item.posisi}</span>
                      </td>
                      <td style={{ padding: "12px 16px", color: "#475569", whiteSpace: "nowrap" }}>{item.uniqueId}</td>
                      <td style={{ padding: "12px 16px", color: "#475569" }}>{item.periode}</td>
                      <td style={{ padding: "12px 16px", fontWeight: "bold", color: "#2563eb" }}>{item.skor}</td>
                      <td style={{ padding: "12px 16px", color: "#16a34a", fontWeight: "bold" }}>{item.kehadiran}</td>
                      <td style={{ padding: "12px 16px", whiteSpace: "nowrap" }}>
                        <span style={{
                          padding: "4px 10px", borderRadius: "12px", fontSize: "10px", fontWeight: "bold", display: "inline-block",
                          backgroundColor: "#fff3cd", color: "#856404"
                        }}>
                          ● {item.status}
                        </span>
                      </td>
                      <td style={{ padding: "12px 16px", textAlign: "right", whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px" }}>
                          <button onClick={() => navigate("/detail-asesmen", { state: { amil: item, menu: "rekrutmen" } })} style={{ backgroundColor: "#f1f5f9", border: "1px solid #cbd5e1", padding: "5px 12px", borderRadius: "8px", fontSize: "11px", cursor: "pointer", fontWeight: "bold", color: "#334155" }}>
                            Detail
                          </button>
                          <button onClick={() => navigate("/penilaian", { state: { amil: item, assessmentType: "REKRUTMEN", from: "/rekrutmen" } })} style={{ backgroundColor: "#fff7ed", border: "1px solid #fdba74", padding: "5px 12px", borderRadius: "8px", fontSize: "11px", cursor: "pointer", fontWeight: "bold", color: "#c2410c" }}>
                            Edit
                          </button>
<DeleteDraftAction item={item} onDeleted={handleDraftDeleted} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="recruitment-mobile-cards">
              {isLoading && <p role="status">Memuat data...</p>}
              {!isLoading && errorMessage && <Alert variant="error">{errorMessage}</Alert>}
              {!isLoading && !errorMessage && filteredData.length === 0 && (
                <p style={{ margin: 0, padding: "20px", textAlign: "center", color: "#64748b", backgroundColor: "white", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                  Belum ada data penilaian.
                </p>
              )}
              {filteredData.map((item) => (
                <article
                  className="recruitment-card"
                  key={item.id}
                  style={{ backgroundColor: "white", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "16px", minWidth: 0 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", flexWrap: "wrap", marginBottom: "12px" }}>
                    <div style={{ minWidth: 0 }}>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>ID Asesmen</span>
                      <strong style={{ color: "#c2410c", fontSize: "13px", overflowWrap: "anywhere" }}>{item.assessmentCode || item.id}</strong>
                    </div>
                    <span style={{ padding: "5px 10px", borderRadius: "12px", fontSize: "10px", fontWeight: "bold", display: "inline-block", backgroundColor: "#fff3cd", color: "#856404", overflowWrap: "anywhere" }}>
                      ● {item.status}
                    </span>
                  </div>

                  <div style={{ marginBottom: "12px", minWidth: 0 }}>
                    <h3 style={{ margin: "0 0 4px", color: "#0f172a", fontSize: "15px", overflowWrap: "anywhere" }}>{item.nama || "—"}</h3>
                    <p style={{ margin: 0, color: "#64748b", overflowWrap: "anywhere" }}>{item.posisi || "—"}</p>
                  </div>

                  <div className="recruitment-card-fields" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "10px", borderTop: "1px solid #f1f5f9", borderBottom: "1px solid #f1f5f9", padding: "12px 0", marginBottom: "12px" }}>
                    <div style={{ minWidth: 0 }}>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Unique ID</span>
                      <span style={{ color: "#334155", overflowWrap: "anywhere" }}>{item.uniqueId || "—"}</span>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Periode</span>
                      <span style={{ color: "#334155", overflowWrap: "anywhere" }}>{item.periode || "—"}</span>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Skor SDA</span>
                      <strong style={{ color: "#2563eb", overflowWrap: "anywhere" }}>{item.skor ?? "—"}</strong>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Kehadiran</span>
                      <strong style={{ color: "#16a34a", overflowWrap: "anywhere" }}>{item.kehadiran || "—"}</strong>
                    </div>
                  </div>

                  <div className="recruitment-card-actions">
                    <button type="button" onClick={() => navigate("/detail-asesmen", { state: { amil: item, menu: "rekrutmen" } })} aria-label={`Detail asesmen ${item.id}`} style={{ backgroundColor: "#f1f5f9", border: "1px solid #cbd5e1", padding: "8px 12px", borderRadius: "8px", fontSize: "11px", cursor: "pointer", fontWeight: "bold", color: "#334155" }}>
                      Detail
                    </button>
                    <button type="button" onClick={() => navigate("/penilaian", { state: { amil: item, assessmentType: "REKRUTMEN", from: "/rekrutmen" } })} aria-label={`Edit asesmen ${item.id}`} style={{ backgroundColor: "#fff7ed", border: "1px solid #fdba74", padding: "8px 12px", borderRadius: "8px", fontSize: "11px", cursor: "pointer", fontWeight: "bold", color: "#c2410c" }}>
                      Edit
                    </button>
<DeleteDraftAction item={item} onDeleted={handleDraftDeleted} />
                  </div>
                </article>
              ))}
            </div>
            <PaginationControls
              pagination={pagination}
              isLoading={isLoading}
              onPageChange={setPage}
              itemLabel="asesmen rekrutmen"
            />

          </div>
        </main>

        {/* MODAL STEP 1: UPLOAD FORM */}
        {modalStep === 1 && (
          <div className="recruitment-modal-backdrop" style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.6)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000, padding: "16px", overflowY: "auto" }}>
            <div className="recruitment-modal recruitment-upload-modal" style={{ backgroundColor: "white", borderRadius: "16px", width: "100%", maxWidth: "600px", padding: "24px", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)", boxSizing: "border-box", textAlign: "left", position: "relative" }}>
              
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e2e8f0", paddingBottom: "12px", marginBottom: "16px" }}>
                <h3 style={{ margin: 0, fontSize: "14px", color: "#0f172a", fontWeight: "bold" }}>Upload &amp; Import Berkas Excel Penilaian</h3>
                <button className="recruitment-modal-close" onClick={() => setModalStep(0)} style={{ background: "none", border: "none", fontSize: "16px", cursor: "pointer", color: "#64748b" }}>✕</button>
              </div>

              <form onSubmit={handleProceedToPreview} style={{ display: "flex", flexDirection: "column", gap: "14px", fontSize: "11px" }}>
                <div style={{ backgroundColor: "#fff7ed", border: "1px solid #ffedd5", padding: "10px 14px", borderRadius: "10px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <span style={{ color: "#ff5722", fontSize: "16px" }}>📄</span>
                    <p style={{ margin: 0, color: "#9a3412", fontSize: "11px" }}>Gunakan format template resmi Lazismu agar struktur data terbaca akurat.</p>
                  </div>
                  <button type="button" onClick={handleDownloadTemplate} style={{ 
                    backgroundColor: "#ffffff", 
                    color: "#020202",           
                    border: "none",
                    padding: "6px 12px",
                    borderRadius: "8px",
                    cursor: "pointer",
                    fontSize: "11px",
                    fontWeight: "bold",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px"
                       }}>
                    ↓ Template
                  </button>
                </div>

                <div className="recruitment-upload-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>KATEGORI ASESMEN</label>
                    <select 
                      value={kategoriAsesmen} 
                      onChange={(e) => setKategoriAsesmen(e.target.value)} 
                      style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", backgroundColor: "white", fontSize: "11px", color: "#334155" }}
                    >
                      <option value="Rekrutmen Calon Amil">Rekrutmen Calon Amil</option>
                      <option value="Karyawan Kontrak">Karyawan Kontrak</option>
                      <option value="Promosi Kepala Divisi">Promosi Kepala Divisi</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>NAMA PERIODE</label>
                  </div>
                </div>

                <label htmlFor="dashboard-excel-input" style={{ border: "2px dashed #ff5722", borderRadius: "10px", padding: "24px 16px", textAlign: "center", backgroundColor: "#fffcfb", cursor: "pointer", display: "block", marginTop: "10px" }}>
                  <div style={{ fontSize: "24px", color: "#ff5722", marginBottom: "6px" }}>☁️</div>
                  <strong style={{ display: "block", color: "#0f172a", fontSize: "12px", marginBottom: "4px" }}>
                    {selectedFile ? `File Dipilih: ${selectedFile.name}` : "Tarik & Lepaskan File Excel ke Sini"}
                  </strong>
                  <span style={{ color: "#64748b", fontSize: "10px" }}>atau klik untuk memilih file dari komputer</span>
                  <input id="dashboard-excel-input" type="file" accept=".xlsx, .xls" onChange={handleFileChange} style={{ display: "none" }} />
                </label>

                <div className="recruitment-modal-actions" style={{ display: "flex", justifyContent: "flex-end", gap: "8px", borderTop: "1px solid #e2e8f0", paddingTop: "14px", marginTop: "10px" }}>
                  <button type="button" onClick={() => setModalStep(0)} style={{ backgroundColor: "#94a3b8", color: "white", border: "none", padding: "8px 16px", borderRadius: "10px", fontWeight: "bold", cursor: "pointer" }}>
                    Batal
                  </button>
                  <button type="submit" style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "8px 18px", borderRadius: "10px", fontWeight: "bold", cursor: "pointer" }}>
                    Periksa &amp; Preview Data →
                  </button>
                </div>
              </form>

            </div>
          </div>
        )}

        {/* STEP 2: MODAL PREVIEW KARTU KANDIDAT */}
        {modalStep === 2 && (
          <div className="recruitment-modal-backdrop" style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.6)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000, padding: "16px" }}>
            <div className="recruitment-modal recruitment-preview-modal" style={{ backgroundColor: "white", borderRadius: "16px", width: "100%", maxWidth: "800px", maxHeight: "90vh", display: "flex", flexDirection: "column", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)", boxSizing: "border-box" }}>
              
              <div className="recruitment-preview-header" style={{ padding: "16px 20px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0, fontSize: "14px", color: "#0f172a", fontWeight: "bold" }}>
                  Konfirmasi Import Excel
                </h3>
                <button className="recruitment-modal-close" onClick={() => setModalStep(0)} style={{ background: "none", border: "none", fontSize: "16px", cursor: "pointer", color: "#64748b" }}>✕</button>
              </div>

              <div className="recruitment-preview-body" style={{ padding: "20px", overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: "16px", fontSize: "11px" }}>
                
                <div className="recruitment-preview-notice" style={{ backgroundColor: "#f0fdf4", border: "1px solid #bbf7d0", padding: "10px 14px", borderRadius: "10px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ color: "#16a34a", fontSize: "16px" }}>✓</span>
                    <p style={{ margin: 0, color: "#166534", fontSize: "11px" }}>
                      Server akan memvalidasi berkas setelah konfirmasi impor.
                    </p>
                  </div>
                  <span style={{ backgroundColor: "#dcfce7", color: "#15803d", padding: "4px 8px", borderRadius: "8px", fontWeight: "bold", fontSize: "10px", border: "1px solid #86efac" }}>
                    Menunggu API
                  </span>
                </div>

                {previewCandidates.length === 0 && (
                  <p style={{ color: "#64748b" }}>Preview isi file belum tersedia. File tidak dikirim ke backend.</p>
                )}
                {previewCandidates.map((cand, index) => (
                  <div key={cand.id} style={{ border: "1px solid #cbd5e1", borderRadius: "12px", padding: "16px", backgroundColor: "#ffffff" }}>
                    
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #f1f5f9", paddingBottom: "10px", marginBottom: "12px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <div style={{ backgroundColor: "#ffedd5", color: "#c2410c", width: "24px", height: "24px", borderRadius: "50%", display: "flex", justifyContent: "center", alignItems: "center", fontWeight: "bold", fontSize: "11px" }}>
                          {index + 1}
                        </div>
                        <div>
                          <h4 style={{ margin: 0, fontSize: "13px", color: "#0f172a" }}>{cand.nama}</h4>
                          <span style={{ fontSize: "10px", color: "#64748b" }}>{cand.posisiInfo}</span>
                        </div>
                      </div>
                      <div style={{ fontSize: "11px", fontWeight: "bold", color: "#475569" }}>
                        Skor Total: <span style={{ color: "#c2410c", fontSize: "13px" }}>{cand.skorTotal}</span>
                      </div>
                    </div>

                    <div style={{ marginBottom: "12px" }}>
                      <strong style={{ fontSize: "10px", color: "#475569", textTransform: "uppercase", display: "block", marginBottom: "6px" }}>
                        1. PENILAIAN ANGKA INDIKATOR (1-10)
                      </strong>
                      <div className="recruitment-indicator-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px" }}>
                        <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "8px", textAlign: "center", border: "1px solid #e2e8f0" }}>
                          <span style={{ fontSize: "9px", color: "#64748b", fontWeight: "bold", display: "block" }}>KOMITMEN</span>
                          <strong style={{ fontSize: "14px", color: "#0f172a" }}>{cand.indikator.komitmen}</strong>
                        </div>
                        <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "8px", textAlign: "center", border: "1px solid #e2e8f0" }}>
                          <span style={{ fontSize: "9px", color: "#64748b", fontWeight: "bold", display: "block" }}>LOYALITAS</span>
                          <strong style={{ fontSize: "14px", color: "#0f172a" }}>{cand.indikator.loyalitas}</strong>
                        </div>
                        <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "8px", textAlign: "center", border: "1px solid #e2e8f0" }}>
                          <span style={{ fontSize: "9px", color: "#64748b", fontWeight: "bold", display: "block" }}>EMPATI</span>
                          <strong style={{ fontSize: "14px", color: "#0f172a" }}>{cand.indikator.empati}</strong>
                        </div>
                        <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "8px", textAlign: "center", border: "1px solid #e2e8f0" }}>
                          <span style={{ fontSize: "9px", color: "#64748b", fontWeight: "bold", display: "block" }}>INISIATIF</span>
                          <strong style={{ fontSize: "14px", color: "#0f172a" }}>{cand.indikator.inisiatif}</strong>
                        </div>
                      </div>
                    </div>

                    <div style={{ marginBottom: "12px" }}>
                      <strong style={{ fontSize: "10px", color: "#475569", textTransform: "uppercase", display: "block", marginBottom: "6px" }}>
                        2. HASIL TES PSIKOTES &amp; KOGNITIF
                      </strong>
                      <div className="recruitment-psych-test-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                        <div style={{ backgroundColor: "#f0f9ff", padding: "8px 10px", borderRadius: "8px", border: "1px solid #bae6fd" }}>
                          <strong style={{ color: "#0369a1", display: "block" }}>DISC Profile:</strong>
                          <span style={{ color: "#334155" }}>{cand.psikotes.disc}</span>
                        </div>
                        <div style={{ backgroundColor: "#f0f9ff", padding: "8px 10px", borderRadius: "8px", border: "1px solid #bae6fd" }}>
                          <strong style={{ color: "#0369a1", display: "block" }}>Tes Kreaplin:</strong>
                          <span style={{ color: "#334155" }}>{cand.psikotes.kreaplin}</span>
                        </div>
                        <div style={{ backgroundColor: "#f0f9ff", padding: "8px 10px", borderRadius: "8px", border: "1px solid #bae6fd" }}>
                          <strong style={{ color: "#0369a1", display: "block" }}>Tes Pengetahuan AIK:</strong>
                          <span style={{ color: "#334155" }}>{cand.psikotes.aik}</span>
                        </div>
                        <div style={{ backgroundColor: "#f0f9ff", padding: "8px 10px", borderRadius: "8px", border: "1px solid #bae6fd" }}>
                          <strong style={{ color: "#0369a1", display: "block" }}>Kognitif &amp; Analitis:</strong>
                          <span style={{ color: "#334155" }}>{cand.psikotes.kognitif}</span>
                        </div>
                      </div>
                    </div>

                    <div style={{ marginBottom: "12px" }}>
                      <strong style={{ fontSize: "10px", color: "#475569", textTransform: "uppercase", display: "block", marginBottom: "6px" }}>
                        3. RINGKASAN JAWABAN WAWANCARA
                      </strong>
                      <div style={{ backgroundColor: "#f8fafc", padding: "10px", borderRadius: "8px", border: "1px solid #e2e8f0", color: "#334155" }}>
                        <p style={{ margin: "0 0 3px 0" }}><strong>Deskripsi Diri:</strong> {cand.wawancara.deskripsi}</p>
                        <p style={{ margin: "0 0 3px 0" }}><strong>Prestasi &amp; Minat:</strong> {cand.wawancara.prestasi}</p>
                        <p style={{ margin: "0 0 3px 0" }}><strong>Pemecahan Masalah:</strong> {cand.wawancara.pemecahan}</p>
                        <p style={{ margin: 0 }}><strong>Pemahaman AIK &amp; Lazismu:</strong> {cand.wawancara.aikLazismu}</p>
                      </div>
                    </div>

                    <div style={{ backgroundColor: "#fffbebe6", border: "1px solid #fef3c7", padding: "8px 12px", borderRadius: "8px" }}>
                      <strong style={{ color: "#b45309" }}>Catatan Rekomendasi Excel: </strong>
                      <span style={{ color: "#92400e" }}>{cand.rekomendasi}</span>
                    </div>

                  </div>
                ))}

              </div>

              <div className="recruitment-preview-footer" style={{ padding: "14px 20px", borderTop: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#f8fafc" }}>
                <span style={{ fontSize: "10px", color: "#64748b" }}>
                  Impor akan diproses oleh backend setelah file dikirim.
                </span>
                <div className="recruitment-preview-actions" style={{ display: "flex", gap: "8px" }}>
                  <button type="button" onClick={() => setModalStep(1)} style={{ backgroundColor: "white", border: "1px solid #cbd5e1", padding: "8px 14px", borderRadius: "10px", fontWeight: "bold", fontSize: "11px", cursor: "pointer", color: "#475569" }}>
                    Batal
                  </button>
                  <button type="button" onClick={handleFinalSaveFromPreview} style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "8px 16px", borderRadius: "10px", fontWeight: "bold", fontSize: "11px", cursor: "pointer" }}>
                    Impor belum tersedia
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

      </div>
    </>
  );
}