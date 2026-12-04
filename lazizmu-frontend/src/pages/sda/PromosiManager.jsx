import { useState } from "react";
import { useNavigate } from "react-router-dom";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import { FiSearch } from "react-icons/fi";
import "../../styles/global.css";

const promotionStatusLabels = {
  DRAFT: "Draft",
  DIAJUKAN: "Diajukan",
  REVIEW_KADIV: "Review Kadiv",
  REVIEW_MANAGER: "Review Manager",
  PERLU_REVISI: "Perlu Revisi",
  DISETUJUI: "Disetujui Manager",
  DITOLAK: "Ditolak",
  SELESAI: "Selesai",
};

export default function PromosiManager() {
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("Semua Status");
  const [modalStep, setModalStep] = useState(0);
  const [kategoriAsesmen, setKategoriAsesmen] = useState("promotion");
  const [namaPeriode, setNamaPeriode] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadMessage, setUploadMessage] = useState("");

  const promosiList = [];
  const isLoading = false;
  const error = "Jenis asesmen Promosi Manager belum didukung backend.";

  const filteredData = promosiList.filter((item) => {
    const matchSearch =
      String(item.nama || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      String(item.id || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      String(item.posisi || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchStatus =
      filterStatus === "Semua Status" || item.status === filterStatus;

    return matchSearch && matchStatus;
  });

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
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0 }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* AREA UTAMA */}
        <main className="main-content-area" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "visible" }}>
          
          {/* TOP HEADER */}
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Promosi Manager</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />

          {/* KONTEN UTAMA */}
          <div style={{ padding: "24px 32px", width: "100%", boxSizing: "border-box", overflow: "visible" }}>
            
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "20px 24px", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "12px", width: "100%", boxSizing: "border-box" }}>
              <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", width: "100%" }}>
                <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Evaluasi &amp; Promosi Manager Eksekutif</h2>
                <p style={{ margin: 0, color: "#64748b", fontSize: "11px" }}>Pengajuan pejabat struktural/Kepala Divisi menuju posisi Manager Eksekutif, dengan fokus divisi asal dan rekam jejak kepemimpinan lintas divisi.</p>
              </div>
              
              <div style={{ display: "flex", gap: "8px" }}>
                <button type="button" disabled title="Jenis asesmen ini belum didukung backend." style={{ backgroundColor: "#94a3b8", color: "white", border: "none", padding: "8px 16px", borderRadius: "6px", fontWeight: "bold", fontSize: "11px", cursor: "not-allowed", display: "flex", alignItems: "center", gap: "6px" }}>
                  <span>+</span> Input belum tersedia
                </button>
                <button type="button" onClick={() => { setUploadMessage(""); setModalStep(1); }} style={{ backgroundColor: "#16a34a", color: "white", border: "none", padding: "7px 14px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
                  📊 Upload Excel
                </button>
              </div>
            </div>
            <div role="status" style={{ backgroundColor: "#fff7ed", border: "1px solid #fed7aa", color: "#9a3412", borderRadius: "8px", padding: "10px 14px", marginBottom: "20px", fontSize: "11px" }}>
              Backend saat ini hanya mendukung jenis asesmen REKRUTMEN, STUDI_KONTRAK, dan PROMOSI_KADIV. Alur Promosi Manager belum tersedia; file Excel tidak dikirim.
            </div>

            {/* FILTER SEARCH & STATUS (Diposisikan agar card filter memiliki ruang ke bawah yang lapang dan zIndex maksimal) */}
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "16px 20px", border: "1px solid #e2e8f0", marginBottom: "20px", display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap", width: "100%", boxSizing: "border-box", position: "relative", zIndex: 1 }}>
              <div style={{ flex: 1, position: "relative", minWidth: "220px" }}>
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
                  placeholder="Cari berdasarkan nama, ID, atau posisi..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ color:"#000000", backgroundColor:"#ffffff", width: "100%", padding: "7px 10px 7px 30px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", boxSizing: "border-box" }}
                />
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "6px", position: "relative" }}>
                <label style={{ fontSize: "11px", color: "#64748b", fontWeight: "bold" }}>Filter Status:</label>
                <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", cursor: "pointer" }}>
                  <option value="Semua Status">Semua Status</option>
                  {Object.entries(promotionStatusLabels).map(([status, label]) => (
                    <option key={status} value={status}>{label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "10px", border: "1px solid #e2e8f0", overflow: "visible", width: "100%", boxSizing: "border-box", position: "relative", zIndex: 1 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "11px" }}>
                <thead>
                  <tr style={{ backgroundColor: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", textTransform: "uppercase", fontSize: "9px", fontWeight: "bold" }}>
                    <th style={{ padding: "10px 16px" }}>ID PROMOSI</th>
                    <th style={{ padding: "10px 16px" }}>NAMA KANDIDAT</th>
                    <th style={{ padding: "10px 16px" }}>DIVISI ASAL</th>
                    <th style={{ padding: "10px 16px" }}>MASA JABAT KADIV</th>
                    <th style={{ padding: "10px 16px" }}>SKOR KEPEMIMPINAN</th>
                    <th style={{ padding: "10px 16px" }}>STATUS PENGAJUAN</th>
                    <th style={{ padding: "10px 16px", textAlign: "right" }}>AKSI</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading && <tr><td colSpan="7" style={{ padding: "24px 16px", textAlign: "center" }}>Memuat data...</td></tr>}
                  {!isLoading && error && <tr><td colSpan="7" role="alert" style={{ padding: "24px 16px", textAlign: "center", color: "#b91c1c" }}>{error}</td></tr>}
                  {!isLoading && !error && filteredData.length === 0 && (
                    <tr>
                      <td colSpan="7" style={{ padding: "24px 16px", textAlign: "center", color: "#64748b" }}>
                        "Belum ada data promosi Manager."
                      </td>
                    </tr>
                  )}
                  {!isLoading && !error && filteredData.map((item) => (
                    <tr key={item.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "12px 16px", fontWeight: "bold", color: "#c2410c" }}>
                        {item.assessment_code || item.id}
                      </td>
                      <td style={{ padding: "12px 16px" }}>{item.nama || "—"}</td>
                      <td style={{ padding: "12px 16px" }}>{item.divisi || "—"}</td>
                      <td style={{ padding: "12px 16px" }}>{item.posisi || "—"}</td>
                      <td style={{ padding: "12px 16px", fontWeight: "bold" }}>{item.skor || "—"}</td>
                      <td style={{ padding: "12px 16px" }}>{item.status}</td>
                      <td style={{ padding: "12px 16px", textAlign: "right" }}>
                        <button
                          type="button"
                          onClick={() => navigate("/detail-asesmen", { state: { amil: item } })}
                          style={{ backgroundColor: "#f1f5f9", border: "1px solid #cbd5e1", padding: "4px 10px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", cursor: "pointer", color: "#334155" }}
                        >
                          Detail
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

          </div>
        </main>

         {/* MODAL STEP 1: UPLOAD FORM EXCEL */}
        {modalStep === 1 && (
          <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.6)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 20000, padding: "16px", overflowY: "auto" }}>
            <div style={{ backgroundColor: "white", borderRadius: "10px", width: "100%", maxWidth: "600px", maxHeight: "calc(100vh - 32px)", overflowY: "auto", padding: "24px 24px 30px 24px", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)", boxSizing: "border-box", textAlign: "left", position: "relative" }}>
              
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
                {uploadMessage && <p role="status" style={{ margin: 0, color: "#b45309" }}>{uploadMessage}</p>}

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>JABATAN TUJUAN</label>
                    <select value={kategoriAsesmen} onChange={(e) => setKategoriAsesmen(e.target.value)} style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", fontSize: "11px", color: "#334155" }}>
                      <option value="promotion">Manager Eksekutif</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#0f172a", display: "block", marginBottom: "4px" }}>NAMA PERIODE</label>
                    <input type="text" placeholder="Nama periode" value={namaPeriode} onChange={(e) => setNamaPeriode(e.target.value)} required style={{ backgroundColor: "#ffffff", width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                </div>
                <p style={{ margin: 0, color: "#64748b", fontSize: "10px" }}>
                  Fokus berkas: Divisi Asal, Masa Jabatan Kadiv, dan rekam jejak kepemimpinan lintas divisi. Informasi ini belum dikirim atau disimpan karena endpoint impor Manager belum tersedia.
                </p>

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
          <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.6)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 20000, padding: "16px" }}>
            <div style={{ backgroundColor: "white", borderRadius: "10px", width: "100%", maxWidth: "800px", maxHeight: "90vh", display: "flex", flexDirection: "column", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)", boxSizing: "border-box" }}>
              
              <div style={{ padding: "16px 20px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0, fontSize: "14px", color: "#0f172a", fontWeight: "bold" }}>
                  Konfirmasi Import Excel
                </h3>
                <button onClick={() => setModalStep(0)} style={{ background: "none", border: "none", fontSize: "16px", cursor: "pointer", color: "#64748b" }}>✕</button>
              </div>

              <div style={{ padding: "20px", overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: "16px", fontSize: "11px" }}>
                {uploadMessage && <p role="status" style={{ color: "#b45309" }}>{uploadMessage}</p>}
                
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