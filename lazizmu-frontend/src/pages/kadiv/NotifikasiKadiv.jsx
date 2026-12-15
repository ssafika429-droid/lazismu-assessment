import { useState } from "react";
import useApiList, { normalizeNotificationRecord } from "../../services/useApiList";
import { notificationService, getApiErrorMessage } from "../../services/api";
import { getNotificationDestination } from "../../services/notificationNavigation";
import { useNavigate } from "react-router-dom";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";
import Alert from "../../components/Alert";

export default function NotifikasiKadiv() {
  const navigate = useNavigate();
  // State untuk toggle sidebar responsif
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // State daftar notifikasi
  const { data: notifList, isLoading, error, reload } = useApiList(notificationService.list, {}, normalizeNotificationRecord);

  const [filterUnread, setFilterUnread] = useState(false);
  const [actionError, setActionError] = useState("");

  const handleMarkAllAsRead = async () => {
    setActionError("");
    try {
      await Promise.all(notifList.filter((item) => item.unread).map((item) => notificationService.markAsRead(item.id)));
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

  const filteredNotif = filterUnread ? notifList.filter(item => item.unread) : notifList;

  return (
    <>
      <style>
        {`
          .main-content-notif {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          @media (max-width: 1024px) {
            .main-content-notif {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0, boxSizing: "border-box", overflowX: "hidden" }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* MAIN CONTENT */}
        <main className="main-content-notif" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Dashboard Utama</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />


          {/* CONTAINER KONTEN */}
          <div style={{ padding: "20px 24px", width: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "16px" }}>
            
            {/* BANNER ATAS & AKSI */}
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                
                <div style={{ textAlign: "center", flex: 1 }}>
                  <h2 style={{ margin: "0 0 6px 0", 
                  fontSize: "18px", 
                  color: "#0f172a", 
                  fontWeight: "bold", 
                  fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
                  letterSpacing: "normal" }}
                >Pusat Notifikasi</h2>
                  <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Pemberitahuan alur kerja penilaian, permintaan review Kadiv, dan persetujuan Manager</p>
                </div>
              </div>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button 
                  onClick={() => setFilterUnread(!filterUnread)} 
                  style={{ backgroundColor: filterUnread ? "#ffedd5" : "white", border: "1px solid #cbd5e1", padding: "6px 12px", borderRadius: "6px", fontSize: "11px", cursor: "pointer", fontWeight: "500", color: "#334155" }}
                >
                  {filterUnread ? "Tampilkan Semua" : "Belum Dibaca Saja"}
                </button>
                <button 
                  onClick={handleMarkAllAsRead} 
                  style={{ backgroundColor: "white", border: "1px solid #cbd5e1", padding: "6px 12px", borderRadius: "6px", fontSize: "11px", cursor: "pointer", fontWeight: "500", color: "#334155", display: "flex", alignItems: "center", gap: "4px" }}
                >
                  <span>✓</span> Tandai Semua Dibaca
                </button>
              </div>
            </div>

            {/* DAFTAR NOTIFIKASI */}
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {isLoading && <p role="status">Memuat notifikasi...</p>}
              {error && <Alert variant="error">{error}</Alert>}
              {actionError && <Alert variant="error">{actionError}</Alert>}
              {filteredNotif.length === 0 ? (
                <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "32px", textAlign: "center", border: "1px solid #e2e8f0", color: "#64748b" }}>
                  Tidak ada notifikasi saat ini.
                </div>
              ) : (
                filteredNotif.map((item) => (
                  <div key={item.id} style={{ backgroundColor: "white", borderRadius: "10px", padding: "16px 20px", border: "1px solid #fdba74", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                    <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
                      <div style={{ backgroundColor: "#ffedd5", color: "#c2410c", width: "32px", height: "32px", borderRadius: "50%", display: "flex", justifyContent: "center", alignItems: "center", fontSize: "14px", marginTop: "2px", flexShrink: 0 }}>
                        🕒
                      </div>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
                          <strong style={{ fontSize: "12px", color: "#0f172a" }}>{item.title}</strong>
                          {item.unread && <span style={{ backgroundColor: "#ea580c", width: "7px", height: "7px", borderRadius: "50%", display: "inline-block" }}></span>}
                        </div>
                        <p style={{ margin: "0 0 4px 0", fontSize: "11px", color: "#475569" }}>{item.message}</p>
                        <span style={{ fontSize: "9px", color: "#94a3b8" }}>{item.time}</span>
                      </div>
                    </div>

                    <button 
                      onClick={() => handleOpenNotification(item)} 
                      style={{ background: "none", border: "none", color: "#2563eb", fontWeight: "bold", fontSize: "11px", cursor: "pointer", display: "flex", alignItems: "center", gap: "4px", flexShrink: 0 }}
                    >
                      Lihat →
                    </button>
                  </div>
                ))
              )}
            </div>

          </div>
        </main>

      </div>
    </>
  );
}