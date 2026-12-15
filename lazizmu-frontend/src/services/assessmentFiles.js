// Bagian F. Bukti / Dokumen Pendukung.
//
// Validasi di sini hanya untuk umpan balik cepat di browser. Keputusan akhir
// (isi file sebenarnya, batas ukuran, jumlah, status, dan hak akses) tetap di server.
import { getApiErrorMessage } from "./apiErrors.js";

export const ALLOWED_FILE_EXTENSIONS = ["pdf", "jpg", "jpeg", "png", "docx", "xlsx"];
export const FILE_INPUT_ACCEPT = ALLOWED_FILE_EXTENSIONS.map((extension) => `.${extension}`).join(",");
export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_FILES = 10;
export const UPLOAD_STATUSES = ["DRAFT", "PERLU_REVISI"];
export const DELETE_STATUSES = ["DRAFT"];

const FORMAT_BY_EXTENSION = {
  pdf: "PDF",
  jpg: "JPG",
  jpeg: "JPG",
  png: "PNG",
  docx: "DOCX",
  xlsx: "XLSX",
};

export function fileExtension(name) {
  const match = /\.([^./\\]+)$/.exec(String(name ?? ""));
  return match ? match[1].toLowerCase() : "";
}

export function fileFormatLabel(file) {
  if (file?.format) return file.format;
  return FORMAT_BY_EXTENSION[fileExtension(file?.original_name ?? file?.name)] ?? "Dokumen";
}

export function formatFileSize(bytes) {
  if (bytes === null || bytes === undefined || bytes === "") return "—";
  const size = Number(bytes);
  if (!Number.isFinite(size) || size < 0) return "—";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) {
    return `${Math.max(1, Math.round(size / 1024)).toLocaleString("id-ID")} KB`;
  }
  const megabytes = Math.round((size / (1024 * 1024)) * 10) / 10;
  return `${megabytes.toLocaleString("id-ID", { maximumFractionDigits: 1 })} MB`;
}

export function formatUploadDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Memeriksa berkas yang dipilih sebelum dikirim. Berkas yang lolos tetap divalidasi ulang di server.
export function validateSelectedFiles(files, existingCount, limits = {}) {
  const maxFiles = Number(limits.max_files) || MAX_FILES;
  const maxSize = Number(limits.max_file_size_bytes) || MAX_FILE_SIZE_BYTES;
  const allowed = Array.isArray(limits.allowed_extensions) && limits.allowed_extensions.length > 0
    ? limits.allowed_extensions
    : ALLOWED_FILE_EXTENSIONS;
  const accepted = [];
  const rejected = [];
  let slots = Math.max(0, maxFiles - (Number(existingCount) || 0));

  for (const file of Array.from(files ?? [])) {
    const name = file?.name || "Dokumen";
    if (!allowed.includes(fileExtension(name))) {
      rejected.push({ name, reason: "Format harus PDF, JPG, JPEG, PNG, DOCX, atau XLSX." });
    } else if (Number(file?.size) > maxSize) {
      rejected.push({ name, reason: "Ukuran melebihi 5 MB." });
    } else if (Number(file?.size) === 0) {
      rejected.push({ name, reason: "Berkas kosong." });
    } else if (slots <= 0) {
      rejected.push({ name, reason: `Melebihi batas ${maxFiles} dokumen per asesmen.` });
    } else {
      accepted.push(file);
      slots -= 1;
    }
  }

  return { accepted, rejected };
}

// Membaca respons GET /assessments/{id}/files.
export function readFilesResponse(body) {
  const files = Array.isArray(body?.data) ? body.data : [];
  const meta = body?.meta ?? {};
  return {
    files,
    status: typeof meta.assessment_status === "string" ? meta.assessment_status : null,
    permissions: {
      canUpload: meta.permissions?.can_upload === true,
      canDelete: meta.permissions?.can_delete === true,
    },
    limits: {
      max_files: Number(meta.limits?.max_files) || MAX_FILES,
      max_file_size_bytes: Number(meta.limits?.max_file_size_bytes) || MAX_FILE_SIZE_BYTES,
      allowed_extensions: Array.isArray(meta.limits?.allowed_extensions)
        ? meta.limits.allowed_extensions
        : ALLOWED_FILE_EXTENSIONS,
    },
  };
}

// Tombol hanya tampil jika peran dan status di browser SERTA izin dari server sama-sama membolehkan.
export function canUploadFiles(role, status, permissions) {
  return role === "sda" && UPLOAD_STATUSES.includes(status) && permissions?.canUpload === true;
}

export function canDeleteFiles(role, status, permissions) {
  return role === "sda" && DELETE_STATUSES.includes(status) && permissions?.canDelete === true;
}

export function fileErrorMessage(error, fallback) {
  if (error?.response?.status === 413) {
    return "Ukuran dokumen melebihi batas yang diterima server (maksimal 5 MB).";
  }
  return getApiErrorMessage(error, fallback);
}

function readBlobText(blob) {
  if (typeof blob?.text === "function") return blob.text();
  if (typeof FileReader === "function" && typeof Blob === "function" && blob instanceof Blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
  }
  return null;
}

// Respons unduhan bertipe blob; pesan error JSON dari server perlu dibaca dulu.
export async function readDownloadError(error, fallback) {
  const textPromise = readBlobText(error?.response?.data);
  if (textPromise) {
    try {
      const parsed = JSON.parse(await textPromise);
      if (typeof parsed?.message === "string" && parsed.message.trim()) {
        if (error.response.status === 404) return parsed.message;
      }
    } catch {
      // Abaikan: pakai pesan umum di bawah.
    }
  }
  return fileErrorMessage(error, fallback);
}
