import assert from "node:assert/strict";
import test from "node:test";
import {
  ALLOWED_FILE_EXTENSIONS,
  FILE_INPUT_ACCEPT,
  MAX_FILE_SIZE_BYTES,
  canDeleteFiles,
  canUploadFiles,
  fileErrorMessage,
  fileExtension,
  fileFormatLabel,
  formatFileSize,
  formatUploadDate,
  readDownloadError,
  readFilesResponse,
  validateSelectedFiles,
} from "./assessmentFiles.js";

const file = (name, size = 1000) => ({ name, size });

test("allowed formats and limits match the approved decision", () => {
  assert.deepEqual(ALLOWED_FILE_EXTENSIONS, ["pdf", "jpg", "jpeg", "png", "docx", "xlsx"]);
  assert.equal(FILE_INPUT_ACCEPT, ".pdf,.jpg,.jpeg,.png,.docx,.xlsx");
  assert.equal(MAX_FILE_SIZE_BYTES, 5 * 1024 * 1024);
});

test("accepts all six formats, case-insensitively", () => {
  const { accepted, rejected } = validateSelectedFiles(
    ["a.pdf", "b.jpg", "c.JPEG", "d.png", "e.docx", "f.XLSX"].map((name) => file(name)),
    0,
  );
  assert.equal(accepted.length, 6);
  assert.deepEqual(rejected, []);
});

test("exactly 5 MB passes; one byte more, other formats and empty files are rejected", () => {
  const { accepted, rejected } = validateSelectedFiles(
    [file("pas.pdf", MAX_FILE_SIZE_BYTES), file("besar.pdf", MAX_FILE_SIZE_BYTES + 1), file("x.exe"), file("y.doc"), file("tanpa-ekstensi"), file("kosong.pdf", 0)],
    0,
  );
  assert.deepEqual(accepted.map((item) => item.name), ["pas.pdf"]);
  assert.deepEqual(rejected.map((item) => item.reason), [
    "Ukuran melebihi 5 MB.",
    "Format harus PDF, JPG, JPEG, PNG, DOCX, atau XLSX.",
    "Format harus PDF, JPG, JPEG, PNG, DOCX, atau XLSX.",
    "Format harus PDF, JPG, JPEG, PNG, DOCX, atau XLSX.",
    "Berkas kosong.",
  ]);
});

test("never lets the total pass 10 files", () => {
  const { accepted, rejected } = validateSelectedFiles([file("a.pdf"), file("b.pdf"), file("c.pdf")], 8);
  assert.deepEqual(accepted.map((item) => item.name), ["a.pdf", "b.pdf"]);
  assert.deepEqual(rejected, [{ name: "c.pdf", reason: "Melebihi batas 10 dokumen per asesmen." }]);
  assert.equal(validateSelectedFiles([file("a.pdf")], 10).accepted.length, 0);
});

test("upload and delete rights follow role, status and the server's permission", () => {
  const all = { canUpload: true, canDelete: true };
  assert.equal(canUploadFiles("sda", "DRAFT", all), true);
  assert.equal(canUploadFiles("sda", "PERLU_REVISI", all), true);
  assert.equal(canUploadFiles("sda", "DIAJUKAN", all), false);
  assert.equal(canUploadFiles("kadiv", "DRAFT", all), false);
  assert.equal(canUploadFiles("manager", "DRAFT", all), false);
  assert.equal(canUploadFiles("sda", "DRAFT", { canUpload: false }), false);

  assert.equal(canDeleteFiles("sda", "DRAFT", all), true);
  assert.equal(canDeleteFiles("sda", "PERLU_REVISI", all), false);
  assert.equal(canDeleteFiles("manager", "DRAFT", all), false);
  assert.equal(canDeleteFiles("sda", "DRAFT", { canDelete: false }), false);
});

test("reads the list response safely", () => {
  const parsed = readFilesResponse({
    data: [{ id: 1, original_name: "a.pdf" }],
    meta: { assessment_status: "DRAFT", permissions: { can_upload: true, can_delete: false }, limits: { max_files: 10 } },
  });
  assert.equal(parsed.files.length, 1);
  assert.equal(parsed.status, "DRAFT");
  assert.deepEqual(parsed.permissions, { canUpload: true, canDelete: false });
  assert.deepEqual(readFilesResponse(undefined).permissions, { canUpload: false, canDelete: false });
});

test("formats sizes, dates, extensions and labels", () => {
  assert.equal(formatFileSize(500), "500 B");
  assert.equal(formatFileSize(2048), "2 KB");
  assert.equal(formatFileSize(1572864), "1,5 MB");
  assert.equal(formatFileSize(MAX_FILE_SIZE_BYTES), "5 MB");
  assert.equal(formatFileSize(null), "—");
  assert.equal(formatUploadDate("bukan tanggal"), "—");
  assert.notEqual(formatUploadDate("2026-12-10T09:00:00Z"), "—");
  assert.equal(fileExtension("Laporan.Final.PDF"), "pdf");
  assert.equal(fileExtension("tanpa"), "");
  assert.equal(fileFormatLabel({ original_name: "x.jpeg" }), "JPG");
  assert.equal(fileFormatLabel({ format: "XLSX" }), "XLSX");
});

test("error messages: 413 explained, 404 download message read from the blob", async () => {
  assert.match(fileErrorMessage({ response: { status: 413 } }, "x"), /maksimal 5 MB/);
  const blob = new Blob([JSON.stringify({ message: "Berkas dokumen tidak ditemukan di penyimpanan server." })]);
  assert.equal(
    await readDownloadError({ response: { status: 404, data: blob } }, "Gagal"),
    "Berkas dokumen tidak ditemukan di penyimpanan server.",
  );
  assert.equal(
    await readDownloadError({ response: { status: 500, data: new Blob(["{}"]) } }, "Gagal"),
    "Terjadi kesalahan pada server. Coba lagi nanti.",
  );
});
