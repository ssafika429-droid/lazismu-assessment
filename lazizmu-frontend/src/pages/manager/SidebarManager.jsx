import { useNavigate, useLocation } from "react-router-dom";
import logoLazismu from "../../../src/assets/logo.png";
import { MdDashboard, MdNotificationsActive, MdOutlineRateReview } from "react-icons/md";
import { FaHistory, FaUser, FaUserTie } from "react-icons/fa";
import { TbReportSearch } from "react-icons/tb";
import "../../styles/global.css";

export default function SidebarManager({ isOpen, onClose }) {
  const navigate = useNavigate();
  const location = useLocation();

  const isActive = (path) => location.pathname === path;

  // Style menu saat biasa (Teks Putih, Background Transparan)
  const menuStyle = {
    padding: "6px 10px",
    borderRadius: "6px",
    backgroundColor: "transparent",
    border: "none",
    color: "#ffffff",
    fontSize: "12px",
    fontWeight: "normal",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    cursor: "pointer",
    textAlign: "left",
    fontFamily: "inherit",
    width: "100%",
  };

  // Style menu saat DIKLIK / AKTIF (Kotak Putih, Teks HITAM)
  const activeMenuStyle = {
    ...menuStyle,
    backgroundColor: "#ffffff",
    color: "#000000",
    fontWeight: "bold"
  };

  return (
    <>
      {/* CSS Responsif agar sidebar Manager tersembunyi secara default di layar kecil (<= 1024px) */}
      <style>
        {`
          .sidebar-manager-container {
            left: 0;
            transition: left 0.3s ease-in-out;
          }
          .sidebar-manager-backdrop {
            display: none;
          }
          @media (max-width: 1024px) {
            .sidebar-manager-container {
              left: ${isOpen ? "0px" : "-230px"} !important;
              box-shadow: ${isOpen ? "4px 0 20px rgba(0,0,0,0.4)" : "none"};
            }
            .sidebar-manager-backdrop {
              display: ${isOpen ? "block" : "none"} !important;
            }
          }
        `}
      </style>

      {/* Backdrop Gelap saat Sidebar Manager Terbuka di Layar Kecil */}
      <div 
        className="sidebar-manager-backdrop"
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
        className="sidebar-manager-container"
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
          <div style={{ padding: "0 14px 12px 14px", borderBottom: "1px solid rgba(255,255,255,0.2)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <img 
                src={logoLazismu} 
                alt="Logo Lazismu" 
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "8px",
                  objectFit: "contain"
                }}
              />
              <div style={{ textAlign: "left" }}>
                <h3 style={{ color: "white", fontSize: "13px", fontWeight: "bold", margin: 0 }}>LAZISMU</h3>
                <span style={{ fontSize: "9px", color: "#000000", fontWeight: "bold", display: "block" }}>Asesmen &amp; Penilaian</span>
              </div>
            </div>
          </div>

          <div style={{ padding: "10px 14px", textAlign: "left" }}>
            <p style={{ margin: 0, color: "#ffffff", fontWeight: "bold", fontSize: "10px", textTransform: "uppercase" }}>MODE AKSES PENGGUNA</p>
            <p style={{ margin: "2px 0 0 0", color: "#000000", fontWeight: "bold", fontSize: "10px" }}>Manager Eksekutif</p>
          </div>

          <nav style={{ padding: "0 10px", display: "flex", flexDirection: "column", gap: "3px" }}>
            <button type="button"
              aria-current={isActive("/manager/dashboard") ? "page" : undefined}
              onClick={() => { navigate("/manager/dashboard"); onClose && onClose(); }}
              style={isActive("/manager/dashboard") ? activeMenuStyle : menuStyle}
            >
              <MdDashboard size={15}/> Dashboard Manager
            </button>

            <button type="button"
              aria-current={isActive("/manager/review-approval") ? "page" : undefined}
              onClick={() => { navigate("/manager/review-approval"); onClose && onClose(); }}
              style={isActive("/manager/review-approval") ? activeMenuStyle : menuStyle}
            >
              <MdOutlineRateReview size={15}/> Review &amp; Approval
            </button>

            <button type="button"
              aria-current={isActive("/manager/pengajuan-promosi") ? "page" : undefined}
              onClick={() => { navigate("/manager/pengajuan-promosi"); onClose && onClose(); }}
              style={isActive("/manager/pengajuan-promosi") ? activeMenuStyle : menuStyle}
            >
              <FaUserTie size={15}/> Pengajuan Promosi
            </button>

            <button type="button"
              aria-current={isActive("/manager/laporan-eksekutif") ? "page" : undefined}
              onClick={() => { navigate("/manager/laporan-eksekutif"); onClose && onClose(); }}
              style={isActive("/manager/laporan-eksekutif") ? activeMenuStyle : menuStyle}
            >
              <TbReportSearch size={17}/> Laporan Eksekutif
            </button>

            <button type="button"
              aria-current={isActive("/manager/riwayat-arsip") ? "page" : undefined}
              onClick={() => { navigate("/manager/riwayat-arsip"); onClose && onClose(); }}
              style={isActive("/manager/riwayat-arsip") ? activeMenuStyle : menuStyle}
            >
              <FaHistory size={15}/> Riwayat &amp; Arsip
            </button>

            <button type="button"
              aria-current={isActive("/manager/notifikasi") ? "page" : undefined}
              onClick={() => { navigate("/manager/notifikasi"); onClose && onClose(); }}
              style={isActive("/manager/notifikasi") ? activeMenuStyle : menuStyle}
            >
              <MdNotificationsActive size={17} aria-hidden="true" />
              <span>Notifikasi</span>
            </button>

            <button type="button"
              aria-current={isActive("/manager/profil") ? "page" : undefined}
              onClick={() => { navigate("/manager/profil"); onClose && onClose(); }}
              style={isActive("/manager/profil") ? activeMenuStyle : menuStyle}
            >
              <FaUser size={15}/> Profil Akun
            </button>
          </nav>
        </div>
      </aside>
    </>
  );
}