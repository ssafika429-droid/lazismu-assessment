import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/auth";
import { assessmentService } from "../services/api";
import Alert from "./Alert";
import {
  FILE_INPUT_ACCEPT,
  canDeleteFiles,
  canUploadFiles,
  fileErrorMessage,
  fileFormatLabel,
  formatFileSize,
  formatUploadDate,
  readDownloadError,
  readFilesResponse,
  validateSelectedFiles,
} from "../services/assessmentFiles";

// Bagian F. Bukti / Dokumen Pendukung — dokumen tersimpan di server (private).
// SDA: unggah saat Draf/Perlu Revisi, hapus saat Draf. Kadiv & Manager: lihat dan unduh.

const PANEL_CSS = `
  .afp-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
  .afp-item { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; background: white; }
  .afp-item-info { min-width: 0; flex: 1 1 220px; }
  .afp-item-name { font-size: 12px; color: #0f172a; display: block; overflow-wrap: anywhere; }
  .afp-actions { display: flex; gap: 8px; flex-wrap: wrap; }
  .afp-button { border-radius: 6px; padding: 5px 12px; font-size: 11px; font-weight: bold; cursor: pointer; border: 1px solid #cbd5e1; background: white; color: #334155; min-height: 30px; }
  .afp-button:disabled { cursor: not-allowed; opacity: 0.6; }
  .afp-danger { background: #fef2f2; border-color: #fecaca; color: #b91c1c; }
  @media (max-width: 640px) {
    .afp-header > label, .afp-actions, .afp-actions .afp-button { width: 100%; }
    .afp-actions .afp-button { flex: 1 1 auto; }
  }
`;

const boxStyle = {
  backgroundColor: "white",
  borderRadius: "10px",
  padding: "18px 20px",
  border: "1px solid #e2e8f0",
  textAlign: "left",
};
const noteStyle = { fontSize: "11px", color: "#64748b", margin: "0 0 10px" };
const emptyStyle = {
  border: "2px dashed #cbd5e1",
  borderRadius: "8px",
  padding: "20px",
  textAlign: "center",
  backgroundColor: "#f8fafc",
  color: "#64748b",
  fontSize: "11px",
};

function triggerBrowserDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename || "dokumen";
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const PREVIEWABLE_MIME = ["application/pdf", "image/jpeg", "image/png"];

