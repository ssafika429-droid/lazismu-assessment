
import { useNavigate, useLocation } from "react-router-dom";
import logoLazismu from "../../src/assets/logo.png";
import { MdDashboard, MdPeopleAlt, MdNotificationsActive, MdOutlineRateReview } from "react-icons/md";
import { FaMarker, FaHistory, FaUser } from "react-icons/fa";
import { TbContract, TbReportSearch } from "react-icons/tb";
import { FaPeopleGroup, FaChartLine, FaKey } from "react-icons/fa6";
import { FiBookOpen } from "react-icons/fi";
import { useAuth } from "../auth/auth";

import "../styles/global.css";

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

  const menuStyle = {
    padding: "5px 10px",
    borderRadius: "8px",
    color: "#ffffff",
    fontSize: "12px",
    fontWeight: "500",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    textDecoration: "none"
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
                <div onClick={() => { navigate("/kadiv/dashboard"); onClose && onClose(); }} style={isActive("/kadiv/dashboard") ? activeMenuStyle : menuStyle}><MdDashboard size={15}/> Dashboard Kadiv</div>
                <div onClick={() => { navigate("/kadiv/review"); onClose && onClose(); }} style={isActive("/kadiv/review") ? activeMenuStyle : menuStyle}><MdOutlineRateReview size={15}/> Review Penilaian</div>
                <div onClick={() => { navigate("/kadiv/laporan"); onClose && onClose(); }} style={isActive("/kadiv/laporan") ? activeMenuStyle : menuStyle}><TbReportSearch size={17}/> Laporan Divisi</div>
                <div onClick={() => { navigate("/kadiv/riwayat"); onClose && onClose(); }} style={isActive("/kadiv/riwayat") ? activeMenuStyle : menuStyle}><FaHistory size={15}/> Riwayat Review</div>
                <div onClick={() => { navigate("/kadiv/notifikasi"); onClose && onClose(); }} style={isActive("/kadiv/notifikasi") ? { ...activeMenuStyle, justifyContent: "space-between" } : { ...menuStyle, justifyContent: "space-between" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}><MdNotificationsActive size={17}/> Notifikasi</div>
                </div>
                <div onClick={() => { navigate("/kadiv/profil"); onClose && onClose(); }} style={isActive("/kadiv/profil") ? activeMenuStyle : menuStyle}>
                  <FaUser size={15}/> Profil Akun
                </div>
              </>
            ) : isManager ? (
              <>
                {/* Menu Manager */}
                <div onClick={() => { navigate("/manager/dashboard"); onClose && onClose(); }} style={isActive("/manager/dashboard") ? activeMenuStyle : menuStyle}><MdDashboard size={15}/> Dashboard Manager</div>
                <div onClick={() => { navigate("/manager/review-approval"); onClose && onClose(); }} style={isActive("/manager/review-approval") ? activeMenuStyle : menuStyle}><MdOutlineRateReview size={15}/> Review &amp; Approval</div>
                <div onClick={() => { navigate("/manager/laporan-eksekutif"); onClose && onClose(); }} style={isActive("/manager/laporan-eksekutif") ? activeMenuStyle : menuStyle}><TbReportSearch size={17}/> Laporan Eksekutif</div>
                <div onClick={() => { navigate("/manager/riwayat-arsip"); onClose && onClose(); }} style={isActive("/manager/riwayat-arsip") ? activeMenuStyle : menuStyle}><FaHistory size={15}/> Riwayat Arsip</div>
                <div onClick={() => { navigate("/manager/notifikasi"); onClose && onClose(); }} style={isActive("/manager/notifikasi") ? { ...activeMenuStyle, justifyContent: "space-between" } : { ...menuStyle, justifyContent: "space-between" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}><MdNotificationsActive size={17}/> Notifikasi</div>
                </div>
                <div onClick={() => { navigate("/manager/profil"); onClose && onClose(); }} style={isActive("/manager/profil") ? activeMenuStyle : menuStyle}>
                  <FaUser size={15}/> Profil Akun
                </div>
              </>
            ) : (
              <>
                {/* SDA / Penilai */}
                <div onClick={() => { navigate("/dashboard"); onClose && onClose(); }} style={isActive("/dashboard") ? activeMenuStyle : menuStyle}>
                  <MdDashboard size={15} /> Dashboard
                </div>

                <div onClick={() => { navigate("/data-karyawan"); onClose && onClose(); }} style={isActive("/data-karyawan") ? activeMenuStyle : menuStyle}><MdPeopleAlt size={15} /> Data Karyawan / Calon</div>
                <div onClick={() => { navigate("/laporan-asesmen"); onClose && onClose(); }} style={isActive("/laporan-asesmen") ? activeMenuStyle : menuStyle}><TbReportSearch size={17}/> Laporan Assessment</div>
                <div onClick={() => { navigate("/riwayat-penilaian"); onClose && onClose(); }} style={isActive("/riwayat-penilaian") ? activeMenuStyle : menuStyle}><FaHistory size={15}/> Riwayat Penilaian</div>
                <div onClick={() => { navigate("/indikator"); onClose && onClose(); }} style={isActive("/indikator") ? activeMenuStyle : menuStyle}><FaChartLine size={15} /> Indikator Penilaian</div>
                <div onClick={() => { navigate("/question-bank"); onClose && onClose(); }} style={isActive("/question-bank") ? activeMenuStyle : menuStyle}><FiBookOpen size={15} /> Bank Pertanyaan</div>

                <div onClick={() => { navigate("/kelola-akun"); onClose && onClose(); }} style={isActive("/kelola-akun") ? activeMenuStyle : menuStyle}><FaKey size={15}/> Kelola Akun</div>
                <div onClick={() => { navigate("/profil"); onClose && onClose(); }} style={isActive("/profil") ? activeMenuStyle : menuStyle}><FaUser size={15} /> Profil Akun</div>
                <div onClick={() => { navigate("/notifikasi"); onClose && onClose(); }} style={isActive("/notifikasi") ? { ...activeMenuStyle, justifyContent: "space-between" } : { ...menuStyle, justifyContent: "space-between" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}><MdNotificationsActive size={17}/> Notifikasi</div>
                </div>
                
                <div style={{ padding: "10px 10px 3px 10px", fontSize: "10px", color: "#ffffff", fontWeight: "bold", textTransform: "uppercase", textAlign: "center" }}>PENILAIAN SDA</div>
                
                <div onClick={() => { navigate("/rekrutmen"); onClose && onClose(); }} style={isActive("/rekrutmen") ? activeMenuStyle : menuStyle}><FaMarker size={12}/> Peserta Rekrutmen</div>
                <div onClick={() => { navigate("/karyawan-kontrak"); onClose && onClose(); }} style={isActive("/karyawan-kontrak") ? activeMenuStyle : menuStyle}><TbContract size={15} /> Karyawan Kontrak</div>
                <div onClick={() => { navigate("/promosi-kadiv"); onClose && onClose(); }} style={isActive("/promosi-kadiv") ? activeMenuStyle : menuStyle}><FaPeopleGroup size={16}/> Promosi Kadiv</div>
                <div onClick={() => { navigate("/promosi-manager"); onClose && onClose(); }} style={isActive("/promosi-manager") ? activeMenuStyle : menuStyle}><FaPeopleGroup size={16}/> Promosi Manager</div>
               
              
              </>
            )}
          </nav>
        </div>
      </aside>
    </>
  );
}
