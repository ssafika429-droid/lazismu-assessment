
import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import logoLazismu from "../../src/assets/logo.png";
import { MdDashboard, MdPeopleAlt, MdNotificationsActive, MdOutlineRateReview } from "react-icons/md";
import { FaMarker, FaHistory, FaUser } from "react-icons/fa";
import { TbContract, TbReportSearch } from "react-icons/tb";
import { FaPeopleGroup, FaKey } from "react-icons/fa6";
import { FiAward, FiChevronDown, FiChevronRight, FiFileText, FiTrendingUp, FiUserPlus } from "react-icons/fi";
import { useAuth } from "../auth/auth";
import { findAssessmentObjectByCode, findAssessmentObjectBySlug } from "../services/assessmentObjects";

import "../styles/global.css";

// Kelola Asesmen: satu objek per jenis asesmen. Setiap objek membuka halaman Kelola Asesmen
// miliknya (/kelola-asesmen/<objek>) dengan 4 langkah: Indikator, Bank Soal, Susun Formulir,
// Periksa & Terbitkan. Route lama (/indikator, /question-bank, /susun-soal) tetap tersedia.
const KELOLA_ASESMEN_MENU = [
  { label: "Rekrutmen", code: "REKRUTMEN", Icon: FiUserPlus },
  { label: "Karyawan Kontrak", code: "STUDI_KONTRAK", Icon: FiFileText },
  { label: "Promosi Kadiv", code: "PROMOSI_KADIV", Icon: FiTrendingUp },
  { label: "Promosi Manager", code: "PROMOSI_MANAGER", Icon: FiAward },
];

// Penilaian SDA: route lama tidak berubah.
const PENILAIAN_SDA_MENU = [
  { label: "Rekrutmen", path: "/rekrutmen", Icon: FaMarker, size: 12 },
  { label: "Karyawan Kontrak", path: "/karyawan-kontrak", Icon: TbContract, size: 15 },
  { label: "Promosi Kadiv", path: "/promosi-kadiv", Icon: FaPeopleGroup, size: 16 },
  { label: "Promosi Manager", path: "/promosi-manager", Icon: FaPeopleGroup, size: 16 },
];

