import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import { FiSearch } from "react-icons/fi";
import "../../styles/global.css";
import {
  assessmentTypeService,
  divisionService,
  employeeService,
  getApiErrorMessage,
  unwrapApiList,
} from "../../services/api";
import useApiList from "../../services/useApiList";
import PaginationControls from "../../components/PaginationControls";
import { canStartAssessment, getScopeForEmployeeStatus } from "../../services/participantScope";
import {
  EMPLOYEE_STATUS_OPTIONS,
  getEmployeeStatusCategory,
  getEmployeeStatusLabel,
  listEmployeesByStatusCategory,
  resolveStatusForSave,
} from "../../services/employeeStatus";
import Alert from "../../components/Alert";

const mapEmployee = (employee) => ({
  ...employee,
  databaseId: employee.id,
  id: employee.employee_code || employee.employee_number || employee.id,
  nama: employee.name || employee.nama || "",
  posisi: employee.position || employee.posisi || "",
  division_id: String(employee.division_id ?? employee.division?.id ?? ""),
  divisi: employee.division?.name || employee.division_name || employee.divisi || "",
  status: employee.status || "",
  tglMulai: (employee.start_date || employee.tglMulai || "").slice(0, 10),
  kontak: employee.phone || employee.kontak || "",
  email: employee.email || "",
  gender: employee.gender || "",
  kampus: employee.education || employee.kampus || "",
  catatan: employee.notes || employee.catatan || "",
});

const employeePayload = (employee) => ({
  employee_code: employee.employee_code.trim(),
  name: employee.nama.trim(),
  position: employee.posisi.trim(),
  division_id: Number(employee.division_id),
  status: employee.status,
  gender: employee.gender,
  start_date: employee.tglMulai || null,
  email: employee.email.trim() || null,
  phone: employee.kontak.trim() || null,
  education: employee.kampus.trim() || null,
  notes: employee.catatan.trim() || null,
});

// Filter "Karyawan Kontrak" juga mencakup data lama berstatus "Karyawan Studi".
const listEmployees = (params) => listEmployeesByStatusCategory(employeeService.list, params);

