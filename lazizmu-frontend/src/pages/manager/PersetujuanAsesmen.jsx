import { useState } from "react";
import { useNavigate } from "react-router-dom";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";
import { useAuth } from "../../auth/auth";
import useApiList from "../../services/useApiList";
import {
  approvalService,
  getApiErrorMessage,
  reportService,
} from "../../services/api";
import PaginationControls from "../../components/PaginationControls";
import Alert from "../../components/Alert";

function mapManagerQueue(record) {
  const employee = record.employee || {};
  const kadivReview = record.kadiv_review || {};
  const status = record.status || "";
  const normalizedStatus = status.toLowerCase();
  return {
    ...record,
    namaAmil: record.employee_name || employee.name || "",
    idKaryawan: record.employee_code || employee.employee_code || record.employee_id || "",
    jabatan: record.promotion_detail?.proposed_position || employee.position || "",
    jenisAsesmen: record.assessment_type?.name || record.assessment_type || "",
    direkomendasikanOleh: kadivReview.action || "",
    skor: record.score_percentage == null ? "" : `${Number(record.score_percentage).toFixed(2)}%`,
    status,
    catatanSda: record.sda_note || "Catatan SDA tidak disediakan oleh API.",
    catatanKadiv: kadivReview.comments || kadivReview.notes || "",
    waitingForManager: ["review_manager", "pending_manager", "manager_review", "menunggu persetujuan manager"].includes(normalizedStatus),
  };
}

