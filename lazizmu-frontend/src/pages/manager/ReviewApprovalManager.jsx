import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import useApiList, { normalizeAssessmentRecord } from "../../services/useApiList";
import {
  assessmentService,
  getApiErrorMessage,
  managerDashboardService,
} from "../../services/api";
import SidebarManager from "./SidebarManager";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";
import PaginationControls from "../../components/PaginationControls";
import Alert from "../../components/Alert";

export default function ReviewApprovalManager() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const assessmentQuery = useApiList(
    assessmentService.list,
    { status: "REVIEW_MANAGER", page, per_page: 15 },
    normalizeAssessmentRecord,
  );
  const { data: assessments, pagination, isLoading, error } = assessmentQuery;
  const pendingAssessments = assessments.filter((item) =>
    ["review_manager", "pending_manager", "manager_review", "menunggu persetujuan manager"].includes(
      String(item.status || "").toLowerCase(),
    ),
  );

  useEffect(() => {
    let active = true;
    managerDashboardService.summary()
      .then((response) => {
        if (active) setSummary(response.data?.data ?? null);
      })
      .catch((requestError) => {
        if (active) {
          setSummaryError(getApiErrorMessage(requestError, "Gagal memuat ringkasan dashboard."));
        }
      })
      .finally(() => {
        if (active) setSummaryLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <style>
        {`
          .main-content-reviewapproval {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          @media (max-width: 1024px) {
            .main-content-reviewapproval {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0, boxSizing: "border-box", overflowX: "hidden" }}>
        
        <SidebarManager isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="main-content-reviewapproval" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; Manager Eksekutif &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Review &amp; Approval</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />


          <div style={{ padding: "20px 24px", width: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "16px", flex: 1 }}>
            
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0" }}>
              <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Review &amp; Approval Manager</h2>
              <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Otoritas tertinggi penentuan hasil akhir seleksi rekrutmen, pengangkatan amil kontrak, dan penetapan Kepala Divisi Lazismu.</p>
            </div>
            {summaryError && <Alert variant="error">{summaryError}</Alert>}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px" }}>
              <div style={{ backgroundColor: "white", padding: "16px 20px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Laporan Masuk</span>
                  <span style={{ color: "#2563eb" }}>📄</span>
                </div>
                <h3 style={{ margin: "8px 0 4px 0", fontSize: "22px", fontWeight: "bold", color: "#0f172a" }}>{summaryLoading ? "…" : summary?.total_assessments ?? "—"}</h3>
                <span style={{ fontSize: "10px", color: "#94a3b8" }}>Total berkas dalam sistem</span>
              </div>

              <div style={{ backgroundColor: "white", padding: "16px 20px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Menunggu Approval</span>
                  <span style={{ color: "#ea580c" }}>🕒</span>
                </div>
                <h3 style={{ margin: "8px 0 4px 0", fontSize: "22px", fontWeight: "bold", color: "#0f172a" }}>{isLoading ? "…" : error ? "—" : pagination?.total ?? 0}</h3>
                <span style={{ fontSize: "10px", color: "#94a3b8" }}>Telah direview Kadiv</span>
              </div>

              <div style={{ backgroundColor: "white", padding: "16px 20px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Pengajuan Promosi</span>
                  <span style={{ color: "#9333ea" }}>📈</span>
                </div>
                <h3 style={{ margin: "8px 0 4px 0", fontSize: "22px", fontWeight: "bold", color: "#0f172a" }}>{summaryLoading ? "…" : summary?.promotion_assessments ?? "—"}</h3>
                <span style={{ fontSize: "10px", color: "#94a3b8" }}>Kandidat promosi pimpinan</span>
              </div>

              <div style={{ backgroundColor: "white", padding: "16px 20px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <span style={{ fontSize: "10px", color: "#64748b", fontWeight: "bold" }}>Selesai Diputuskan</span>
                  <span style={{ color: "#16a34a" }}>✓</span>
                </div>
                <h3 style={{ margin: "8px 0 4px 0", fontSize: "22px", fontWeight: "bold", color: "#0f172a" }}>{summaryLoading ? "…" : summary?.completed_decisions ?? "—"}</h3>
                <span style={{ fontSize: "10px", color: "#94a3b8" }}>Arsip persetujuan amil</span>
              </div>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "24px 16px", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                <div>
                  <h3 style={{ margin: "0 0 2px 0", fontSize: "13px", color: "#0f172a", fontWeight: "bold" }}>Assessment Menunggu Approval</h3>
                  <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Berkas yang telah selesai ditelaah oleh Kepala Divisi dan siap untuk penetapan keputusan akhir</p>
                </div>
                <span style={{ backgroundColor: "#f1f5f9", color: "#64748b", border: "1px solid #cbd5e1", padding: "4px 10px", borderRadius: "8px", fontSize: "10px", fontWeight: "bold" }}>
                  {summary?.waiting_manager_approval ?? (summaryLoading ? "…" : "—")} Menunggu Keputusan
                </span>
              </div>
              
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "40px 20px", border: "1px dashed #cbd5e1", borderRadius: "8px", backgroundColor: "#fafafa", gap: "8px", textAlign: "center" }}>
                {isLoading && <p role="status">Memuat daftar asesmen...</p>}
                {error && <Alert variant="error">{error}</Alert>}
                {!isLoading && !error && pendingAssessments.length === 0 && (
                  <>
                <div style={{ width: "36px", height: "36px", borderRadius: "50%", backgroundColor: "#f0fdf4", border: "1px solid #bbf7d0", display: "flex", justifyContent: "center", alignItems: "center", color: "#16a34a", fontSize: "16px" }}>
                  ✓
                </div>
                <strong style={{ fontSize: "12px", color: "#0f172a" }}>Tidak ada penilaian yang menunggu persetujuan saat ini</strong>
                  </>
                )}
                {pendingAssessments.map((item) => (
                  <div key={item.id} style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: 10, borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
                    <span>{item.nama} — {item.jenis} — {item.status}</span>
                    <button type="button" onClick={() => navigate("/manager/detail-asesmen", { state: { amil: item } })}>Detail</button>
                  </div>
                ))}
              </div>
              <PaginationControls
                pagination={pagination}
                isLoading={isLoading}
                onPageChange={setPage}
                itemLabel="asesmen"
                ariaLabel="Navigasi halaman antrean persetujuan manager"
              />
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