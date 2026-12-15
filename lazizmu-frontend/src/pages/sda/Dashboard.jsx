import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";
import {
  assessmentParticipantService,
  assessmentService,
  employeeService,
  getApiErrorMessage,
} from "../../services/api";
import { PARTICIPANT_SCOPES } from "../../services/participantScope";
import { uniqueStatusLabels } from "../../services/employeeStatus";
import useApiList, {
  fetchAssessmentSummary,
  normalizeAssessmentRecord,
} from "../../services/useApiList";
import Alert from "../../components/Alert";

export default function Dashboard() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [assessmentCounts, setAssessmentCounts] = useState(null);
  const [countsLoading, setCountsLoading] = useState(true);
  const [countsError, setCountsError] = useState("");
  const [employeeCount, setEmployeeCount] = useState(null);
  const [employeeCountLoading, setEmployeeCountLoading] = useState(true);
  const [employeeCountError, setEmployeeCountError] = useState("");
  const [pendingParticipants, setPendingParticipants] = useState(null);
  const [pendingParticipantsError, setPendingParticipantsError] = useState("");

  const assessmentQuery = useApiList(assessmentService.list, {}, normalizeAssessmentRecord);
  const assessmentTerbaru = [...assessmentQuery.data].sort((a, b) =>
    String(b.created_at || "").localeCompare(String(a.created_at || "")),
  );
  const isLoading = employeeCountLoading || assessmentQuery.isLoading || countsLoading;
  const dashboardError = employeeCountError || assessmentQuery.error || countsError;

  useEffect(() => {
    let active = true;

    employeeService.count()
      .then((response) => {
        const total = response.data?.data?.total;
        if (!Number.isInteger(total)) {
          throw new Error("Bentuk data jumlah karyawan dari server tidak sesuai kontrak.");
        }
        if (active) setEmployeeCount(total);
      })
      .catch((error) => {
        if (active) {
          setEmployeeCountError(getApiErrorMessage(error, "Gagal memuat jumlah karyawan."));
        }
      })
      .finally(() => {
        if (active) setEmployeeCountLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchAssessmentSummary(assessmentService.summary)
      .then((counts) => {
        if (active) {
          setAssessmentCounts({
            draftRevision: counts.byStatus("DRAFT") + counts.byStatus("PERLU_REVISI"),
            reviewKadiv: counts.byStatus("REVIEW_KADIV"),
            reviewManager: counts.byStatus("REVIEW_MANAGER"),
            completed: counts.byStatus("DISETUJUI") + counts.byStatus("SELESAI"),
          });
        }
      })
      .catch((error) => {
        if (active) setCountsError(getApiErrorMessage(error, "Gagal memuat ringkasan asesmen."));
      })
      .finally(() => {
        if (active) setCountsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Jumlah karyawan yang otomatis masuk cakupan penilaian tetapi belum memiliki asesmen.
  useEffect(() => {
    let active = true;
    Promise.all(PARTICIPANT_SCOPES.map((scope) =>
      assessmentParticipantService
        .list({ assessment_type: scope.code, state: "not_started", per_page: 1 })
        .then((response) => [scope.code, Number(response.data?.summary?.not_started ?? 0)]),
    ))
      .then((entries) => {
        if (active) setPendingParticipants(Object.fromEntries(entries));
      })
      .catch((error) => {
        if (active) {
          setPendingParticipantsError(
            getApiErrorMessage(error, "Ringkasan peserta otomatis belum dapat dimuat."),
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const stats = [
    { label: "TOTAL KARYAWAN", count: employeeCount ?? "—", subtext: "Data dari server", icon: "👥" },
    { label: "DRAFT / REVISI", count: assessmentCounts?.draftRevision ?? "—", subtext: "Menunggu pengajuan SDA", icon: "⚠️" },
    { label: "REVIEW KADIV", count: assessmentCounts?.reviewKadiv ?? "—", subtext: "Dalam proses telaah", icon: "⏳" },
    { label: "REVIEW MANAGER", count: assessmentCounts?.reviewManager ?? "—", subtext: "Menunggu persetujuan", icon: "📋" },
    { label: "ASESMEN SELESAI", count: assessmentCounts?.completed ?? "—", subtext: "Status dari server", icon: "✅" },
  ];

  const getStatusBadge = (status) => {
    switch (status) {
      case "Review Kadiv": return { bg: "#fff7ed", color: "#c2410c", border: "#fdba74" };
      case "Review Manager": return { bg: "#eff6ff", color: "#2563eb", border: "#bfdbfe" };
      case "Disetujui": return { bg: "#f0fdf4", color: "#15803d", border: "#bbf7d0" };
      case "Perlu Revisi": return { bg: "#fef2f2", color: "#dc2626", border: "#fecaca" };
      default: return { bg: "#f1f5f9", color: "#64748b", border: "#cbd5e1" };
    }
  };

  return (
    <>
      <style>
        {`
          .main-content-area {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          @media (max-width: 1024px) {
            .main-content-area {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
          @media (max-width: 900px) {
            .main-content-area {
              width: 100% !important;
            }
            .sda-dashboard-layout {
              width: 100% !important;
            }
            .sda-dashboard-content {
              padding: 16px 18px !important;
              min-width: 0;
            }
            .sda-dashboard-hero,
            .sda-dashboard-stats,
            .sda-dashboard-table-shell,
            .sda-dashboard-state {
              min-width: 0;
              max-width: 100%;
              box-sizing: border-box;
            }
            .sda-dashboard-hero h1,
            .sda-dashboard-hero p,
            .sda-dashboard-state {
              overflow-wrap: anywhere;
            }
            .sda-dashboard-stat {
              min-width: 0;
              overflow-wrap: anywhere;
            }
            .sda-dashboard-table-scroll {
              max-width: 100%;
              overflow-x: auto;
              -webkit-overflow-scrolling: touch;
            }
            .sda-dashboard-content button {
              min-height: 44px;
              touch-action: manipulation;
            }
          }
          @media (max-width: 600px) {
            .sda-dashboard-content {
              padding: 12px !important;
            }
            .sda-dashboard-hero {
              padding: 16px !important;
            }
            .sda-dashboard-hero h1 {
              font-size: 17px !important;
            }
            .sda-dashboard-stats {
              grid-template-columns: minmax(0, 1fr) !important;
              gap: 12px !important;
            }
            .sda-dashboard-table-heading {
              padding: 14px !important;
            }
          }
        `}
      </style>

      {/* Kontainer utama body diset overflow visible agar dropdown tidak terpotong di body */}
      <div className="sda-dashboard-layout" style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0, overflow: "visible" }}>
       
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="main-content-area" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "visible" }}>
          
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Dashboard Utama</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />

          <div className="sda-dashboard-content" style={{ padding: "20px 24px", width: "100%", boxSizing: "border-box", overflow: "visible" }}>
            
            {/* Banner Card */}
            <div className="sda-dashboard-hero" style={{ backgroundColor: "white", borderRadius: "10px", padding: "20px 24px", border: "1px solid #e2e8f0", marginBottom: "20px", textAlign: "center", width: "100%", boxSizing: "border-box" }}>
              <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", width: "100%" }}>
                <h1
                  style={{
                    margin: "0 0 6px 0",
                    fontSize: "18px",
                    color: "#0f172a",
                    fontWeight: "bold",
                    fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
                    letterSpacing: "normal",
                  }}
                >
                  Dashboard Sumber Daya Amil (SDA)
                </h1>
                <p style={{ margin: "0 0 16px 0", fontSize: "11px", color: "#64748b" }}>
                  Pusat penilaian kinerja, rekrutmen amil baru, dan evaluasi masa studi Lazismu.
                </p>
              </div>

              <div style={{ display: "flex", justifyContent: "center", gap: "10px", flexWrap: "wrap" }}>
                <button
                  onClick={() => navigate("/formulir-asesmen", { state: { from: "/dashboard-sda" } })}
                  style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "7px 16px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", cursor: "pointer" }}
                >
                  + Buat Penilaian
                </button>
              </div>
            </div>

            {/* Statistik Grid */}
            <div className="sda-dashboard-stats" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px", marginBottom: "20px", width: "100%", boxSizing: "border-box" }}>
              {stats.map((item, index) => (
                <div className="sda-dashboard-stat" key={index} style={{ backgroundColor: "white", borderRadius: "10px", padding: "16px", border: "1px solid #e2e8f0", textAlign: "center" }}>
                  <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "6px", fontSize: "10px", fontWeight: "bold", color: "#64748b", marginBottom: "8px", textTransform: "uppercase" }}>
                    <span>{item.label}</span> <span>{item.icon}</span>
                  </div>
                  <div style={{ fontSize: "24px", fontWeight: "bold", color: "#0f172a", marginBottom: "4px" }}>{item.count}</div>
                  <div style={{ fontSize: "10px", color: "#64748b" }}>{item.subtext}</div>
                </div>
              ))}
            </div>

            {/* Peserta otomatis yang belum dinilai */}
            <section aria-labelledby="sda-pending-participants" style={{ backgroundColor: "white", borderRadius: "10px", border: "1px solid #e2e8f0", padding: "16px", marginBottom: "20px", boxSizing: "border-box" }}>
              <h3 id="sda-pending-participants" style={{ margin: "0 0 4px 0", fontSize: "13px", color: "#0f172a" }}>Peserta Otomatis Belum Dinilai</h3>
              <p style={{ margin: "0 0 12px 0", fontSize: "11px", color: "#64748b" }}>
                Dihitung otomatis dari status karyawan di Data Karyawan. Klik untuk membuka daftar peserta.
              </p>
              {pendingParticipantsError ? (
                <p style={{ margin: 0, fontSize: "11px", color: "#b91c1c" }}>{pendingParticipantsError}</p>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "10px" }}>
                  {PARTICIPANT_SCOPES.map((scope) => (
                    <button
                      key={scope.code}
                      type="button"
                      onClick={() => navigate(scope.path)}
                      aria-label={`Buka peserta ${scope.label}`}
                      style={{ textAlign: "left", backgroundColor: "#fff7ed", border: "1px solid #fed7aa", borderRadius: "10px", padding: "12px", cursor: "pointer" }}
                    >
                      <span style={{ display: "block", fontSize: "10px", fontWeight: "bold", color: "#9a3412", textTransform: "uppercase" }}>{scope.label}</span>
                      <span style={{ display: "block", fontSize: "22px", fontWeight: "bold", color: "#0f172a" }}>
                        {pendingParticipants ? pendingParticipants[scope.code] : "—"}
                      </span>
                      <span style={{ fontSize: "10px", color: "#64748b" }}>{uniqueStatusLabels(scope.statuses).join(" / ")}</span>
                      {!scope.assessmentAvailable && (
                        <span style={{ display: "block", fontSize: "10px", color: "#b45309", marginTop: "2px" }}>Jenis asesmen belum tersedia</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {dashboardError && <Alert variant="error">{dashboardError}</Alert>}
            {isLoading && <p className="sda-dashboard-state" role="status">Memuat dashboard...</p>}

            {/* Tabel Assessment */}
            <div className="sda-dashboard-table-shell" style={{ backgroundColor: "white", borderRadius: "10px", border: "1px solid #e2e8f0", overflow: "visible", width: "100%", boxSizing: "border-box" }}>
              <div className="sda-dashboard-table-heading" style={{ padding: "16px 20px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                <div>
                  <h3 style={{ margin: "0 0 2px 0", fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>Assessment Terbaru</h3>
                  <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Daftar penilaian terkini yang sedang diproses dalam alur persetujuan</p>
                </div>
                <button onClick={() => navigate("/riwayat-penilaian")} style={{ background: "none", border: "none", color: "#ff5722", fontWeight: "bold", cursor: "pointer", fontSize: "11px" }}>Semua Riwayat →</button>
              </div>

              <div className="sda-dashboard-table-scroll" style={{ width: "100%", overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px", textAlign: "left", minWidth: "600px" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", fontSize: "9px", fontWeight: "bold" }}>
                      <th style={{ padding: "10px 16px" }}>ID ASESMEN</th>
                      <th style={{ padding: "10px 16px" }}>KARYAWAN / CALON</th>
                      <th style={{ padding: "10px 16px" }}>JENIS ASESMEN</th>
                      <th style={{ padding: "10px 16px" }}>PERIODE</th>
                      <th style={{ padding: "10px 16px" }}>SKOR</th>
                      <th style={{ padding: "10px 16px" }}>STATUS</th>
                      <th style={{ padding: "10px 16px", textAlign: "center" }}>AKSI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!isLoading && !dashboardError && assessmentTerbaru.length === 0 && (
                      <tr><td colSpan="7" style={{ padding: 20, textAlign: "center", color: "#64748b" }}>Belum ada data asesmen.</td></tr>
                    )}
                    {assessmentTerbaru.map((item, index) => {
                      const badge = getStatusBadge(item.status);
                      return (
                        <tr key={index} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ padding: "12px 16px", fontWeight: "bold", color: "#c2410c", whiteSpace: "nowrap" }}>{item.id}</td>
                          <td style={{ padding: "12px 16px", fontWeight: "bold", color: "#0f172a" }}>{item.nama}</td>
                          <td style={{ padding: "12px 16px" }}>
                            <span style={{ border: "1px solid #cbd5e1", padding: "2px 8px", borderRadius: "8px", fontSize: "10px", fontWeight: "bold", color: "#334155", backgroundColor: "#f8fafc" }}>{item.jenis}</span>
                          </td>
                          <td style={{ padding: "12px 16px", color: "#334155" }}>{item.periode}</td>
                          <td style={{ padding: "12px 16px", fontWeight: "bold", color: "#0f172a" }}>{item.skor}</td>
                          <td style={{ padding: "12px 16px" }}>
                            <span style={{ border: `1px solid ${badge.border}`, backgroundColor: badge.bg, color: badge.color, padding: "3px 10px", borderRadius: "10px", fontWeight: "bold", fontSize: "10px", display: "inline-block", whiteSpace: "nowrap" }}>● {item.status}</span>
                          </td>
                          <td style={{ padding: "12px 16px", textAlign: "center" }}>
                            <button
                              onClick={() => {
                                navigate("/detail-asesmen", { state: { amil: item, from: "sda" } });
                              }}
                              style={{ backgroundColor: "#f1f5f9", border: "1px solid #cbd5e1", padding: "4px 10px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", cursor: "pointer", color: "#334155" }}
                            >
                              Detail
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        </main>

      </div>
    </>
  );
}