export default function PersetujuanAsesmen() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const currentRole = user?.role === "manager" ? "Manager Eksekutif" : "Pengguna";
  const [page, setPage] = useState(1);

  const {
    data: records,
    pagination,
    isLoading,
    error: loadError,
    reload,
  } = useApiList(
    reportService.list,
    { status: "REVIEW_MANAGER", page, per_page: 15 },
    mapManagerQueue,
  );
  const antreanDecision = records.filter((item) => item.waitingForManager);
  const [decisionError, setDecisionError] = useState("");
  const [selectedItem, setSelectedItem] = useState(null);
  const [catatanManager, setCatatanManager] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const openDecisionModal = (item) => {
    setSelectedItem(item);
    setCatatanManager("");
  };

  const closeDecisionModal = () => {
    setSelectedItem(null);
    setCatatanManager("");
  };

  const handleFinalDecision = async (keputusan) => {
    if (!selectedItem?.id) {
      setDecisionError("ID asesmen dari server tidak tersedia.");
      return;
    }
    setDecisionError("");
    setIsSubmitting(true);
    try {
      const comments = catatanManager.trim();
      if (keputusan === "Revisi" && !comments) {
        setDecisionError("Catatan wajib diisi saat meminta evaluasi ulang.");
        return;
      }

      const payload = { comments };
      if (keputusan === "Setuju") {
        await approvalService.approve(selectedItem.id, payload);
      } else if (keputusan === "Revisi") {
        await approvalService.requestRevision(selectedItem.id, payload);
      } else {
        await approvalService.reject(selectedItem.id, payload);
      }
      if (page === 1) {
        await reload();
      } else {
        setPage(1);
      }
      closeDecisionModal();
    } catch (error) {
      setDecisionError(getApiErrorMessage(error, "Keputusan tidak berhasil disimpan."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9" }}>
      
      {/* SIDEBAR MANAGER */}
      <aside style={{ width: "240px", backgroundColor: "#0b1329", color: "#94a3b8", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "16px 0" }}>
        <div>
          <div style={{ padding: "0 20px 16px 20px", borderBottom: "1px solid #1e293b", display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{ backgroundColor: "#ff5722", width: "30px", height: "30px", borderRadius: "8px", display: "flex", justifyContent: "center", alignItems: "center", fontWeight: "bold", color: "white" }}>☼</div>
            <div>
              <h3 style={{ color: "white", fontSize: "14px", fontWeight: "bold", margin: 0 }}>LAZISMU</h3>
              <span style={{ fontSize: "10px", color: "#64748b" }}>Portal Eksekutif Manager</span>
            </div>
          </div>

          <div style={{ padding: "14px 20px", fontSize: "10px", textTransform: "uppercase" }}>
            <p style={{ margin: 0, color: "#475569", fontSize: "10px", fontWeight: "bold" }}>MODE AKSES PENGGUNA</p>
            <p style={{ margin: "2px 0 0 0", color: "#ff5722", fontWeight: "bold", fontSize: "11px" }}>{currentRole}</p>
          </div>

          <nav style={{ padding: "0 10px" }}>
            <div onClick={() => navigate("/manager/dashboard")} style={{ padding: "8px 14px", borderRadius: "8px", color: "#94a3b8", fontSize: "13px", cursor: "pointer", display: "flex", alignItems: "center", gap: "10px" }}>
              <span>⊞</span> Dashboard Manager
            </div>
            <div style={{ backgroundColor: "#ff5722", color: "white", padding: "9px 14px", borderRadius: "8px", marginBottom: "4px", cursor: "pointer", fontWeight: "bold", display: "flex", alignItems: "center", gap: "10px", fontSize: "13px" }}>
              <span>✅</span> Persetujuan Asesmen
            </div>
            <div onClick={() => navigate("/manager/laporan-eksekutif")} style={{ padding: "8px 14px", borderRadius: "8px", color: "#94a3b8", fontSize: "13px", cursor: "pointer", display: "flex", alignItems: "center", gap: "10px" }}>
              <span>📊</span> Laporan Eksekutif
            </div>

          </nav>
        </div>
      </aside>

      {/* AREA UTAMA */}
      <main style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        
        <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Dashboard Utama</strong></>
            }
          />


        {/* KONTEN */}
        <div style={{ padding: "24px" }}>
          
          <div style={{ backgroundColor: "white", borderRadius: "12px", padding: "20px", border: "1px solid #e2e8f0", marginBottom: "20px" }}>
            <h2 style={{ margin: 0, fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Panel Decision Executive Manager</h2>
            <p style={{ margin: "4px 0 0 0", color: "#64748b", fontSize: "12px" }}>Berikan keputusan akhir pengangkatan/promosi amil berdasarkan rekomendasi Kadiv & SDA.</p>
          </div>
          {loadError && <Alert variant="error">{loadError}</Alert>}
          {decisionError && <Alert variant="error">{decisionError}</Alert>}

          {/* TABEL ANTREAN APPROVAL */}
          <div style={{ backgroundColor: "white", borderRadius: "12px", border: "1px solid #e2e8f0", padding: "20px" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "12px" }}>
              <thead>
                <tr style={{ color: "#64748b", borderBottom: "1px solid #e2e8f0", textTransform: "uppercase", fontSize: "10px" }}>
                  <th style={{ padding: "10px" }}>Nama Amil</th>
                  <th style={{ padding: "10px" }}>Jabatan Target</th>
                  <th style={{ padding: "10px" }}>Jenis Asesmen</th>
                  <th style={{ padding: "10px" }}>Rekomendasi Kadiv</th>
                  <th style={{ padding: "10px" }}>Skor Evaluasi</th>
                  <th style={{ padding: "10px" }}>Status Keputusan</th>
                  <th style={{ padding: "10px", textAlign: "right" }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {isLoading && <tr><td colSpan="7" style={{ padding: 16 }}>Memuat antrean asesmen...</td></tr>}
                {!isLoading && !loadError && antreanDecision.length === 0 && (
                  <tr><td colSpan="7" style={{ padding: 16, textAlign: "center" }}>Tidak ada asesmen yang menunggu keputusan manager.</td></tr>
                )}
                {antreanDecision.map((item) => (
                  <tr key={item.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                    <td style={{ padding: "12px" }}>
                      <strong style={{ color: "#0f172a", display: "block" }}>{item.namaAmil}</strong>
                      <span style={{ color: "#64748b", fontSize: "11px" }}>{item.idKaryawan}</span>
                    </td>
                    <td style={{ padding: "12px", color: "#475569" }}>{item.jabatan}</td>
                    <td style={{ padding: "12px", fontWeight: "bold", color: "#2563eb" }}>{item.jenisAsesmen}</td>
                    <td style={{ padding: "12px", color: "#16a34a", fontSize: "11px" }}>{item.direkomendasikanOleh || "—"}</td>
                    <td style={{ padding: "12px", fontWeight: "bold", color: "#0f172a" }}>{item.skor}</td>
                    <td style={{ padding: "12px" }}>
                      <span style={{
                        backgroundColor: item.status.includes("Terbit") ? "#d1fae5" : item.status.includes("Tolak") ? "#fee2e2" : "#fff3cd",
                        color: item.status.includes("Terbit") ? "#065f46" : item.status.includes("Tolak") ? "#991b1b" : "#856404",
                        padding: "4px 8px",
                        borderRadius: "6px",
                        fontSize: "11px",
                        fontWeight: "bold"
                      }}>
                        ● {item.status}
                      </span>
                    </td>
                    <td style={{ padding: "12px", textAlign: "right" }}>
                      <button onClick={() => openDecisionModal(item)} style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "6px 12px", borderRadius: "6px", fontSize: "11px", cursor: "pointer", fontWeight: "bold" }}>
                        Proses Decision →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationControls
            pagination={pagination}
            isLoading={isLoading}
            onPageChange={setPage}
            itemLabel="asesmen"
            ariaLabel="Navigasi halaman antrean persetujuan manager"
          />

        </div>
      </main>

      {/* MODAL DECISION MANAGER */}
      {selectedItem && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.6)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000 }}>
          <div style={{ backgroundColor: "white", borderRadius: "12px", width: "90%", maxWidth: "650px", padding: "24px", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)" }}>
            
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e2e8f0", paddingBottom: "12px", marginBottom: "16px" }}>
              <h3 style={{ margin: 0, fontSize: "16px", color: "#0f172a" }}>Persetujuan SK Final: {selectedItem.namaAmil}</h3>
              <button onClick={closeDecisionModal} style={{ background: "none", border: "none", fontSize: "18px", cursor: "pointer", color: "#64748b" }}>✕</button>
            </div>

            <div style={{ fontSize: "12px", color: "#334155", display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", backgroundColor: "#f8fafc", padding: "12px", borderRadius: "8px" }}>
                <div><strong>Target Jabatan:</strong> {selectedItem.jabatan}</div>
                <div><strong>Jenis Asesmen:</strong> {selectedItem.jenisAsesmen}</div>
                <div><strong>ID Karyawan:</strong> {selectedItem.idKaryawan}</div>
                <div><strong>Skor Akhir Evaluasi:</strong> <span style={{ color: "#2563eb", fontWeight: "bold" }}>{selectedItem.skor}</span></div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div style={{ backgroundColor: "#f1f5f9", padding: "10px", borderRadius: "6px" }}>
                  <strong style={{ color: "#475569", display: "block", marginBottom: "4px" }}>Catatan Evaluasi SDA:</strong>
                  <p style={{ margin: 0, fontStyle: "italic", color: "#334155" }}>"{selectedItem.catatanSda || "Tidak ada catatan."}"</p>
                </div>
                <div style={{ backgroundColor: "#ecfdf5", padding: "10px", borderRadius: "6px", border: "1px solid #a7f3d0" }}>
                  <strong style={{ color: "#065f46", display: "block", marginBottom: "4px" }}>Catatan Kadiv:</strong>
                  <p style={{ margin: 0, fontStyle: "italic", color: "#047857" }}>"{selectedItem.catatanKadiv || "—"}"</p>
                </div>
              </div>

              <div>
                <label style={{ fontWeight: "bold", display: "block", marginBottom: "4px" }}>Instruksi / Catatan SK Manager:</label>
                <textarea
                  rows="3"
                  value={catatanManager}
                  onChange={(e) => setCatatanManager(e.target.value)}
                  placeholder="Masukkan instruksi khusus atau pertimbangan SK penetapan..."
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }}
                ></textarea>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px", borderTop: "1px solid #e2e8f0", paddingTop: "12px" }}>
              <button disabled={isSubmitting} onClick={() => handleFinalDecision("Revisi")} style={{ backgroundColor: "#dc2626", color: "white", border: "none", padding: "8px 16px", borderRadius: "6px", fontSize: "12px", cursor: isSubmitting ? "wait" : "pointer", fontWeight: "bold" }}>
                ✕ Minta Evaluasi Ulang
              </button>
              <button disabled={isSubmitting} onClick={() => handleFinalDecision("Setuju")} style={{ backgroundColor: "#16a34a", color: "white", border: "none", padding: "8px 16px", borderRadius: "6px", fontSize: "12px", cursor: isSubmitting ? "wait" : "pointer", fontWeight: "bold" }}>
                ✓ Disetujui & Terbitkan SK
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}