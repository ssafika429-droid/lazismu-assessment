import { cloneElement, isValidElement } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/auth";
import { FiLogOut } from "react-icons/fi";

function replaceBreadcrumbRole(node, roleLabel) {
  if (typeof node === "string") {
    return node.replace(/SDA \/ Penilai/g, roleLabel);
  }

  if (Array.isArray(node)) {
    return node.map((child) => replaceBreadcrumbRole(child, roleLabel));
  }

  if (isValidElement(node) && node.props.children) {
    // Anak berupa array harus disebar sebagai argumen terpisah; bila dikirim sebagai satu array,
    // React meminta properti "key" pada setiap elemennya.
    const mapped = replaceBreadcrumbRole(node.props.children, roleLabel);
    return Array.isArray(mapped)
      ? cloneElement(node, {}, ...mapped)
      : cloneElement(node, {}, mapped);
  }

  return node;
}

export default function NavbarHeader({ 
  breadcrumbText, 
  onToggleSidebar 
}) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  
  const roleLabels = {
    sda: "SDA / Penilai",
    kadiv: "Kepala Divisi",
    manager: "Manager Eksekutif",
  };
  
  const userRole = roleLabels[user?.role] || "Pengguna";
  const userName = user?.name || user?.full_name || user?.email || "Pengguna";
  const userInitials = userName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  const handleProfileClick = () => {
    if (user?.role === "manager") {
      navigate("/manager/profil");
    } else if (user?.role === "kadiv") {
      navigate("/kadiv/profil");
    } else {
      navigate("/profil");
    }
  };

  const handleLogout = async () => {
    let logoutWarning = "";
    try {
      await logout();
    } catch (error) {
      logoutWarning = error.response?.data?.message || "Sesi lokal dihapus, tetapi server gagal memproses logout.";
    } finally {
      navigate("/login", { replace: true, state: logoutWarning ? { warning: logoutWarning } : undefined });
    }
  };

  return (
    <>
      <style>
        {`
          .navbar-hamburger-btn {
            display: none !important;
          }
          .user-name-text {
            display: inline-block;
          }
          .profile-wrapper:hover {
            opacity: 0.85;
            background-color: rgba(0, 0, 0, 0.04);
          }
          @media (max-width: 1024px) {
            .navbar-hamburger-btn {
              display: flex !important;
            }
          }
          @media (max-width: 640px) {
            .navbar-container {
              padding: 0 12px !important;
            }
            .breadcrumb-container {
              font-size: 11px !important;
            }
          }
        `}
      </style>

      <header className="navbar-container" style={{ 
        backgroundColor: "#fc6c0d", 
        height: "54px", 
        borderBottom: "1px solid #e2e8f0", 
        display: "flex", 
        justifyContent: "space-between", 
        alignItems: "center", 
        padding: "0 24px", 
        width: "100%", 
        boxSizing: "border-box",
        position: "sticky",
        top: 0,
        zIndex: 90
      }}>
        
        {/* BAGIAN KIRI: Tombol Garis Tiga & Breadcrumb Dinamis */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0, overflow: "hidden" }}>
          
          <button 
            onClick={onToggleSidebar} 
            className="navbar-hamburger-btn"
            style={{ 
              background: "none", 
              border: "1px solid #cbd5e1", 
              borderRadius: "6px",
              width: "32px",
              height: "32px",
              fontSize: "16px", 
              cursor: "pointer", 
              color: "#000000", 
              alignItems: "center", 
              justifyContent: "center",
              padding: 0,
              flexShrink: 0
            }}
            title="Toggle Sidebar"
          >
            ☰
          </button>

          <div className="breadcrumb-container" style={{ fontSize: "12px", color: "#ffffff", textAlign: "left", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {breadcrumbText
              ? replaceBreadcrumbRole(breadcrumbText, userRole)
              : <>Lazismu &gt; {userRole} &gt; <strong style={{ color: "#0f172a" }}>Dashboard</strong></>}
          </div>
        </div>

        {/* BAGIAN KANAN: Profil & Logout */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexShrink: 0 }}>
          
          <div 
            onClick={handleProfileClick}
            className="profile-wrapper"
            title="Klik untuk membuka Profil Akun"
            style={{ 
              display: "flex", 
              alignItems: "center", 
              gap: "10px", 
              cursor: "pointer",
              padding: "4px 8px",
              borderRadius: "6px",
              transition: "background 0.2s"
            }}
          >
            <div style={{ 
              backgroundColor: "#0b1329", 
              color: "white", 
              width: "30px", 
              height: "30px", 
              borderRadius: "50%", 
              display: "flex", 
              justifyContent: "center", 
              alignItems: "center", 
              fontWeight: "bold", 
              fontSize: "11px", 
              flexShrink: 0 
            }}>
              {userInitials}
            </div>
            
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", textAlign: "left" }}>
              <span className="user-name-text" style={{ margin: 0, fontSize: "11px", fontWeight: "bold", color: "#0f172a", lineHeight: "1.2" }}>
                {userName}
              </span>
              <span style={{ margin: 0, fontSize: "9px", color: "#ffffff", fontWeight: "500", lineHeight: "1.3", marginTop: "1px" }}>
                {userRole}
              </span>
            </div>
          </div>

          <button 
            onClick={handleLogout} 
            style={{ 
              backgroundColor: "white", 
              border: "1px solid #cbd5e1", 
              padding: "4px 10px", 
              borderRadius: "5px", 
              fontSize: "11px", 
              cursor: "pointer", 
              color: "#000000", 
              fontWeight: "bold",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "7px",
              lineHeight: 1,
            }}
          >
            <span>Logout</span>
            <FiLogOut size={14} aria-hidden="true" style={{ display: "block", flexShrink: 0 }} />
          </button>
        </div>

      </header>
    </>
  );
}