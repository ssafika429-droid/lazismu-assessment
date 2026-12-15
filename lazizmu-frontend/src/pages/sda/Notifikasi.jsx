import { useState } from "react";
import useApiList, { normalizeNotificationRecord } from "../../services/useApiList";
import { notificationService, getApiErrorMessage } from "../../services/api";
import { getNotificationDestination } from "../../services/notificationNavigation";
import { useNavigate } from "react-router-dom";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";
import Alert from "../../components/Alert";

export default function Notifikasi() {
  const navigate = useNavigate();
  const [filterUnread, setFilterUnread] = useState(false);
  const [actionError, setActionError] = useState("");

  // STATE WAJIB UNTUK TOMBOL GARIS TIGA (HAMBURGER)
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const { data: notifikasiList, isLoading, error, reload } = useApiList(notificationService.list, {}, normalizeNotificationRecord);

  const handleMarkAllAsRead = async () => {
    setActionError("");
    try {
      await Promise.all(notifikasiList.filter((item) => item.unread).map((item) => notificationService.markAsRead(item.id)));
      await reload();
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, "Gagal memperbarui notifikasi."));
    }
  };

  const handleOpenNotification = async (item) => {
    if (item.unread) {
      try {
        await notificationService.markAsRead(item.id);
        await reload();
      } catch (requestError) {
        setActionError(getApiErrorMessage(requestError, "Gagal memperbarui notifikasi."));
        return;
      }
    }
    const destination = getNotificationDestination(item);
    if (destination) navigate(destination.path, { state: destination.state });
  };

  const filteredNotifikasi = filterUnread 
    ? notifikasiList.filter(item => item.unread) 
    : notifikasiList;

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
            .notification-layout {
              width: 100% !important;
            }
            .main-content-area {
              margin-left: 0 !important;
              width: 100% !important;
            }
          }
          .notification-page-content,
          .notification-list {
            min-width: 0;
          }
          @media (max-width: 900px) {
            .notification-page-content {
              padding: 18px 20px !important;
              width: 100%;
              box-sizing: border-box;
            }
            .notification-header {
              flex-wrap: wrap;
              gap: 12px;
              min-width: 0;
            }
            .notification-heading {
              flex: 1 1 100%;
              min-width: 0;
              max-width: 100%;
            }
            .notification-heading h1,
            .notification-heading p {
              overflow-wrap: anywhere;
              max-width: 100%;
            }
            .notification-actions {
              width: 100%;
              flex-wrap: wrap;
              justify-content: flex-end;
            }
            .notification-actions button {
              min-height: 44px;
              touch-action: manipulation;
            }
            .notification-card {
              min-width: 0;
              max-width: 100%;
              box-sizing: border-box;
              gap: 12px;
            }
            .notification-card-content {
              flex: 1 1 0;
              min-width: 0;
            }
            .notification-card-body {
              flex: 1 1 0;
              min-width: 0;
            }
            .notification-card-title-row {
              flex-wrap: wrap;
              min-width: 0;
            }
            .notification-card-title,
            .notification-card-message,
            .notification-card-date,
            .notification-state {
              overflow-wrap: anywhere;
              word-break: break-word;
              min-width: 0;
            }
            .notification-action {
              min-height: 44px;
              min-width: 88px;
              max-width: 100%;
              justify-content: center;
              touch-action: manipulation;
            }
          }
          @media (max-width: 600px) {
            .notification-page-content {
              padding: 12px !important;
            }
            .notification-header {
              padding: 14px !important;
              align-items: stretch;
            }
            .notification-actions {
              flex-direction: column;
              align-items: stretch;
            }
            .notification-actions button {
              width: 100%;
              box-sizing: border-box;
              justify-content: center;
              white-space: normal !important;
            }
            .notification-card {
              flex-direction: column;
              align-items: stretch !important;
              padding: 14px !important;
              gap: 12px;
            }
            .notification-card-content {
              width: 100%;
              box-sizing: border-box;
              gap: 10px !important;
            }
            .notification-card-icon {
              width: 32px !important;
              height: 32px !important;
            }
            .notification-action {
              width: 100%;
              align-self: stretch;
            }
            .notification-state {
              padding: 20px !important;
              max-width: 100%;
              box-sizing: border-box;
            }
          }
        `}
      </style>

      <div className="notification-layout" style={{ display: "flex", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", width: "100vw" }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* AREA UTAMA */}
        <main className="main-content-area" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
          
          {/* TOP HEADER */}
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Pusat Notifikasi</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />

          {/* CONTAINER KONTEN UTAMA */}
          <div className="notification-page-content" style={{ padding: "20px", width: "100%", boxSizing: "border-box" }}>
            
            {/* HEADER BANNER CARD */}
            <div className="notification-header" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 22px", border: "1px solid #e2e8f0", marginBottom: "16px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div className="notification-heading" style={{ display: "flex", alignItems: "center", gap: "16px" }}>
               
                <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", width: "100%" }}>
                  <h1 style={{ fontSize: "18px", 
                    color: "#0f172a", 
                    fontWeight: "bold", 
                    fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
                    letterSpacing: "normal"}}
            >Pusat Notifikasi</h1>
                  <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Pemberitahuan alur kerja penilaian, permintaan review Kadiv, dan persetujuan Manager</p>
                </div>
              </div>

              <div className="notification-actions" style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                <button 
                  onClick={() => setFilterUnread(!filterUnread)}
                  style={{ backgroundColor: filterUnread ? "#ff5722" : "white", color: filterUnread ? "white" : "#334155", border: "1px solid #cbd5e1", padding: "6px 12px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", cursor: "pointer" }}
                >
                  {filterUnread ? "Tampilkan Semua" : "Belum Dibaca Saja"}
                </button>
                <button 
                  onClick={handleMarkAllAsRead}
                  style={{ backgroundColor: "#f8fafc", color: "#334155", border: "1px solid #cbd5e1", padding: "6px 12px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", cursor: "pointer", display: "flex", alignItems: "center", gap: "4px" }}
                >
                  ✓ Tandai Semua Dibaca
                </button>
              </div>
            </div>

            {/* DAFTAR NOTIFIKASI */}
            <div className="notification-list" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {isLoading && <p className="notification-state" role="status">Memuat notifikasi...</p>}
              {error && <Alert variant="error">{error}</Alert>}
              {actionError && <Alert variant="error">{actionError}</Alert>}
              {filteredNotifikasi.map((item) => (
                <div 
                  className="notification-card"
                  key={item.id} 
                  style={{ 
                    backgroundColor: "white", 
                    borderRadius: "10px", 
                    padding: "16px 20px", 
                    border: item.type === "warning" ? "1px solid #fdba74" : "1px solid #e2e8f0", 
                    display: "flex", 
                    alignItems: "center", 
                    justifyContent: "space-between",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.02)"
                  }}
                >
                  <div className="notification-card-content" style={{ display: "flex", alignItems: "flex-start", gap: "14px", textAlign: "left" }}>
                    <div className="notification-card-icon" style={{
                      backgroundColor: item.type === "warning" ? "#fff7ed" : "#f0fdf4", 
                      border: item.type === "warning" ? "1px solid #fdba74" : "1px solid #bbf7d0", 
                      color: item.type === "warning" ? "#c2410c" : "#16a34a", 
                      width: "34px", 
                      height: "34px", 
                      borderRadius: "50%", 
                      display: "flex", 
                      justifyContent: "center", 
                      alignItems: "center", 
                      fontSize: "14px", 
                      flexShrink: 0,
                      marginTop: "2px"
                    }}>
                      {item.type === "warning" ? "!" : "✓"}
                    </div>

                    <div className="notification-card-body">
                      <div className="notification-card-title-row" style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                        <span className="notification-card-title" style={{ fontWeight: "bold", color: "#0f172a", fontSize: "13px" }}>{item.title}</span>
                        {item.unread && (
                          <span style={{ backgroundColor: "#ff5722", width: "7px", height: "7px", borderRadius: "50%", display: "inline-block" }}></span>
                        )}
                      </div>
                      <p className="notification-card-message" style={{ margin: "0 0 6px 0", color: "#334155", fontSize: "11px" }}>{item.pesan}</p>
                      <span className="notification-card-date" style={{ fontSize: "10px", color: "#94a3b8" }}>{item.waktu}</span>
                    </div>
                  </div>

                  <button 
                    className="notification-action"
                    onClick={() => handleOpenNotification(item)}
                    style={{ background: "none", border: "none", color: "#ff5722", fontWeight: "bold", cursor: "pointer", fontSize: "12px", display: "inline-flex", alignItems: "center", gap: "4px", padding: "6px 10px" }}
                  >
                    Lihat →
                  </button>
                </div>
              ))}

              {filteredNotifikasi.length === 0 && (
                <div className="notification-state" style={{ backgroundColor: "white", borderRadius: "10px", padding: "30px", textAlign: "center", color: "#64748b", border: "1px solid #e2e8f0" }}>
                  Tidak ada notifikasi yang belum dibaca.
                </div>
              )}
            </div>

          </div>
        </main>
      </div>
    </>
  );
}