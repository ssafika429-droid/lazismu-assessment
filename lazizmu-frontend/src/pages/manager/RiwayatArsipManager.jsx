import { useState } from "react";
import useApiList, { normalizeAssessmentRecord } from "../../services/useApiList";
import {
  approvalService,
  assessmentService,
  getApiErrorMessage,
} from "../../services/api";
import { useNavigate } from "react-router-dom";
import SidebarManager from "./SidebarManager";
import NavbarHeader from "../../layouts/NavbarHeader";
import { FiSearch } from "react-icons/fi";
import "../../styles/global.css";
import PaginationControls from "../../components/PaginationControls";
import Alert from "../../components/Alert";
import ConfirmDialog from "../../components/ConfirmDialog";

export default function RiwayatArsipManager() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [closingAssessmentId, setClosingAssessmentId] = useState(null);
  const [closeError, setCloseError] = useState("");
  const [closeTarget, setCloseTarget] = useState(null);

  const {
    data: dataRiwayat,
    pagination,
    isLoading: dataRiwayatLoading,
    error: dataRiwayatError,
    reload,
  } = useApiList(
    assessmentService.list,
    { search: search.trim() || undefined, page, per_page: 15 },
    normalizeAssessmentRecord,
  );

  const requestCloseAssessment = (assessment) => setCloseTarget(assessment);

  const handleCloseAssessment = async (assessment) => {
    setCloseTarget(null);
    setCloseError("");
    setClosingAssessmentId(assessment.id);

    try {
      await approvalService.complete(assessment.id);
      await reload();
    } catch (error) {
      setCloseError(
        getApiErrorMessage(error, "Asesmen tidak berhasil ditutup."),
      );
    } finally {
      setClosingAssessmentId(null);
    }
  };

  return (
    <>
      <style>
        {`
          .main-content-riwayat-manager {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          @media (max-width: 1024px) {
            .main-content-riwayat-manager {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0, boxSizing: "border-box", overflowX: "hidden" }}>
        
        <SidebarManager isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="main-content-riwayat-manager" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowX: "hidden" }}>
          
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Dashboard Utama</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />


          <div style={{ padding: "20px 24px", width: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "16px", flex: 1 }}>
            {dataRiwayatLoading && <p role="status">Memuat arsip asesmen...</p>}
            {dataRiwayatError && <Alert variant="error">{dataRiwayatError}</Alert>}
            {closeError && <Alert variant="error" focusOnShow>{closeError}</Alert>}
            <ConfirmDialog
              open={closeTarget != null}
              title="Tutup asesmen ini?"
              tone="primary"
              confirmLabel="Ya, tutup asesmen"
              onCancel={() => setCloseTarget(null)}
              onConfirm={() => handleCloseAssessment(closeTarget)}
            >
              <p>Asesmen {closeTarget?.assessmentCode || closeTarget?.id} akan ditutup dan statusnya berubah menjadi SELESAI.</p>
            </ConfirmDialog>
            
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0" }}>
              <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Riwayat &amp; Arsip Keputusan Approval Manager</h2>
              <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>Daftar rekaman seluruh proses penilaian kinerja amil yang pernah Anda proses dalam sistem</p>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "14px 18px", border: "1px solid #e2e8f0" }}>
              <div style={{ position: "relative", width: "100%" }}>
                <span style={{ 
                    position: "absolute", 
                    left: "10px", 
                    top: "50%", 
                    transform: "translateY(-50%)", 
                    color: "#94a3b8", 
                    fontSize: "11px",
                    display: "flex",
                    alignItems: "center"
                  }}><FiSearch aria-hidden="true" /></span>
                <input 
                  type="text" 
                  placeholder="Cari berdasarkan nama amil, ID amil, atau ID asesmen..." 
                  value={search}
                  maxLength={100}
                  onChange={(e) => {
                    setPage(1);
                    setSearch(e.target.value);
                  }}
                  style={{ 
                    width: "100%", 
                    padding: "8px 12px 8px 36px", 
                    borderRadius: "6px", 
                    border: "1px solid #cbd5e1", 
                    fontSize: "11px", 
                    boxSizing: "border-box", 
                    backgroundColor: "#f8fafc",
                    color: "#0f172a" 
                  }}
                />
              </div>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "16px", border: "1px solid #e2e8f0", overflowX: "auto" }}>
              <div style={{ width: "100%", overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px", textAlign: "left", minWidth: "700px" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", fontSize: "9px", fontWeight: "bold", textTransform: "uppercase" }}>
                      <th style={{ padding: "10px 8px" }}>ID Asesmen</th>
                      <th style={{ padding: "10px 8px" }}>Nama Amil</th>
                      <th style={{ padding: "10px 8px" }}>Jenis Asesmen</th>
                      <th style={{ padding: "10px 8px" }}>Tanggal Berkas</th>
                      <th style={{ padding: "10px 8px" }}>Skor Resmi</th>
                      <th style={{ padding: "10px 8px" }}>Status Alur</th>
                      <th style={{ padding: "10px 8px" }}>Hasil Akhir</th>
                      <th style={{ padding: "10px 8px", textAlign: "right" }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataRiwayat.map((item, idx) => (
                      <tr key={idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "12px 8px", color: "#c2410c", fontWeight: "bold", fontSize: "10px" }}>{item.assessmentCode || item.id}</td>
                        <td style={{ padding: "12px 8px" }}>
                          <strong style={{ display: "block", color: "#0f172a" }}>{item.nama}</strong>
                          <span style={{ color: "#94a3b8", fontSize: "9px" }}>{item.uniqueId}</span>
                        </td>
                        <td style={{ padding: "12px 8px" }}>
                          <span style={{ backgroundColor: item.jenisBg, color: item.jenisColor, border: `1px solid ${item.jenisBorder}`, padding: "3px 8px", borderRadius: "6px", fontSize: "10px", fontWeight: "bold", whiteSpace: "nowrap" }}>
                            {item.jenis}
                          </span>
                        </td>
                        <td style={{ padding: "12px 8px", color: "#475569" }}>{item.tanggal}</td>
                        <td style={{ padding: "12px 8px", fontWeight: "bold", color: "#0f172a" }}>{item.skor}</td>
                        <td style={{ padding: "12px 8px" }}>
                          <span style={{ backgroundColor: "#f0fdf4", color: "#16a34a", border: "1px solid #bbf7d0", padding: "3px 8px", borderRadius: "12px", fontSize: "9px", fontWeight: "bold", whiteSpace: "nowrap", display: "inline-block" }}>
                            ● {item.status}
                          </span>
                        </td>
                        <td style={{ padding: "12px 8px", color: "#334155", whiteSpace: "nowrap" }}>{item.hasilAkhir || "—"}</td>
                        <td style={{ padding: "12px 8px", textAlign: "right" }}>
                          <button 
                            onClick={() => {
                              navigate("/detail-asesmen", { state: { amil: item, from: "/manager/riwayat" } });
                            }} 
                            style={{ backgroundColor: "#f8fafc", color: "#475569", border: "1px solid #cbd5e1", padding: "5px 12px", borderRadius: "6px", fontSize: "11px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "4px", whiteSpace: "nowrap" }}
                          >
                            👁 Buka Detail
                          </button>
                          {item.status === "DISETUJUI" && (
                            <button
                              disabled={closingAssessmentId === item.id}
                              onClick={() => requestCloseAssessment(item)}
                              style={{ marginLeft: 8, backgroundColor: "#16a34a", color: "white", border: "none", padding: "5px 12px", borderRadius: "6px", fontSize: "11px", cursor: closingAssessmentId === item.id ? "wait" : "pointer", whiteSpace: "nowrap" }}
                            >
                              {closingAssessmentId === item.id ? "Menutup..." : "Tutup asesmen"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <PaginationControls
              pagination={pagination}
              isLoading={dataRiwayatLoading}
              onPageChange={setPage}
              itemLabel="asesmen"
              ariaLabel="Navigasi halaman arsip asesmen"
            />

          </div>

          <footer style={{ textAlign: "center", padding: "16px", fontSize: "10px", color: "#94a3b8", borderTop: "1px solid #e2e8f0", marginTop: "auto" }}>
            Sistem Penilaian dan Asesmen Karyawan Lazismu &copy; 2026 &bull; Lembaga Amil Zakat Infaq dan Shadaqah Muhammadiyah
          </footer>
        </main>

      </div>
    </>
  );
}