import { useState } from "react";
import useApiList, { normalizeNotificationRecord } from "../../services/useApiList";
import { notificationService, getApiErrorMessage } from "../../services/api";
import { getNotificationDestination } from "../../services/notificationNavigation";
import { useNavigate } from "react-router-dom";
import SidebarManager from "./SidebarManager";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";
import Alert from "../../components/Alert";

export default function NotifikasiManager() {
  const navigate = useNavigate();
  const [filterBelumDibaca, setFilterBelumDibaca] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const { data: notifikasiList, isLoading, error, reload } = useApiList(notificationService.list, {}, normalizeNotificationRecord);

  const [actionError, setActionError] = useState("");

  const handleTandaiSemuaDibaca = async () => {
    setActionError("");
    try {
      await Promise.all(notifikasiList.filter((item) => !item.dibaca).map((item) => notificationService.markAsRead(item.id)));
      await reload();
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, "Gagal memperbarui notifikasi."));
    }
  };

  const handleOpenNotification = async (item) => {
    if (!item.dibaca) {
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

  const filteredNotif = filterBelumDibaca 
    ? notifikasiList.filter(item => !item.dibaca) 
    : notifikasiList;

  return (
    <>
      <style>
        {`
          .main-content-notif-manager {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          @media (max-width: 1024px) {
            .main-content-notif-manager {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0, boxSizing: "border-box", overflowX: "hidden" }}>
        
        <SidebarManager isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="main-content-notif-manager" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Dashboard Utama</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />


          <div style={{ padding: "20px 24px", width: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "16px", flex: 1 }}>
            
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Pusat Notifikasi</h2>
                <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Pemberitahuan alur kerja penilaian, permintaan review Kadiv, dan persetujuan Manager.</p>
              </div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button 
                  onClick={() => setFilterBelumDibaca(!filterBelumDibaca)} 
                  style={{ backgroundColor: filterBelumDibaca ? "#eff6ff" : "white", color: filterBelumDibaca ? "#2563eb" : "#475569", border: "1px solid #cbd5e1", padding: "6px 12px", borderRadius: "8px", fontSize: "11px", fontWeight: "bold", cursor: "pointer" }}
                >
                  {filterBelumDibaca ? "Tampilkan Semua" : "Belum Dibaca Saja"}
                </button>
                <button 
                  onClick={handleTandaiSemuaDibaca} 
                  style={{ backgroundColor: "white", color: "#475569", border: "1px solid #cbd5e1", padding: "6px 12px", borderRadius: "8px", fontSize: "11px", fontWeight: "bold", cursor: "pointer", display: "flex", alignItems: "center", gap: "4px" }}
                >
                  <span>✓</span> Tandai Semua Dibaca
                </button>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {isLoading && <p role="status">Memuat notifikasi...</p>}
              {error && <Alert variant="error">{error}</Alert>}
              {actionError && <Alert variant="error">{actionError}</Alert>}
              {filteredNotif.length === 0 ? (
                <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "40px", textAlign: "center", border: "1px solid #e2e8f0", color: "#64748b" }}>
                  Tidak ada notifikasi saat ini.
                </div>
              ) : (
                filteredNotif.map((item) => (
                  <div key={item.id} style={{ backgroundColor: "white", borderRadius: "10px", padding: "16px 20px", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", borderLeft: item.dibaca ? "1px solid #e2e8f0" : "4px solid #ff5722" }}>
                    <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
                      <div style={{ backgroundColor: "#fff7ed", color: "#ea580c", width: "32px", height: "32px", borderRadius: "50%", display: "flex", justifyContent: "center", alignItems: "center", fontSize: "14px", flexShrink: 0, border: "1px solid #fed7aa" }}>
                        🕒
                      </div>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
                          <strong style={{ fontSize: "12px", color: "#0f172a" }}>{item.judul}</strong>
                          {!item.dibaca && <span style={{ width: "6px", height: "6px", backgroundColor: "#ff5722", borderRadius: "50%" }}></span>}
                        </div>
                        <p style={{ margin: "0 0 6px 0", fontSize: "11px", color: "#475569" }}>{item.pesan}</p>
                        <span style={{ fontSize: "9px", color: "#94a3b8" }}>{item.waktu}</span>
                      </div>
                    </div>
                    <button 
                      onClick={() => handleOpenNotification(item)} 
                      style={{ backgroundColor: "white", color: "#2563eb", border: "1px solid #cbd5e1", padding: "6px 12px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", cursor: "pointer", whiteSpace: "nowrap" }}
                    >
                      Lihat →
                    </button>
                  </div>
                ))
              )}
            </div>

          </div>

          <footer style={{ textAlign: "center", padding: "16px", fontSize: "10px", color: "#94a3b8", borderTop: "1px solid #e2e8f0", marginTop: "auto" }}>
            Sistem Penilaian dan Asesmen Karyawan Lazismu &copy; 2026 &bull; Lembaga Amil Zakat Infaq dan Shadaqah Muhammadiyah
          </footer>
        </main>

      </div>
    </>
  );
}