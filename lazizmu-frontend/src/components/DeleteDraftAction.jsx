import { useState } from "react";
import { FiTrash2 } from "react-icons/fi";
import ConfirmDialog from "./ConfirmDialog.jsx";
import { assessmentService } from "../services/api";
import Alert from "./Alert";

const buttonStyle = {
  backgroundColor: "#fef2f2",
  border: "1px solid #fca5a5",
  padding: "5px 12px",
  borderRadius: "8px",
  fontSize: "11px",
  cursor: "pointer",
  fontWeight: "bold",
  color: "#b91c1c",
  display: "inline-flex",
  alignItems: "center",
  gap: "4px",
};

const errorText = (error) =>
  error?.response?.data?.message
  || error?.response?.data?.errors?.assessment?.[0]
  || "Draft belum dapat dihapus. Coba lagi.";

/**
 * Tombol Hapus untuk satu baris asesmen. Hanya tampil bila server menyatakan asesmen dapat dihapus
 * (DRAFT yang belum pernah dikirim). Untuk asesmen lain ditampilkan keterangan singkat alasannya,
 * jadi tidak ada tombol yang pasti gagal tanpa penjelasan.
 */
export default function DeleteDraftAction({ item, onDeleted }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  if (!item?.is_deletable) {
    const reason = item?.delete_block_reason;
    if (!reason) return null;
    return (
      <span className="row-action-hint" title={reason} style={{ fontSize: 11, color: "#64748b" }}>
        Tidak dapat dihapus
      </span>
    );
  }

  const confirm = async () => {
    setBusy(true);
    setFailure("");
    try {
      await assessmentService.remove(item.id);
      setOpen(false);
      onDeleted?.(`Draft ${item.assessmentCode || ""} (${item.nama || "peserta"}) berhasil dihapus.`);
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        style={buttonStyle}
        aria-label={`Hapus draft ${item.assessmentCode || item.id}`}
        onClick={() => { setFailure(""); setOpen(true); }}
      >
        <FiTrash2 aria-hidden="true" /> Hapus
      </button>
      <ConfirmDialog
        open={open}
        title="Hapus draft asesmen?"
        confirmLabel="Hapus draft"
        busy={busy}
        onConfirm={confirm}
        onCancel={() => setOpen(false)}
      >
        <p>
          Draft <strong>{item.assessmentCode || item.id}</strong>{item.nama ? ` untuk ${item.nama}` : ""} beserta
          jawaban, nilai, dan dokumen yang sudah diunggah akan dihapus permanen dan tidak dapat dikembalikan.
        </p>
        <p>Hanya draft yang belum pernah dikirim yang dapat dihapus.</p>
        {failure && <Alert variant="error">{failure}</Alert>}
      </ConfirmDialog>
    </>
  );
}