export default function AssessmentFilesPanel({ assessmentId, className = "assessment-section", title = "📎 F. Bukti / Dokumen Pendukung", readOnly = false }) {
  const { user } = useAuth();
  const role = user?.role || "";
  const inputRef = useRef(null);
  const inputId = `assessment-files-input-${assessmentId ?? "baru"}`;

  const [loadState, setLoadState] = useState("idle");
  const [loadError, setLoadError] = useState("");
  const [listing, setListing] = useState(() => readFilesResponse(null));
  const [progress, setProgress] = useState(null);
  const [busyFileId, setBusyFileId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [success, setSuccess] = useState("");
  const [errors, setErrors] = useState([]);
  const [errorTitle, setErrorTitle] = useState("");

  const loadFiles = useCallback(async () => {
    if (!assessmentId) return;
    setLoadState("loading");
    setLoadError("");
    try {
      const response = await assessmentService.listFiles(assessmentId);
      setListing(readFilesResponse(response?.data));
      setLoadState("ready");
    } catch (error) {
      setLoadError(fileErrorMessage(error, "Daftar dokumen pendukung belum berhasil dimuat."));
      setLoadState("error");
    }
  }, [assessmentId]);

  useEffect(() => {
    if (!assessmentId) return undefined;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadFiles();
    });
    return () => {
      active = false;
    };
  }, [assessmentId, loadFiles]);

  const { files, status, permissions, limits } = listing;
  // readOnly (halaman Detail): hanya melihat dan mengunduh; unggah dan hapus dilakukan dari formulir.
  const canUpload = !readOnly && loadState === "ready" && canUploadFiles(role, status, permissions);
  const canDelete = !readOnly && loadState === "ready" && canDeleteFiles(role, status, permissions);
  const isUploading = progress !== null;
  const isFull = files.length >= limits.max_files;

  const handleSelectFiles = async (event) => {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    if (!canUpload || isUploading || selected.length === 0) return;

    setSuccess("");
    const { accepted, rejected } = validateSelectedFiles(selected, files.length, limits);
    const failures = rejected.map((item) => `${item.name}: ${item.reason}`);
    let uploaded = 0;

    for (const [index, file] of accepted.entries()) {
      setProgress({ name: file.name, index: index + 1, total: accepted.length, percent: 0 });
      try {
        await assessmentService.uploadFile(assessmentId, file, {
          onUploadProgress: (progressEvent) => {
            if (!progressEvent?.total) return;
            const percent = Math.min(100, Math.round((progressEvent.loaded / progressEvent.total) * 100));
            setProgress((current) => (current ? { ...current, percent } : current));
          },
        });
        uploaded += 1;
      } catch (error) {
        failures.push(`${file.name}: ${fileErrorMessage(error, "Dokumen gagal diunggah.")}`);
      }
    }

    setProgress(null);
    setErrors(failures);
    setErrorTitle(failures.length > 0 ? "Berkas belum berhasil diunggah. Periksa format dan ukuran berkas, lalu coba kembali." : "");
    if (uploaded > 0) {
      setSuccess(`${uploaded} dokumen berhasil diunggah dan tersimpan di server.`);
      await loadFiles();
    }
  };

  const handleDownload = async (file) => {
    setBusyFileId(file.id);
    setErrors([]);
    setErrorTitle("");
    try {
      const response = await assessmentService.downloadFile(assessmentId, file.id);
      triggerBrowserDownload(response.data, file.original_name);
    } catch (error) {
      setErrors([`${file.original_name}: ${await readDownloadError(error, "Dokumen gagal diunduh.")}`]);
      setErrorTitle("");
    } finally {
      setBusyFileId(null);
    }
  };

  const handlePreview = async (file) => {
    // Tab dibuka lebih dulu (masih dalam aksi klik) agar tidak diblokir popup blocker.
    const tab = window.open("", "_blank");
    setBusyFileId(file.id);
    setErrors([]);
    setErrorTitle("");
    try {
      const response = await assessmentService.downloadFile(assessmentId, file.id);
      const blob = new Blob([response.data], { type: file.mime_type });
      const url = URL.createObjectURL(blob);
      if (tab) {
        tab.location.href = url;
      } else {
        triggerBrowserDownload(blob, file.original_name);
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      if (tab) tab.close();
      setErrors([`${file.original_name}: ${await readDownloadError(error, "Dokumen gagal dibuka.")}`]);
      setErrorTitle("");
    } finally {
      setBusyFileId(null);
    }
  };

  const handleDelete = async (file) => {
    if (!canDelete) return;
    setBusyFileId(file.id);
    setErrors([]);
    setErrorTitle("");
    setSuccess("");
    try {
      await assessmentService.deleteFile(assessmentId, file.id);
      setConfirmDeleteId(null);
      setSuccess(`Dokumen "${file.original_name}" berhasil dihapus.`);
      await loadFiles();
    } catch (error) {
      setErrors([`${file.original_name}: ${fileErrorMessage(error, "Dokumen gagal dihapus.")}`]);
      setErrorTitle("");
    } finally {
      setBusyFileId(null);
    }
  };

  const roleNote = () => {
    if (role === "kadiv" || role === "manager") {
      return "Anda dapat melihat dan mengunduh dokumen. Unggah dan hapus dokumen dilakukan oleh SDA.";
    }
    if (role !== "sda") return null;
    if (status === "PERLU_REVISI") {
      return "Asesmen berstatus Perlu Revisi: dokumen baru boleh ditambahkan, tetapi dokumen tidak dapat dihapus.";
    }
    if (status && status !== "DRAFT") {
      return "Asesmen sudah diajukan, sehingga dokumen tidak dapat ditambah atau dihapus.";
    }
    return null;
  };

  return (
    <section className={className} aria-label="Bukti / Dokumen Pendukung" style={boxStyle}>
      <style>{PANEL_CSS}</style>
      <div className="afp-header">
        <div style={{ minWidth: 0 }}>
          <strong style={{ color: "#0f172a", fontSize: "13px", display: "block" }}>
            {title} ({files.length}/{limits.max_files})
          </strong>
          <span style={{ fontSize: "11px", color: "#64748b", display: "block" }}>
            Format PDF, JPG, JPEG, PNG, DOCX, atau XLSX · maksimal 5 MB per file · maksimal {limits.max_files} file.
          </span>
        </div>
        {canUpload && (
          <label
            htmlFor={inputId}
            className="afp-button"
            aria-disabled={isUploading || isFull}
            style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", ...(isUploading || isFull ? { opacity: 0.6, cursor: "not-allowed" } : {}) }}
          >
            ⬆ Pilih File
            <input
              id={inputId}
              ref={inputRef}
              type="file"
              multiple
              accept={FILE_INPUT_ACCEPT}
              disabled={isUploading || isFull}
              onChange={handleSelectFiles}
              aria-label="Pilih dokumen pendukung untuk diunggah"
              style={{ display: "none" }}
            />
          </label>
        )}
      </div>

      {!assessmentId ? (
        <div style={emptyStyle} role="note">
          Simpan Draft terlebih dahulu (tekan tombol mulai di atas: Buat draft, Lanjutkan draft, atau Perbaiki asesmen) sebelum mengunggah dokumen pendukung.
        </div>
      ) : loadState === "loading" || loadState === "idle" ? (
        <p role="status" style={noteStyle}>Memuat dokumen pendukung...</p>
      ) : loadState === "error" ? (
        <Alert variant="error">
          {loadError}{" "}
          <button type="button" className="afp-button" onClick={() => void loadFiles()}>Coba lagi</button>
        </Alert>
      ) : (
        <>
          {roleNote() && <p style={noteStyle}>{roleNote()}</p>}
          {canUpload && isFull && (
            <p style={noteStyle}>Batas {limits.max_files} dokumen sudah tercapai.{canDelete ? " Hapus dokumen lain untuk menambah yang baru." : ""}</p>
          )}

          {progress && (
            <div role="status" style={{ marginBottom: "10px", fontSize: "11px", color: "#334155" }}>
              Mengunggah {progress.name} ({progress.index}/{progress.total})... {progress.percent}%
              <progress
                value={progress.percent}
                max={100}
                aria-label={`Progres unggah ${progress.name}`}
                style={{ display: "block", width: "100%", marginTop: "4px" }}
              />
            </div>
          )}

          {files.length === 0 ? (
            <div style={emptyStyle}>
              Belum ada dokumen pendukung.{canUpload ? " Klik “Pilih File” untuk menambahkan." : ""}
            </div>
          ) : (
            <ul aria-label="Daftar dokumen pendukung" style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "8px" }}>
              {files.map((file) => (
                <li key={file.id} className="afp-item">
                  <div className="afp-item-info">
                    <strong className="afp-item-name">📄 {file.original_name}</strong>
                    <span style={{ fontSize: "10px", color: "#64748b" }}>
                      {fileFormatLabel(file)} · {formatFileSize(file.file_size)} · Diunggah {formatUploadDate(file.uploaded_at)}
                      {file.uploaded_by?.name ? ` oleh ${file.uploaded_by.name}` : ""}
                    </span>
                  </div>
                  <div className="afp-actions">
                    {confirmDeleteId === file.id ? (
                      <>
                        <span style={{ fontSize: "11px", color: "#b91c1c", alignSelf: "center" }}>Hapus dokumen ini? Tidak dapat dibatalkan.</span>
                        <button type="button" className="afp-button afp-danger" disabled={busyFileId !== null} onClick={() => void handleDelete(file)}>
                          Ya, hapus
                        </button>
                        <button type="button" className="afp-button" disabled={busyFileId !== null} onClick={() => setConfirmDeleteId(null)}>
                          Batal
                        </button>
                      </>
                    ) : (
                      <>
                        {PREVIEWABLE_MIME.includes(file.mime_type) && (
                          <button
                            type="button"
                            className="afp-button"
                            disabled={busyFileId !== null}
                            onClick={() => void handlePreview(file)}
                            aria-label={`Lihat ${file.original_name}`}
                          >
                            👁 Lihat
                          </button>
                        )}
                        <button
                          type="button"
                          className="afp-button"
                          disabled={busyFileId !== null}
                          onClick={() => void handleDownload(file)}
                          aria-label={`Unduh ${file.original_name}`}
                        >
                          {busyFileId === file.id ? "Memproses..." : "⬇ Unduh"}
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            className="afp-button afp-danger"
                            disabled={busyFileId !== null || isUploading}
                            onClick={() => setConfirmDeleteId(file.id)}
                            aria-label={`Hapus ${file.original_name}`}
                          >
                            🗑 Hapus
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {success && (
        <Alert variant="success" onClose={() => setSuccess("")}>{success}</Alert>
      )}
      {errors.length > 0 && (
        <Alert variant="error" title={errorTitle || undefined} focusOnShow items={errors.length === 1 && !errorTitle ? undefined : errors}>
          {errors.length === 1 && !errorTitle ? errors[0] : null}
        </Alert>
      )}
    </section>
  );
}