export default function SidebarDinamis({ isOpen, onClose }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const currentPath = location.pathname;

  const isKadiv = user?.role === "kadiv";
  const isManager = user?.role === "manager";

  // FIX DINAMIS: Cek rute aktif (termasuk penanganan /dashboard & /dashboard-sda)
  const isActive = (path) => {
    if (path === "/dashboard") {
      return currentPath === "/dashboard" || currentPath === "/dashboard-sda";
    }
    return currentPath === path;
  };

  const kelolaSlug = currentPath.startsWith("/kelola-asesmen/")
    ? currentPath.slice("/kelola-asesmen/".length).split("/")[0]
    : null;
  const currentAssessmentTypeCode = kelolaSlug
    ? findAssessmentObjectBySlug(kelolaSlug)?.code
    : currentPath === "/susun-soal" ? location.state?.assessmentTypeCode : undefined;
  const isPenilaianSdaActive = PENILAIAN_SDA_MENU.some((item) => isActive(item.path));
  const [penilaianSdaOpen, setPenilaianSdaOpen] = useState(true);
  const showPenilaianSda = penilaianSdaOpen || isPenilaianSdaActive;

  const menuStyle = {
    padding: "5px 10px",
    borderRadius: "8px",
    backgroundColor: "transparent",
    border: "none",
    color: "#ffffff",
    fontSize: "12px",
    fontWeight: "500",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    textAlign: "left",
    textDecoration: "none",
    fontFamily: "inherit",
    width: "100%",
  };

  const sectionTitleStyle = {
    padding: "10px 10px 3px 10px",
    fontSize: "10px",
    color: "#ffffff",
    fontWeight: "bold",
    textTransform: "uppercase",
    textAlign: "center",
  };

  const activeMenuStyle = {
    ...menuStyle,
    backgroundColor: "#ffffff",
    color: "#000000",
    fontWeight: "bold"
  };

  return (
    <>
      {/* CSS Responsif agar sidebar tersembunyi secara default di layar kecil (<= 1024px) */}
      <style>
        {`
          .sidebar-container {
            left: 0;
            transition: left 0.3s ease-in-out;
          }
          .sidebar-backdrop {
            display: none;
          }
          @media (max-width: 1024px) {
            .sidebar-container {
              left: ${isOpen ? "0px" : "-230px"} !important;
              box-shadow: ${isOpen ? "4px 0 20px rgba(0,0,0,0.4)" : "none"};
            }
            .sidebar-backdrop {
              display: ${isOpen ? "block" : "none"} !important;
            }
          }
        `}
      </style>

      {/* Backdrop Gelap saat Sidebar Terbuka di Layar Kecil */}
      <div 
        className="sidebar-backdrop"
        onClick={onClose}
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: "rgba(0, 0, 0, 0.5)",
          zIndex: 998
        }}
      />

      <aside 
        className="sidebar-container"
        style={{ 
          width: "230px", 
          minWidth: "230px", 
          backgroundColor: "#fc6c0d", 
          color: "#94a3b8", 
          display: "flex", 
          flexDirection: "column", 
          justifyContent: "space-between", 
          padding: "14px 0", 
          position: "fixed", 
          top: 0, 
          height: "100vh", 
          overflowY: "auto", 
          zIndex: 999, 
          flexShrink: 0 
        }}
      >
        <div>
          {/* LOGO & BRANDING LAZISMU */}
          <div style={{ padding: "0 14px 12px 14px", borderBottom: "1px solid rgba(255,255,255,0.2)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <img 
                src={logoLazismu} 
                alt="Logo Lazismu" 
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "8px",
                  objectFit: "contain",
                  backgroundColor: "white",
                  padding: "2px"
                }}
              />
              <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", marginTop: "2px" }}>
                <span style={{ color: "white", fontSize: "15px", fontWeight: "bold", margin: 0, letterSpacing: "0.5px", lineHeight: "1.1" }}>LAZISMU</span>
                <span style={{ fontSize: "11px", color: "#000000", fontWeight: "600", lineHeight: "1.2", marginTop: "2px" }}>Asesmen &amp; Penilaian</span>
              </div>
            </div>
          </div>

          <div style={{ padding: "10px 14px", textAlign: "left" }}>
            <p style={{ margin: 0, color: "#ffffff", fontWeight: "bold", fontSize: "10px", textTransform: "uppercase" }}>MODE AKSES PENGGUNA</p>
            <p style={{ margin: "2px 0 0 0", color: "#000000", fontWeight: "bold", fontSize: "10px" }}>
              {isKadiv ? "Kepala Divisi" : isManager ? "Manager Eksekutif" : "SDA / Penilai"}
            </p>
          </div>

          <nav style={{ padding: "0 10px", display: "flex", flexDirection: "column", gap: "3px" }}>
            {isKadiv ? (
              <>
                <button type="button" aria-current={isActive("/kadiv/dashboard") ? "page" : undefined} onClick={() => { navigate("/kadiv/dashboard"); onClose && onClose(); }} style={isActive("/kadiv/dashboard") ? activeMenuStyle : menuStyle}><MdDashboard size={15}/> Dashboard Kadiv</button>
                <button type="button" aria-current={isActive("/kadiv/review") ? "page" : undefined} onClick={() => { navigate("/kadiv/review"); onClose && onClose(); }} style={isActive("/kadiv/review") ? activeMenuStyle : menuStyle}><MdOutlineRateReview size={15}/> Review Penilaian</button>
                <button type="button" aria-current={isActive("/kadiv/laporan") ? "page" : undefined} onClick={() => { navigate("/kadiv/laporan"); onClose && onClose(); }} style={isActive("/kadiv/laporan") ? activeMenuStyle : menuStyle}><TbReportSearch size={17}/> Laporan Divisi</button>
                <button type="button" aria-current={isActive("/kadiv/riwayat") ? "page" : undefined} onClick={() => { navigate("/kadiv/riwayat"); onClose && onClose(); }} style={isActive("/kadiv/riwayat") ? activeMenuStyle : menuStyle}><FaHistory size={15}/> Riwayat Review</button>
                <button type="button" aria-current={isActive("/kadiv/notifikasi") ? "page" : undefined} onClick={() => { navigate("/kadiv/notifikasi"); onClose && onClose(); }} style={isActive("/kadiv/notifikasi") ? { ...activeMenuStyle, justifyContent: "space-between" } : { ...menuStyle, justifyContent: "space-between" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: "8px" }}><MdNotificationsActive size={17}/> Notifikasi</span>
                </button>
                <button type="button" aria-current={isActive("/kadiv/profil") ? "page" : undefined} onClick={() => { navigate("/kadiv/profil"); onClose && onClose(); }} style={isActive("/kadiv/profil") ? activeMenuStyle : menuStyle}>
                  <FaUser size={15}/> Profil Akun
                </button>
              </>
            ) : isManager ? (
              <>
                {/* Menu Manager */}
                <button type="button" aria-current={isActive("/manager/dashboard") ? "page" : undefined} onClick={() => { navigate("/manager/dashboard"); onClose && onClose(); }} style={isActive("/manager/dashboard") ? activeMenuStyle : menuStyle}><MdDashboard size={15}/> Dashboard Manager</button>
                <button type="button" aria-current={isActive("/manager/review-approval") ? "page" : undefined} onClick={() => { navigate("/manager/review-approval"); onClose && onClose(); }} style={isActive("/manager/review-approval") ? activeMenuStyle : menuStyle}><MdOutlineRateReview size={15}/> Review &amp; Approval</button>
                <button type="button" aria-current={isActive("/manager/laporan-eksekutif") ? "page" : undefined} onClick={() => { navigate("/manager/laporan-eksekutif"); onClose && onClose(); }} style={isActive("/manager/laporan-eksekutif") ? activeMenuStyle : menuStyle}><TbReportSearch size={17}/> Laporan Eksekutif</button>
                <button type="button" aria-current={isActive("/manager/riwayat-arsip") ? "page" : undefined} onClick={() => { navigate("/manager/riwayat-arsip"); onClose && onClose(); }} style={isActive("/manager/riwayat-arsip") ? activeMenuStyle : menuStyle}><FaHistory size={15}/> Riwayat Arsip</button>
                <button type="button" aria-current={isActive("/manager/notifikasi") ? "page" : undefined} onClick={() => { navigate("/manager/notifikasi"); onClose && onClose(); }} style={isActive("/manager/notifikasi") ? { ...activeMenuStyle, justifyContent: "space-between" } : { ...menuStyle, justifyContent: "space-between" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: "8px" }}><MdNotificationsActive size={17}/> Notifikasi</span>
                </button>
                <button type="button" aria-current={isActive("/manager/profil") ? "page" : undefined} onClick={() => { navigate("/manager/profil"); onClose && onClose(); }} style={isActive("/manager/profil") ? activeMenuStyle : menuStyle}>
                  <FaUser size={15}/> Profil Akun
                </button>
              </>
            ) : (
              <>
                {/* SDA / Penilai */}
                <button type="button" aria-current={isActive("/dashboard") ? "page" : undefined} onClick={() => { navigate("/dashboard"); onClose && onClose(); }} style={isActive("/dashboard") ? activeMenuStyle : menuStyle}>
                  <MdDashboard size={15} /> Dashboard
                </button>

                <button type="button" aria-current={isActive("/data-karyawan") ? "page" : undefined} onClick={() => { navigate("/data-karyawan"); onClose && onClose(); }} style={isActive("/data-karyawan") ? activeMenuStyle : menuStyle}><MdPeopleAlt size={15} /> Data Karyawan / Calon</button>
                <button type="button" aria-current={isActive("/laporan-asesmen") ? "page" : undefined} onClick={() => { navigate("/laporan-asesmen"); onClose && onClose(); }} style={isActive("/laporan-asesmen") ? activeMenuStyle : menuStyle}><TbReportSearch size={17}/> Laporan Assessment</button>
                <button type="button" aria-current={isActive("/riwayat-penilaian") ? "page" : undefined} onClick={() => { navigate("/riwayat-penilaian"); onClose && onClose(); }} style={isActive("/riwayat-penilaian") ? activeMenuStyle : menuStyle}><FaHistory size={15}/> Riwayat Penilaian</button>

                <button type="button" aria-current={isActive("/kelola-akun") ? "page" : undefined} onClick={() => { navigate("/kelola-akun"); onClose && onClose(); }} style={isActive("/kelola-akun") ? activeMenuStyle : menuStyle}><FaKey size={15}/> Kelola Akun</button>
                <button type="button" aria-current={isActive("/profil") ? "page" : undefined} onClick={() => { navigate("/profil"); onClose && onClose(); }} style={isActive("/profil") ? activeMenuStyle : menuStyle}><FaUser size={15} /> Profil Akun</button>
                <button type="button" aria-current={isActive("/notifikasi") ? "page" : undefined} onClick={() => { navigate("/notifikasi"); onClose && onClose(); }} style={isActive("/notifikasi") ? { ...activeMenuStyle, justifyContent: "space-between" } : { ...menuStyle, justifyContent: "space-between" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: "8px" }}><MdNotificationsActive size={17}/> Notifikasi</span>
                </button>
                
                {/* KELOLA ASESMEN: satu menu per objek asesmen */}
                <div style={sectionTitleStyle}>KELOLA ASESMEN</div>
                {KELOLA_ASESMEN_MENU.map(({ label, code, Icon }) => {
                  const active = currentAssessmentTypeCode === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      aria-current={active ? "page" : undefined}
                      onClick={() => { navigate(`/kelola-asesmen/${findAssessmentObjectByCode(code).slug}`); onClose && onClose(); }}
                      style={active ? activeMenuStyle : menuStyle}
                    >
                      <Icon size={15} /> {label}
                    </button>
                  );
                })}

                {/* PENILAIAN SDA: struktur dan route lama, dikelompokkan di bawah "Penilaian SDA" */}
                <div style={sectionTitleStyle}>PENILAIAN SDA</div>
                <button
                  type="button"
                  aria-expanded={showPenilaianSda}
                  aria-controls="sidebar-penilaian-sda"
                  onClick={() => setPenilaianSdaOpen(!showPenilaianSda)}
                  style={{
                    ...menuStyle,
                    justifyContent: "space-between",
                    ...(isPenilaianSdaActive && !showPenilaianSda ? { backgroundColor: "rgba(255,255,255,0.2)" } : {}),
                  }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: "8px" }}><MdOutlineRateReview size={16} /> Penilaian SDA</span>
                  {showPenilaianSda ? <FiChevronDown size={14} aria-hidden="true" /> : <FiChevronRight size={14} aria-hidden="true" />}
                </button>
                {showPenilaianSda && (
                  <div id="sidebar-penilaian-sda" role="group" aria-label="Penilaian SDA" style={{ display: "flex", flexDirection: "column", gap: "3px", paddingLeft: "14px" }}>
                    {PENILAIAN_SDA_MENU.map(({ label, path, Icon, size }) => (
                      <button
                        key={path}
                        type="button"
                        aria-current={isActive(path) ? "page" : undefined}
                        onClick={() => { navigate(path); onClose && onClose(); }}
                        style={isActive(path) ? activeMenuStyle : menuStyle}
                      >
                        <Icon size={size} /> {label}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </nav>
        </div>
      </aside>
    </>
  );
}