export default function DataKaryawan() {
  const navigate = useNavigate();
  // Jenis asesmen yang terdaftar di API (mis. PROMOSI_MANAGER setelah migrasi dijalankan).
  const [registeredCodes, setRegisteredCodes] = useState(null);
  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(() => assessmentTypeService.list())
      .then((response) => {
        const types = response?.data?.data;
        if (active && Array.isArray(types)) setRegisteredCodes(types.map((type) => type.code));
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  // Jenis penilaian ditentukan otomatis dari status hubungan kerja karyawan.
  const startAssessmentFor = (item) => {
    const scope = getScopeForEmployeeStatus(item?.status);
    if (!canStartAssessment(scope, registeredCodes)) return;
    navigate("/penilaian", {
      state: { amil: item, assessmentType: scope.code, from: "/data-karyawan" },
    });
  };
  const assessmentActionTitle = (item) => {
    const scope = getScopeForEmployeeStatus(item?.status);
    if (!scope) return `Status "${getEmployeeStatusLabel(item?.status)}" tidak mengikuti asesmen`;
    return canStartAssessment(scope, registeredCodes)
      ? `Buat asesmen ${scope.label}`
      : `Jenis asesmen ${scope.label} belum tersedia di sistem`;
  };
  const canStartFor = (item) => canStartAssessment(getScopeForEmployeeStatus(item?.status), registeredCodes);

  // 1. STATE WAJIB UNTUK TOMBOL GARIS TIGA (HAMBURGER)
  const [sidebarOpen, setSidebarOpen] = useState(false);
  
  // Filter State
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("Semua Status");
  const [filterDivisi, setFilterDivisi] = useState("Semua Divisi");
  const [page, setPage] = useState(1);

  const [divisions, setDivisions] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const [divisionError, setDivisionError] = useState("");
  const [actionError, setActionError] = useState("");
  const employeeQuery = useApiList(listEmployees, {
    search: searchQuery.trim() || undefined,
    status: filterStatus === "Semua Status" ? undefined : filterStatus,
    division_id: filterDivisi === "Semua Divisi" ? undefined : Number(filterDivisi),
    page,
    per_page: 15,
  }, mapEmployee);
  const karyawanList = employeeQuery.data;
  const isLoading = employeeQuery.isLoading;
  const dataError = employeeQuery.error || divisionError || actionError;

  // Modal Control States
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedProfil, setSelectedProfil] = useState(null);
  const [selectedEdit, setSelectedEdit] = useState(null);

  // Form State untuk Tambah Karyawan Baru (Dengan Default Divisi SDA Sesuai Foto)
  const [newKaryawan, setNewKaryawan] = useState({
    employee_code: "",
    nama: "",
    posisi: "",
    division_id: "",
    status: "Calon Karyawan",
    gender: "Laki-laki",
    tglMulai: new Date().toISOString().split("T")[0],
    email: "",
    kontak: "",
    kampus: "",
    catatan: ""
  });

  useEffect(() => {
    let active = true;
    divisionService.list()
      .then((divisionResponse) => {
        if (!active) return;
        setDivisions(unwrapApiList(divisionResponse.data));
      })
      .catch((error) => {
        if (active) setDivisionError(getApiErrorMessage(error, "Gagal memuat data divisi."));
      })
    return () => {
      active = false;
    };
  }, []);

  const handleSaveNewKaryawan = async (e) => {
    e.preventDefault();
    setActionError("");
    if (!newKaryawan.employee_code.trim() || !newKaryawan.nama.trim() || !newKaryawan.posisi.trim() || !newKaryawan.division_id) {
      setActionError("Kode karyawan, nama, posisi, dan divisi wajib diisi.");
      return;
    }
    if (newKaryawan.employee_code.trim().length > 30) {
      setActionError("Kode karyawan maksimal 30 karakter.");
      return;
    }

    setIsSaving(true);
    try {
      await employeeService.create(employeePayload(newKaryawan));
      await employeeQuery.reload();
      setShowAddModal(false);
      setNewKaryawan({
        employee_code: "", nama: "", posisi: "", division_id: divisions[0] ? String(divisions[0].id) : "",
        status: "Calon Karyawan", gender: "Laki-laki",
        tglMulai: new Date().toISOString().split("T")[0],
        email: "", kontak: "", kampus: "", catatan: ""
      });
    } catch (error) {
      setActionError(getApiErrorMessage(error, "Gagal menambahkan data karyawan."));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEditKaryawan = async (e) => {
    e.preventDefault();
    setActionError("");
    setIsSaving(true);
    try {
      await employeeService.update(
        selectedEdit.databaseId,
        employeePayload(selectedEdit),
      );
      await employeeQuery.reload();
      setSelectedEdit(null);
    } catch (error) {
      setActionError(getApiErrorMessage(error, "Gagal memperbarui data karyawan."));
    } finally {
      setIsSaving(false);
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
          .employee-page-content {
            min-width: 0;
          }
          .employee-mobile-cards {
            display: none;
          }
          @media (max-width: 900px) {
            .employee-page-content {
              padding: 18px 20px !important;
            }
            .employee-page-heading {
              flex-wrap: wrap;
            }
            .employee-page-heading > div:first-child {
              flex: 1 1 100%;
            }
            .employee-page-heading > button {
              min-height: 44px;
              margin: 0 auto;
              justify-content: center;
              touch-action: manipulation;
            }
            .employee-desktop-table {
              display: none !important;
            }
            .employee-mobile-cards {
              display: flex;
              flex-direction: column;
              gap: 12px;
            }
            .employee-card-actions {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 8px;
            }
            .employee-card-actions button {
              min-width: 0;
              min-height: 44px;
              touch-action: manipulation;
            }
            .employee-filter-search input,
            .employee-filter-select select,
            .employee-modal input,
            .employee-modal select,
            .employee-modal textarea {
              min-height: 44px;
              font-size: 14px !important;
            }
            .employee-modal-close,
            .employee-modal-actions button {
              min-height: 44px;
              touch-action: manipulation;
            }
            .employee-form-grid-3 {
              grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            }
          }
          @media (max-width: 600px) {
            .employee-page-content {
              padding: 12px !important;
            }
            .employee-page-heading {
              padding: 16px 14px !important;
            }
            .employee-page-heading > button {
              width: 100%;
              white-space: normal !important;
            }
            .employee-filter-panel {
              padding: 12px !important;
              align-items: stretch !important;
            }
            .employee-filter-search,
            .employee-filter-select {
              width: 100%;
              min-width: 100% !important;
              display: grid !important;
              grid-template-columns: auto minmax(0, 1fr);
            }
            .employee-filter-select select {
              width: 100%;
              min-width: 0;
              min-height: 44px;
              font-size: 16px !important;
            }
            .employee-filter-search input {
              min-height: 44px;
              font-size: 16px !important;
            }
            .employee-card {
              padding: 14px !important;
            }
            .employee-form-grid-2,
            .employee-form-grid-3 {
              grid-template-columns: minmax(0, 1fr) !important;
            }
            .employee-modal-backdrop {
              padding: 12px !important;
              overflow-y: auto;
              align-items: flex-start !important;
            }
            .employee-modal {
              width: 100% !important;
              max-height: calc(100vh - 24px) !important;
              max-height: calc(100dvh - 24px) !important;
              overflow-y: auto !important;
              margin: auto 0;
              padding: 16px !important;
            }
            .employee-modal input,
            .employee-modal select,
            .employee-modal textarea {
              min-height: 44px;
              font-size: 16px !important;
              max-width: 100%;
            }
            .employee-modal-close {
              min-width: 40px;
              min-height: 40px;
              flex-shrink: 0;
              touch-action: manipulation;
            }
            .employee-modal-actions {
              flex-wrap: wrap;
            }
            .employee-modal-actions button {
              flex: 1 1 140px;
              min-height: 44px;
              justify-content: center;
              touch-action: manipulation;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0 }}>
        
        {/* PANGGIL SIDEBAR DENGAN PROPS RESPONSIF */}
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* AREA UTAMA */}
        <main className="main-content-area" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
          
          {/* PANGGIL NAVBAR HEADER DENGAN TOMBOL TOGGLE */}
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Data Karyawan &amp; Calon</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />

          {/* KONTEN UTAMA */}
          <div className="employee-page-content" style={{ padding: "24px 32px", width: "100%", boxSizing: "border-box" }}>
            
            <div className="employee-page-heading" style={{ backgroundColor: "white", borderRadius: "12px", padding: "20px 24px", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", width: "100%", boxSizing: "border-box" }}>
              <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", width: "100%" }}>
                <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Data Karyawan &amp; Calon Amil</h2>
                <p style={{ margin: 0, color: "#64748b", fontSize: "11px" }}>Kelola data calon amil baru, karyawan masa studi, amil kontrak, hingga kandidat Kepala Divisi Lazismu.</p>
              </div>
              <button onClick={() => setShowAddModal(true)} style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "9px 18px", borderRadius: "10px", fontWeight: "bold", fontSize: "11px", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", whiteSpace: "nowrap" }}>
                <span>+</span> Tambah Karyawan / Calon
              </button>
            </div>

            {/* FILTER SEARCH, STATUS, & DIVISI */}
            <div className="employee-filter-panel" style={{ backgroundColor: "white", borderRadius: "12px", padding: "14px 20px", border: "1px solid #e2e8f0", marginBottom: "20px", display: "flex", gap: "12px", alignItems: "center", width: "100%", boxSizing: "border-box", flexWrap: "wrap" }}>
              <div className="employee-filter-search" style={{ flex: 1, position: "relative", minWidth: "220px" }}>
               <span
                style={{
                  position: "absolute",
                  left: "12px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#94a3b8",
                  fontSize: "11px",
                  display: "flex",
                  alignItems: "center",
                }}
              >
                <FiSearch aria-hidden="true" />
              </span>
                <input 
                  type="text" 
                  placeholder="Cari berdasarkan nama, Unique ID, posisi, atau kampus..." 
                  value={searchQuery}
                  maxLength={100}
                  onChange={(e) => {
                    setPage(1);
                    setSearchQuery(e.target.value);
                  }}
                  style={{ width: "100%", padding: "8px 12px 8px 32px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", boxSizing: "border-box", backgroundColor: "white", color: "#0f172a" }}
                />
              </div>

              <div className="employee-filter-select" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <label style={{ fontSize: "11px", color: "#64748b", fontWeight: "bold" }}>Status:</label>
                <select value={filterStatus} onChange={(e) => { setPage(1); setFilterStatus(e.target.value); }} style={{ padding: "8px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a" }}>
                  <option value="Semua Status">Semua Status</option>
                  {EMPLOYEE_STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              </div>

              <div className="employee-filter-select" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <label style={{ fontSize: "11px", color: "#64748b", fontWeight: "bold" }}>Divisi:</label>
                <select value={filterDivisi} onChange={(e) => { setPage(1); setFilterDivisi(e.target.value); }} style={{ padding: "8px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a" }}>
                  <option value="Semua Divisi">Semua Divisi</option>
                  {divisions.map((division) => (
                    <option key={division.id} value={String(division.id)}>
                      {division.name || division.nama}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {dataError && <Alert variant="error">{dataError}</Alert>}

            {/* TABEL DATA KARYAWAN */}
            <div className="employee-desktop-table" style={{ backgroundColor: "white", borderRadius: "12px", border: "1px solid #e2e8f0", overflow: "hidden", width: "100%", boxSizing: "border-box" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "11px" }}>
                <thead>
                  <tr style={{ backgroundColor: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", textTransform: "uppercase", fontSize: "9px", fontWeight: "bold" }}>
                    <th style={{ padding: "12px 16px" }}>UNIQUE ID</th>
                    <th style={{ padding: "12px 16px" }}>NAMA LENGKAP</th>
                    <th style={{ padding: "12px 16px" }}>POSISI &amp; DIVISI</th>
                    <th style={{ padding: "12px 16px" }}>STATUS AMIL</th>
                    <th style={{ padding: "12px 16px" }}>TGL MULAI</th>
                    <th style={{ padding: "12px 16px" }}>KONTAK</th>
                    <th style={{ padding: "12px 16px", textAlign: "center" }}>AKSI</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading && (
                    <tr><td colSpan="7" style={{ padding: 20, textAlign: "center" }}>Memuat data karyawan...</td></tr>
                  )}
                  {!isLoading && !dataError && karyawanList.length === 0 && (
                    <tr><td colSpan="7" style={{ padding: 20, textAlign: "center", color: "#64748b" }}>Belum ada data karyawan.</td></tr>
                  )}
                  {karyawanList.map((item) => (
                    <tr key={item.databaseId} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "12px 16px", fontWeight: "bold", color: "#c2410c", whiteSpace: "nowrap" }}>{item.id}</td>
                      <td style={{ padding: "12px 16px" }}>
                        <strong style={{ color: "#0f172a", display: "block", fontSize: "12px" }}>{item.nama}</strong>
                        <span style={{ color: "#64748b", fontSize: "10px" }}>{item.kampus}</span>
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <strong style={{ color: "#334155", display: "block" }}>{item.posisi}</strong>
                        <span style={{ color: "#64748b", fontSize: "10px" }}>{item.divisi}</span>
                      </td>
                      <td style={{ padding: "12px 16px", whiteSpace: "nowrap" }}>
                        <span style={{
                          padding: "4px 10px", borderRadius: "12px", fontSize: "10px", fontWeight: "bold", display: "inline-block",
                          backgroundColor: getEmployeeStatusCategory(item.status) === "Calon Karyawan" ? "#fef3c7" : getEmployeeStatusCategory(item.status) === "Karyawan Kontrak" ? "#dcfce7" : "#f1f5f9",
                          color: getEmployeeStatusCategory(item.status) === "Calon Karyawan" ? "#b45309" : getEmployeeStatusCategory(item.status) === "Karyawan Kontrak" ? "#15803d" : "#334155"
                        }}>
                          {getEmployeeStatusLabel(item.status)}
                        </span>
                      </td>
                      <td style={{ padding: "12px 16px", color: "#475569", whiteSpace: "nowrap" }}>{item.tglMulai}</td>
                      <td style={{ padding: "12px 16px" }}>
                        <div style={{ color: "#334155" }}>{item.kontak}</div>
                        <div style={{ color: "#64748b", fontSize: "10px" }}>{item.email}</div>
                      </td>
                      <td style={{ padding: "12px 16px", textAlign: "center", whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", justifyContent: "center", gap: "6px" }}>
                          <button onClick={() => setSelectedProfil(item)} title="Lihat Profil" style={{ backgroundColor: "#f1f5f9", border: "1px solid #cbd5e1", width: "28px", height: "28px", borderRadius: "8px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "#475569" }}>👁️</button>
                          <button onClick={() => setSelectedEdit({ ...item, originalStatus: item.status })} title="Edit Data" style={{ backgroundColor: "#f1f5f9", border: "1px solid #cbd5e1", width: "28px", height: "28px", borderRadius: "8px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "#475569" }}>✏️</button>
                          <button type="button" onClick={() => startAssessmentFor(item)} disabled={!canStartFor(item)} title={assessmentActionTitle(item)} aria-label={assessmentActionTitle(item)} style={{ backgroundColor: "#fff7ed", border: "1px solid #fdba74", width: "28px", height: "28px", borderRadius: "8px", cursor: canStartFor(item) ? "pointer" : "not-allowed", opacity: canStartFor(item) ? 1 : 0.45, display: "flex", alignItems: "center", justifyContent: "center" }}>
                            <span style={{ color: "#c2410c", fontWeight: "bold", fontSize: "11px" }}>📋</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="employee-mobile-cards">
              {isLoading && (
                <p style={{ margin: 0, padding: "20px", textAlign: "center", color: "#64748b" }}>
                  Memuat data karyawan...
                </p>
              )}
              {!isLoading && !dataError && karyawanList.length === 0 && (
                <p style={{ margin: 0, padding: "20px", textAlign: "center", color: "#64748b", backgroundColor: "white", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                  Belum ada data karyawan.
                </p>
              )}
              {!isLoading && karyawanList.map((item) => (
                <article
                  className="employee-card"
                  key={item.databaseId}
                  style={{ backgroundColor: "white", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "16px" }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap", marginBottom: "12px" }}>
                    <div style={{ minWidth: 0 }}>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>ID Karyawan</span>
                      <strong style={{ color: "#c2410c", fontSize: "13px", overflowWrap: "anywhere" }}>{item.id || "—"}</strong>
                    </div>
                    <span style={{
                      padding: "5px 10px", borderRadius: "12px", fontSize: "10px", fontWeight: "bold", display: "inline-block",
                      backgroundColor: getEmployeeStatusCategory(item.status) === "Calon Karyawan" ? "#fef3c7" : getEmployeeStatusCategory(item.status) === "Karyawan Kontrak" ? "#dcfce7" : "#f1f5f9",
                      color: getEmployeeStatusCategory(item.status) === "Calon Karyawan" ? "#b45309" : getEmployeeStatusCategory(item.status) === "Karyawan Kontrak" ? "#15803d" : "#334155"
                    }}>
                      {getEmployeeStatusLabel(item.status)}
                    </span>
                  </div>

                  <div style={{ marginBottom: "14px", minWidth: 0 }}>
                    <h3 style={{ margin: "0 0 4px", color: "#0f172a", fontSize: "15px", overflowWrap: "anywhere" }}>{item.nama}</h3>
                    <p style={{ margin: "0 0 4px", color: "#334155", fontWeight: "600", overflowWrap: "anywhere" }}>{item.posisi || "—"}</p>
                    <p style={{ margin: 0, color: "#64748b", overflowWrap: "anywhere" }}>{item.divisi || "—"}</p>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "10px", borderTop: "1px solid #f1f5f9", borderBottom: "1px solid #f1f5f9", padding: "12px 0", marginBottom: "12px" }}>
                    <div style={{ minWidth: 0 }}>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Tanggal Mulai</span>
                      <span style={{ color: "#334155", overflowWrap: "anywhere" }}>{item.tglMulai || "—"}</span>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Pendidikan / Kampus</span>
                      <span style={{ color: "#334155", overflowWrap: "anywhere" }}>{item.kampus || "—"}</span>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Kontak</span>
                      <span style={{ color: "#334155", overflowWrap: "anywhere" }}>{item.kontak || "—"}</span>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Email</span>
                      <span style={{ color: "#334155", overflowWrap: "anywhere" }}>{item.email || "—"}</span>
                    </div>
                  </div>

                  <div className="employee-card-actions">
                    <button type="button" onClick={() => setSelectedProfil(item)} title="Lihat Profil" aria-label={`Lihat profil ${item.nama}`} style={{ backgroundColor: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: "8px", cursor: "pointer", color: "#475569" }}>Lihat Profil</button>
                    <button type="button" onClick={() => setSelectedEdit({ ...item, originalStatus: item.status })} title="Edit Data" aria-label={`Edit data ${item.nama}`} style={{ backgroundColor: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: "8px", cursor: "pointer", color: "#475569" }}>Edit</button>
                    <button type="button" onClick={() => startAssessmentFor(item)} disabled={!canStartFor(item)} title={assessmentActionTitle(item)} aria-label={`${assessmentActionTitle(item)} untuk ${item.nama}`} style={{ backgroundColor: "#fff7ed", border: "1px solid #fdba74", borderRadius: "8px", cursor: canStartFor(item) ? "pointer" : "not-allowed", opacity: canStartFor(item) ? 1 : 0.45, color: "#c2410c", fontWeight: "bold" }}>Buat Asesmen</button>
                  </div>
                </article>
              ))}
            </div>

            <PaginationControls
              pagination={employeeQuery.pagination}
              isLoading={isLoading}
              onPageChange={setPage}
              itemLabel="karyawan"
              ariaLabel="Navigasi halaman karyawan"
            />

          </div>
        </main>

        {/* MODAL PROFIL AMIL & RIWAYAT ASESMEN */}
        {selectedProfil && (
          <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.6)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000 }}>
            <div style={{ backgroundColor: "white", borderRadius: "16px", width: "90%", maxWidth: "600px", padding: "24px", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e2e8f0", paddingBottom: "12px", marginBottom: "16px" }}>
                <h3 style={{ margin: 0, fontSize: "14px", color: "#0f172a" }}>Profil Amil: {selectedProfil.nama}</h3>
                <button onClick={() => setSelectedProfil(null)} style={{ background: "none", border: "none", fontSize: "16px", cursor: "pointer", color: "#64748b" }}>✕</button>
              </div>

              <div style={{ backgroundColor: "#0b1329", color: "white", borderRadius: "12px", padding: "16px", display: "flex", gap: "16px", alignItems: "center", marginBottom: "16px" }}>
                <div style={{ backgroundColor: "#ff5722", width: "42px", height: "42px", borderRadius: "10px", display: "flex", justifyContent: "center", alignItems: "center", fontWeight: "bold", fontSize: "16px" }}>
                  {selectedProfil.nama.substring(0, 2).toUpperCase()}
                </div>
                <div style={{ flex: 1 }}>
                  <span style={{ fontSize: "9px", backgroundColor: "#1e293b", padding: "2px 6px", borderRadius: "6px", color: "#ff5722", fontWeight: "bold" }}>{selectedProfil.id} ({selectedProfil.gender})</span>
                  <h4 style={{ margin: "4px 0 2px 0", fontSize: "14px" }}>{selectedProfil.nama}</h4>
                  <p style={{ margin: 0, fontSize: "11px", color: "#94a3b8" }}>{selectedProfil.posisi} • {selectedProfil.divisi}</p>
                </div>
                <span style={{ backgroundColor: "#fef3c7", color: "#b45309", padding: "4px 10px", borderRadius: "12px", fontSize: "10px", fontWeight: "bold" }}>{getEmployeeStatusLabel(selectedProfil.status)}</span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "16px" }}>
                <div style={{ backgroundColor: "#f8fafc", padding: "12px", borderRadius: "10px", fontSize: "11px" }}>
                  <strong style={{ color: "#64748b", display: "block", fontSize: "9px", textTransform: "uppercase" }}>Informasi Kontak</strong>
                  <p style={{ margin: "4px 0 2px 0" }}>📞 {selectedProfil.kontak}</p>
                  <p style={{ margin: "2px 0" }}>✉️ {selectedProfil.email}</p>
                  <p style={{ margin: "2px 0 0 0", color: "#64748b" }}>🎓 {selectedProfil.kampus}</p>
                </div>
                <div style={{ backgroundColor: "#f8fafc", padding: "12px", borderRadius: "10px", fontSize: "11px" }}>
                  <strong style={{ color: "#64748b", display: "block", fontSize: "9px", textTransform: "uppercase" }}>Masa Khidmat &amp; Catatan</strong>
                  <p style={{ margin: "4px 0" }}>📅 Mulai Tugas: {selectedProfil.tglMulai}</p>
                  <p style={{ margin: "4px 0 0 0", fontStyle: "italic", color: "#475569" }}>"{selectedProfil.catatan}"</p>
                </div>
              </div>

              <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                  <strong style={{ fontSize: "12px", color: "#0f172a" }}>📄 Riwayat Asesmen Karyawan</strong>
                  {canStartFor(selectedProfil) ? (
                    <button type="button" onClick={() => { const profile = selectedProfil; setSelectedProfil(null); startAssessmentFor(profile); }} style={{ background: "none", border: "none", padding: 0, color: "#ff5722", fontSize: "11px", fontWeight: "bold", cursor: "pointer" }}>+ {assessmentActionTitle(selectedProfil)}</button>
                  ) : (
                    <span style={{ color: "#94a3b8", fontSize: "11px" }}>{assessmentActionTitle(selectedProfil)}</span>
                  )}
                </div>
                {Array.isArray(selectedProfil.assessments) && selectedProfil.assessments.length > 0
                  ? selectedProfil.assessments.map((assessment) => (
                    <div key={assessment.id} style={{ border: "1px solid #e2e8f0", padding: "10px 14px", borderRadius: "10px", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "11px" }}>
                      <div>
                        <strong style={{ color: "#c2410c" }}>{assessment.id}</strong>
                        <span style={{ backgroundColor: "#fff7ed", color: "#c2410c", padding: "2px 6px", borderRadius: "6px", fontSize: "9px", fontWeight: "bold", marginLeft: "6px" }}>{assessment.assessment_type || "—"}</span>
                        <span style={{ color: "#64748b", marginLeft: "8px" }}>{assessment.period || "—"}</span>
                      </div>
                      <span style={{ fontWeight: "bold", color: "#2563eb" }}>Skor: {assessment.score_percentage == null ? "—" : `${Number(assessment.score_percentage).toFixed(2)}%`}</span>
                    </div>
                  ))
                  : <p style={{ color: "#64748b", fontSize: "11px" }}>Belum ada riwayat asesmen yang disediakan oleh server.</p>}
              </div>
            </div>
          </div>
        )}

        {/* MODAL EDIT DATA AMIL (TAMPILAN BULAT MELENGKUNG DAN OPSI KATEGORI SESUAI FOTO) */}
        {selectedEdit && (
          <div className="employee-modal-backdrop" style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.6)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000 }}>
            <div className="employee-modal" style={{ backgroundColor: "white", borderRadius: "16px", width: "90%", maxWidth: "550px", padding: "24px 28px", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)", maxHeight: "90vh", overflowY: "auto" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e2e8f0", paddingBottom: "12px", marginBottom: "16px" }}>
                <h3 style={{ margin: 0, fontSize: "15px", color: "#0f172a", fontWeight: "bold" }}>Edit Data Amil: {selectedEdit.id}</h3>
                <button className="employee-modal-close" onClick={() => setSelectedEdit(null)} style={{ background: "none", border: "none", fontSize: "18px", cursor: "pointer", color: "#64748b" }}>✕</button>
              </div>

              <form onSubmit={handleSaveEditKaryawan} style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "11px" }}>
                <div>
                  <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>NAMA LENGKAP *</label>
                  <input type="text" placeholder="Contoh: Ahmad Dahlan, S.E" value={selectedEdit.nama} onChange={(e) => setSelectedEdit({ ...selectedEdit, nama: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} required />
                </div>

                <div className="employee-form-grid-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>POSISI / JABATAN *</label>
                    <input type="text" placeholder="Contoh: Staf Penghimpunan" value={selectedEdit.posisi} onChange={(e) => setSelectedEdit({ ...selectedEdit, posisi: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} required />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>DIVISI *</label>
                    <select required value={selectedEdit.division_id} onChange={(e) => setSelectedEdit({ ...selectedEdit, division_id: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }}>
                      <option value="" disabled>Pilih divisi</option>
                      {divisions.map((division) => (
                        <option key={division.id} value={String(division.id)}>
                          {division.name || division.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="employee-form-grid-3" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "10px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>STATUS AMIL *</label>
                    <select value={getEmployeeStatusCategory(selectedEdit.status)} onChange={(e) => setSelectedEdit({ ...selectedEdit, status: resolveStatusForSave(e.target.value, selectedEdit.originalStatus) })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }}>
                      {EMPLOYEE_STATUS_OPTIONS.map((status) => (
                        <option key={status} value={status}>{status}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>JENIS KELAMIN</label>
                    <select value={selectedEdit.gender} onChange={(e) => setSelectedEdit({ ...selectedEdit, gender: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }}>
                      <option value="Laki-laki">Laki-laki</option>
                      <option value="Perempuan">Perempuan</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>TANGGAL MULAI</label>
                    <input type="date" value={selectedEdit.tglMulai} onChange={(e) => setSelectedEdit({ ...selectedEdit, tglMulai: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                </div>

                <div className="employee-form-grid-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>EMAIL</label>
                    <input type="email" placeholder="amil@lazismu.org" value={selectedEdit.email || ""} onChange={(e) => setSelectedEdit({ ...selectedEdit, email: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>NOMOR WHATSAPP / HP</label>
                    <input type="text" placeholder="0812-xxxx-xxxx" value={selectedEdit.kontak || ""} onChange={(e) => setSelectedEdit({ ...selectedEdit, kontak: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                </div>

                <div>
                  <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>PENDIDIKAN / ASAL KAMPUS</label>
                  <input type="text" placeholder="Contoh: S1 Manajemen Zakat - Univ. Muhammadiyah" value={selectedEdit.kampus} onChange={(e) => setSelectedEdit({ ...selectedEdit, kampus: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                </div>

                <div>
                  <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>CATATAN TAMBAHAN</label>
                  <textarea 
                    placeholder="Latar belakang organisasi ortom, prestasi, atau informasi penting lainnya..." 
                    value={selectedEdit.catatan} 
                    onChange={(e) => setSelectedEdit({ ...selectedEdit, catatan: e.target.value })} 
                    rows={3}
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box", resize: "vertical", fontFamily: "inherit" }} 
                  />
                </div>

                <div className="employee-modal-actions" style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "12px" }}>
                  <button type="button" onClick={() => setSelectedEdit(null)} style={{ backgroundColor: "#94a3b8", color: "white", border: "none", padding: "8px 16px", borderRadius: "10px", fontWeight: "bold", cursor: "pointer" }}>Batal</button>
                  <button type="submit" disabled={isSaving} style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "8px 18px", borderRadius: "10px", fontWeight: "bold", cursor: isSaving ? "wait" : "pointer" }}>{isSaving ? "Menyimpan..." : "Simpan Perubahan"}</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL TAMBAH KARYAWAN BARU (TAMPILAN POJOK BULAT SERAGAM PRESIS FOTO REFERENSI) */}
        {showAddModal && (
          <div className="employee-modal-backdrop" style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.6)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000 }}>
            <div className="employee-modal" style={{ backgroundColor: "white", borderRadius: "16px", width: "90%", maxWidth: "550px", padding: "24px 28px", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)", maxHeight: "90vh", overflowY: "auto" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e2e8f0", paddingBottom: "12px", marginBottom: "16px" }}>
                <h3 style={{ margin: 0, fontSize: "15px", color: "#0f172a", fontWeight: "bold" }}>Tambah Karyawan / Calon Amil Baru</h3>
                <button className="employee-modal-close" onClick={() => setShowAddModal(false)} style={{ background: "none", border: "none", fontSize: "18px", cursor: "pointer", color: "#64748b" }}>✕</button>
              </div>

              <form onSubmit={handleSaveNewKaryawan} style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "11px" }}>
                {dataError && (
                  <Alert variant="error">{dataError}</Alert>
                )}
                <div>
                  <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>KODE KARYAWAN *</label>
                  <input type="text" name="employee_code" maxLength={30} placeholder="Masukkan kode sesuai aturan organisasi" value={newKaryawan.employee_code} onChange={(e) => setNewKaryawan({ ...newKaryawan, employee_code: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} required />
                </div>
                <div>
                  <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>NAMA LENGKAP *</label>
                  <input type="text" placeholder="Contoh: Ahmad Dahlan, S.E" value={newKaryawan.nama} onChange={(e) => setNewKaryawan({ ...newKaryawan, nama: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} required />
                </div>

                <div className="employee-form-grid-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>POSISI / JABATAN *</label>
                    <input type="text" placeholder="Contoh: Staf Penghimpunan" value={newKaryawan.posisi} onChange={(e) => setNewKaryawan({ ...newKaryawan, posisi: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} required />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>DIVISI *</label>
                    <select required disabled={divisions.length === 0} value={newKaryawan.division_id} onChange={(e) => setNewKaryawan({ ...newKaryawan, division_id: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }}>
                      <option value="" disabled>{divisions.length > 0 ? "Pilih divisi" : "Data divisi belum tersedia"}</option>
                      {divisions.map((division) => (
                        <option key={division.id} value={String(division.id)}>
                          {division.name || division.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="employee-form-grid-3" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "10px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>STATUS AMIL *</label>
                    <select value={newKaryawan.status} onChange={(e) => setNewKaryawan({ ...newKaryawan, status: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }}>
                      {EMPLOYEE_STATUS_OPTIONS.map((status) => (
                        <option key={status} value={status}>{status}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>JENIS KELAMIN</label>
                    <select value={newKaryawan.gender} onChange={(e) => setNewKaryawan({ ...newKaryawan, gender: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }}>
                      <option value="Laki-laki">Laki-laki</option>
                      <option value="Perempuan">Perempuan</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>TANGGAL MULAI</label>
                    <input type="date" value={newKaryawan.tglMulai} onChange={(e) => setNewKaryawan({ ...newKaryawan, tglMulai: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                </div>

                <div className="employee-form-grid-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>EMAIL</label>
                    <input type="email" placeholder="amil@lazismu.org" value={newKaryawan.email} onChange={(e) => setNewKaryawan({ ...newKaryawan, email: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>NOMOR WHATSAPP / HP</label>
                    <input type="text" placeholder="0812-xxxx-xxxx" value={newKaryawan.kontak} onChange={(e) => setNewKaryawan({ ...newKaryawan, kontak: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                </div>

                <div>
                  <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>PENDIDIKAN / ASAL KAMPUS</label>
                  <input type="text" placeholder="Contoh: S1 Manajemen Zakat - Univ. Muhammadiyah" value={newKaryawan.kampus} onChange={(e) => setNewKaryawan({ ...newKaryawan, kampus: e.target.value })} style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                </div>

                <div>
                  <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px" }}>CATATAN TAMBAHAN</label>
                  <textarea 
                    placeholder="Latar belakang organisasi ortom, prestasi, atau informasi penting lainnya..." 
                    value={newKaryawan.catatan} 
                    onChange={(e) => setNewKaryawan({ ...newKaryawan, catatan: e.target.value })} 
                    rows={3}
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "11px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box", resize: "vertical", fontFamily: "inherit" }} 
                  />
                </div>

                <div className="employee-modal-actions" style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "12px" }}>
                  <button type="button" onClick={() => setShowAddModal(false)} style={{ backgroundColor: "#94a3b8", color: "white", border: "none", padding: "8px 16px", borderRadius: "10px", fontWeight: "bold", cursor: "pointer" }}>Batal</button>
                  <button type="submit" disabled={isSaving} style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "8px 18px", borderRadius: "10px", fontWeight: "bold", cursor: isSaving ? "wait" : "pointer" }}>{isSaving ? "Menyimpan..." : "Tambah Karyawan"}</button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </>
  );
}