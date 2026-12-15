import { useState } from "react";
import useApiList, { normalizeAssessmentRecord } from "../../services/useApiList";
import { assessmentService } from "../../services/api";
import { useNavigate } from "react-router-dom";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import DeleteDraftAction from "../../components/DeleteDraftAction";
import PaginationControls from "../../components/PaginationControls";
import AutoParticipantsPanel from "../../components/AutoParticipantsPanel";
import FormulirStatusBanner from "../../components/FormulirStatusBanner";
import { FiSearch } from "react-icons/fi";
import "../../styles/global.css";
import Alert from "../../components/Alert";

export default function KaryawanKontrak() {
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("Semua Status");
  const [page, setPage] = useState(1);
  const [modalStep, setModalStep] = useState(0);
  const [kategoriAsesmen, setKategoriAsesmen] = useState("study");
  const [namaPeriode, setNamaPeriode] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadMessage, setUploadMessage] = useState("");

  const { data: studiList, pagination, isLoading, error, reload } = useApiList(
    assessmentService.list,
    {
      assessment_type: "STUDI_KONTRAK",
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

  const filteredData = studiList;

  const handleFileChange = (event) => {
    setSelectedFile(event.target.files?.[0] ?? null);
    setUploadMessage("");
  };

  const handleProceedToPreview = (event) => {
    event.preventDefault();
    if (!selectedFile) {
      setUploadMessage("Pilih file Excel terlebih dahulu.");
      return;
    }

    setUploadMessage("");
    setModalStep(2);
  };

  const handleDownloadTemplate = () => {
    setUploadMessage("Unduh template belum tersedia karena endpoint backend belum tersedia.");
  };

  const handleFinalSaveFromPreview = () => {
    setUploadMessage("Endpoint impor Excel belum tersedia. File tidak dikirim dan tidak ada data yang diubah.");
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
          .contract-page-content {
            min-width: 0;
          }
          .contract-mobile-cards {
            display: none;
          }
          @media (max-width: 900px) {
            .contract-page-content {
              padding: 18px 20px !important;
            }
            .contract-mobile-cards {
              display: flex;
              flex-direction: column;
              gap: 12px;
            }
            .contract-card-actions button {
              min-height: 44px;
              touch-action: manipulation;
            }
            .contract-desktop-table {
              display: none;
            }
          }
          @media (max-width: 600px) {
            .contract-page-content {
              padding: 12px !important;
            }
            .contract-header-actions {
              width: 100%;
              flex-wrap: wrap;
            }
            .contract-header-actions button {
              min-height: 44px;
              flex: 1 1 140px;
              justify-content: center;
              touch-action: manipulation;
            }
            .contract-filters {
              padding: 12px !important;
              align-items: stretch !important;
            }
            .contract-search {
              min-width: 100% !important;
            }
            .contract-filter-status {
              width: 100%;
              flex-wrap: wrap;
            }
            .contract-filter-status select {
              min-height: 40px;
              flex: 1;
            }
            .contract-employee-card {
              padding: 14px !important;
            }
            .contract-card-actions button {
              min-height: 44px;
              flex: 1;
              justify-content: center;
              touch-action: manipulation;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0 }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* AREA UTAMA */}
        <main className="main-content-area" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
          {/* TOP HEADER */}
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Karyawan Kontrak</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />

          {/* KONTEN UTAMA */}
          <div className="contract-page-content" style={{ padding: "24px 32px", width: "100%", boxSizing: "border-box" }}>
            
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "20px 24px", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "12px", width: "100%", boxSizing: "border-box" }}>
              <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", width: "100%" }}>
                <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: "999px", backgroundColor: "#fc6c0d", color: "white", fontSize: "11px", fontWeight: 800, marginBottom: "6px" }}>Objek: Karyawan Kontrak</span>
                <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Penilaian SDA Karyawan Kontrak</h2>
                <p style={{ margin: 0, color: "#64748b", fontSize: "11px" }}>Penilaian akhir karyawan sebelum ditetapkan sebagai pegawai kontrak resmi Lazismu.</p>
              </div>

              <div className="contract-header-actions" style={{ display: "flex", gap: "8px" }}>
                <button
                  onClick={() =>
                    navigate("/penilaian", {
                      state: {
                        assessmentType: "Evaluasi Masa Studi",
                        from: "/karyawan-kontrak",
                      },
                    })
                  }
                  style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "8px 16px", borderRadius: "6px", fontWeight: "bold", fontSize: "11px", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}
                >
                  <span>+</span> Input Evaluasi Baru
                </button>
                <button type="button" onClick={() => setModalStep(1)} style={{ backgroundColor: "#16a34a", color: "white", border: "none", padding: "7px 14px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
                  📊 Upload Excel
                </button>
              </div>
            </div>

            <FormulirStatusBanner assessmentTypeCode="STUDI_KONTRAK" />

            <AutoParticipantsPanel assessmentTypeCode="STUDI_KONTRAK" />

            <div className="contract-filters" style={{ backgroundColor: "white", borderRadius: "10px", padding: "14px 20px", border: "1px solid #e2e8f0", marginBottom: "20px", display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap", width: "100%", boxSizing: "border-box" }}>
              <div className="contract-search" style={{ flex: 1, position: "relative", minWidth: "220px" }}>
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
                  placeholder="Cari nama, kode amil, kode asesmen, atau posisi..." 
                  value={searchQuery}
                  maxLength={100}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  style={{ backgroundColor:"#ffffff", width: "100%", padding: "7px 10px 7px 30px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", boxSizing: "border-box" }}
                />
              </div>

              <div className="contract-filter-status" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <label style={{ fontSize: "11px", color: "#64748b", fontWeight: "bold" }}>Filter Status:</label>
                <select value={filterStatus} onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setPage(1);
                }} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white" }}>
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

            {deleteNotice && <Alert variant="success" onClose={() => {}}>{deleteNotice}</Alert>}
            <div className="contract-desktop-table" style={{ backgroundColor: "white", borderRadius: "10px", border: "1px solid #e2e8f0", overflow: "hidden", width: "100%", boxSizing: "border-box" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "11px" }}>
                <thead>
                  <tr style={{ backgroundColor: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", textTransform: "uppercase", fontSize: "9px", fontWeight: "bold" }}>
                    <th style={{ padding: "10px 16px" }}>ID EVALUASI</th>
                    <th style={{ padding: "10px 16px" }}>NAMA AMIL</th>
                    <th style={{ padding: "10px 16px" }}>MASA STUDI / UJI COBA</th>
                    <th style={{ padding: "10px 16px" }}>SKOR AKHIR</th>
                    <th style={{ padding: "10px 16px" }}>KEHADIRAN</th>
                    <th style={{ padding: "10px 16px" }}>STATUS</th>
                    <th style={{ padding: "10px 16px", textAlign: "right" }}>AKSI</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading && <tr><td colSpan="7">Memuat data...</td></tr>}
                  {!isLoading && error && <tr><td colSpan="7"><Alert variant="error">{error}</Alert></td></tr>}
                  {!isLoading && !error && filteredData.length === 0 && <tr><td colSpan="7">Belum ada data evaluasi.</td></tr>}
                  {filteredData.map((item) => (
                    <tr key={item.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "12px 16px", fontWeight: "bold", color: "#c2410c", whiteSpace: "nowrap" }}>{item.assessmentCode || item.id}</td>
                      <td style={{ padding: "12px 16px" }}>
                        <strong style={{ color: "#0f172a", display: "block", fontSize: "12px" }}>{item.nama}</strong>
                        <span style={{ color: "#64748b", fontSize: "10px" }}>{item.posisi}</span>
                      </td>
                      <td style={{ padding: "12px 16px", color: "#475569" }}>{item.masaStudi}</td>
                      <td style={{ padding: "12px 16px", fontWeight: "bold", color: "#2563eb" }}>{item.skor}</td>
                      <td style={{ padding: "12px 16px", color: "#16a34a", fontWeight: "bold" }}>{item.kehadiran}</td>
                      <td style={{ padding: "12px 16px", whiteSpace: "nowrap" }}>
                        <span style={{
                          padding: "3px 8px", borderRadius: "10px", fontSize: "10px", fontWeight: "bold", display: "inline-block",
                          backgroundColor: ["DISETUJUI", "SELESAI"].includes(item.status) ? "#dcfce7" : "#fff3cd",
                          color: ["DISETUJUI", "SELESAI"].includes(item.status) ? "#15803d" : "#856404"
                        }}>
                          ● {item.status}
                        </span>
                      </td>
                      <td style={{ padding: "12px 16px", textAlign: "right", whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px" }}>
                          <button onClick={() => navigate("/detail-asesmen", { state: { amil: item, menu: "studi" } })} style={{ backgroundColor: "#f1f5f9", border: "1px solid #cbd5e1", padding: "4px 10px", borderRadius: "6px", fontSize: "11px", cursor: "pointer", fontWeight: "bold", color: "#334155" }}>
                            Detail
                          </button>
                          <button onClick={() => navigate("/penilaian", { state: { amil: item, assessmentType: "STUDI_KONTRAK", from: "/karyawan-kontrak" } })} style={{ backgroundColor: "#fff7ed", border: "1px solid #fdba74", padding: "4px 10px", borderRadius: "6px", fontSize: "11px", cursor: "pointer", fontWeight: "bold", color: "#c2410c" }}>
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

            <div className="contract-mobile-cards">
              {isLoading && <p role="status">Memuat data...</p>}
              {!isLoading && error && <Alert variant="error">{error}</Alert>}
              {!isLoading && !error && filteredData.length === 0 && (
                <p style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px", color: "#64748b", textAlign: "center", border: "1px solid #e2e8f0" }}>
                  Belum ada data evaluasi.
                </p>
              )}
              {filteredData.map((item) => (
                <article
                  className="contract-employee-card"
                  key={item.id}
                  style={{ backgroundColor: "white", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "16px", boxSizing: "border-box", minWidth: 0 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap", marginBottom: "10px" }}>
                    <div>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px", fontWeight: "bold", textTransform: "uppercase" }}>ID Evaluasi</span>
                      <strong style={{ color: "#c2410c", fontSize: "14px" }}>{item.assessmentCode || item.id}</strong>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px", fontWeight: "bold", textTransform: "uppercase" }}>Skor Akhir</span>
                      <strong style={{ color: "#2563eb", fontSize: "16px" }}>{item.skor ?? "—"}</strong>
                    </div>
                  </div>

                  <div style={{ marginBottom: "12px" }}>
                    <strong style={{ display: "block", color: "#0f172a", fontSize: "14px", overflowWrap: "anywhere" }}>{item.nama || "—"}</strong>
                    <span style={{ display: "block", color: "#64748b", fontSize: "11px", marginTop: "3px", overflowWrap: "anywhere" }}>
                      {item.posisi || "Jabatan tidak tersedia"}{item.divisi ? ` · ${item.divisi}` : ""}
                    </span>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "10px", marginBottom: "14px" }}>
                    <div style={{ backgroundColor: "#f8fafc", borderRadius: "7px", padding: "10px", minWidth: 0 }}>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px" }}>Masa studi / uji coba</span>
                      <strong style={{ display: "block", color: "#334155", fontSize: "12px", marginTop: "3px", overflowWrap: "anywhere" }}>{item.masaStudi || "—"}</strong>
                    </div>
                    <div style={{ backgroundColor: "#f8fafc", borderRadius: "7px", padding: "10px", minWidth: 0 }}>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px" }}>Kehadiran</span>
                      <strong style={{ display: "block", color: "#16a34a", fontSize: "12px", marginTop: "3px", overflowWrap: "anywhere" }}>{item.kehadiran ?? "—"}</strong>
                    </div>
                    <div style={{ gridColumn: "1 / -1" }}>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "4px" }}>Status evaluasi</span>
                      <span style={{
                        display: "inline-block",
                        padding: "4px 9px",
                        borderRadius: "10px",
                        fontSize: "11px",
                        fontWeight: "bold",
                        backgroundColor: ["DISETUJUI", "SELESAI"].includes(item.status) ? "#dcfce7" : "#fff3cd",
                        color: ["DISETUJUI", "SELESAI"].includes(item.status) ? "#15803d" : "#856404",
                        overflowWrap: "anywhere",
                      }}>
                        {item.status || "—"}
                      </span>
                    </div>
                  </div>

                  <div className="contract-card-actions" style={{ display: "flex", gap: "8px", borderTop: "1px solid #e2e8f0", paddingTop: "12px" }}>
                    <button
                      onClick={() => navigate("/detail-asesmen", { state: { amil: item, menu: "studi" } })}
                      style={{ backgroundColor: "#f1f5f9", border: "1px solid #cbd5e1", padding: "7px 12px", borderRadius: "6px", fontSize: "11px", cursor: "pointer", fontWeight: "bold", color: "#334155" }}
                    >
                      Detail
                    </button>
                    <button
                      onClick={() => navigate("/penilaian", { state: { amil: item, assessmentType: "STUDI_KONTRAK", from: "/karyawan-kontrak" } })}
                      style={{ backgroundColor: "#fff7ed", border: "1px solid #fdba74", padding: "7px 12px", borderRadius: "6px", fontSize: "11px", cursor: "pointer", fontWeight: "bold", color: "#c2410c" }}
                    >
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
              itemLabel="asesmen kontrak"
            />

          </div>
        </main>

         {/* MODAL STEP 1: UPLOAD FORM EXCEL */}
        {modalStep === 1 && (
          <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.6)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000, padding: "16px", overflowY: "auto" }}>
            <div style={{ backgroundColor: "white", borderRadius: "10px", width: "100%", maxWidth: "600px", padding: "24px 24px 30px 24px", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)", boxSizing: "border-box", textAlign: "left", position: "relative" }}>
              
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e2e8f0", paddingBottom: "12px", marginBottom: "16px" }}>
                <h3 style={{ margin: 0, fontSize: "14px", color: "#0f172a", fontWeight: "bold" }}>Upload &amp; Import Berkas Excel Penilaian</h3>
                <button onClick={() => setModalStep(0)} style={{ background: "none", border: "none", fontSize: "16px", cursor: "pointer", color: "#64748b" }}>✕</button>
              </div>

              <form onSubmit={handleProceedToPreview} style={{ display: "flex", flexDirection: "column", gap: "14px", fontSize: "11px" }}>
                <div style={{ backgroundColor: "#fff7ed", border: "1px solid #ffedd5", padding: "10px 14px", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <span style={{ color: "#ff5722", fontSize: "16px" }}>📄</span>
                    <p style={{ margin: 0, color: "#9a3412", fontSize: "11px" }}>Gunakan format template resmi Lazismu agar struktur data terbaca akurat.</p>
                  </div>
                  <button type="button" onClick={handleDownloadTemplate} style={{ backgroundColor: "#ffffff", color: "#020202", border: "none", padding: "5px 12px", borderRadius: "6px", cursor: "pointer", fontSize: "12px", fontWeight: "bold", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    ↓ Template
                  </button>
                </div>
                {uploadMessage && <Alert variant="warning" style={{ margin: 0 }}>{uploadMessage}</Alert>}

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>KATEGORI ASESMEN</label>
                    <select value={kategoriAsesmen} onChange={(e) => setKategoriAsesmen(e.target.value)} style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", fontSize: "11px", color: "#334155" }}>
                      <option value="recruitment">Rekrutmen Calon Amil</option>
                      <option value="study">Karyawan Kontrak</option>
                      <option value="promotion">Promosi Kepala Divisi</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#0f172a", display: "block", marginBottom: "4px" }}>NAMA PERIODE</label>
                    <input type="text" placeholder="Nama periode" value={namaPeriode} onChange={(e) => setNamaPeriode(e.target.value)} required style={{ backgroundColor: "#ffffff", width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                </div>

                <label htmlFor="dashboard-excel-input" style={{ border: "2px dashed #ff5722", borderRadius: "8px", padding: "24px 16px", textAlign: "center", backgroundColor: "#fffcfb", cursor: "pointer", display: "block", marginTop: "10px" }}>
                  <div style={{ fontSize: "24px", color: "#ff5722", marginBottom: "6px" }}>☁️</div>
                  <strong style={{ display: "block", color: "#0f172a", fontSize: "12px", marginBottom: "4px" }}>
                    {selectedFile ? `File Dipilih: ${selectedFile.name}` : "Tarik & Lepaskan File Excel ke Sini"}
                  </strong>
                  <span style={{ color: "#64748b", fontSize: "10px" }}>atau klik untuk memilih file dari komputer</span>
                  <input id="dashboard-excel-input" type="file" accept=".xlsx, .xls" onChange={handleFileChange} style={{ display: "none" }} />
                </label>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", borderTop: "1px solid #e2e8f0", paddingTop: "14px", marginTop: "10px" }}>
                  <button type="button" onClick={() => setModalStep(0)} style={{ backgroundColor: "#94a3b8", color: "white", border: "none", padding: "7px 14px", borderRadius: "6px", fontWeight: "bold", cursor: "pointer" }}>
                    Batal
                  </button>
                  <button type="submit" style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "7px 16px", borderRadius: "6px", fontWeight: "bold", cursor: "pointer" }}>
                    Periksa &amp; Preview Data →
                  </button>
                </div>
              </form>

            </div>
          </div>
        )}

        {/* MODAL STEP 2: PREVIEW KANDIDAT EXCEL */}
        {modalStep === 2 && (
          <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.6)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000, padding: "16px" }}>
            <div style={{ backgroundColor: "white", borderRadius: "10px", width: "100%", maxWidth: "800px", maxHeight: "90vh", display: "flex", flexDirection: "column", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)", boxSizing: "border-box" }}>
              
              <div style={{ padding: "16px 20px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0, fontSize: "14px", color: "#0f172a", fontWeight: "bold" }}>
                  Konfirmasi Import Excel
                </h3>
                <button onClick={() => setModalStep(0)} style={{ background: "none", border: "none", fontSize: "16px", cursor: "pointer", color: "#64748b" }}>✕</button>
              </div>

              <div style={{ padding: "20px", overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: "16px", fontSize: "11px" }}>
                {uploadMessage && <Alert variant="warning">{uploadMessage}</Alert>}
                
                <div style={{ backgroundColor: "#f0fdf4", border: "1px solid #bbf7d0", padding: "10px 14px", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ color: "#16a34a", fontSize: "16px" }}>✓</span>
                    <p style={{ margin: 0, color: "#166534", fontSize: "11px" }}>
                      Upload belum tersedia karena endpoint impor backend belum tersedia.
                    </p>
                  </div>
                  <span style={{ backgroundColor: "#dcfce7", color: "#15803d", padding: "3px 8px", borderRadius: "6px", fontWeight: "bold", fontSize: "10px", border: "1px solid #86efac" }}>
                    Belum tersedia
                  </span>
                </div>

                <p style={{ color: "#64748b" }}>
                  {selectedFile?.name || "Pilih file sebelum melanjutkan."} hanya dipilih di perangkat ini dan tidak akan dikirim.
                </p>

              </div>

              <div style={{ padding: "14px 20px", borderTop: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#f8fafc" }}>
                <span style={{ fontSize: "10px", color: "#64748b" }}>
                  Impor hanya dianggap berhasil setelah server menerima dan memproses file.
                </span>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button type="button" onClick={() => setModalStep(1)} style={{ backgroundColor: "white", border: "1px solid #cbd5e1", padding: "7px 14px", borderRadius: "6px", fontWeight: "bold", fontSize: "11px", cursor: "pointer", color: "#475569" }}>
                    Batal
                  </button>
                  <button type="button" onClick={handleFinalSaveFromPreview} style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "7px 16px", borderRadius: "6px", fontWeight: "bold", cursor: "pointer" }}>
                    Upload belum tersedia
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
