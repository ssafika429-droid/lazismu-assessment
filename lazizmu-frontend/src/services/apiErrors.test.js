import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getApiErrorMessage,
  getQuestionBankErrorMessage,
} from "./apiErrors.js";

test("401 requests report an authentication or session problem", () => {
  assert.match(
    getApiErrorMessage({
      response: { status: 401, data: { message: "Unauthorized" } },
    }),
    /Sesi tidak valid atau kredensial salah/,
  );
});

test("403 and 404 responses use safe role and resource messages", () => {
  assert.equal(
    getApiErrorMessage({
      response: { status: 403, data: { message: "internal permission detail" } },
    }),
    "Anda tidak memiliki izin untuk melakukan tindakan ini.",
  );
  assert.equal(
    getApiErrorMessage({
      response: { status: 404, data: { message: "internal route detail" } },
    }),
    "Data atau halaman yang diminta tidak ditemukan.",
  );
});

test("422 responses show field validation messages", () => {
  assert.equal(
    getApiErrorMessage({
      response: {
        status: 422,
        data: { errors: { email: ["Email wajib diisi."], name: ["Nama wajib diisi."] } },
      },
    }),
    "Email wajib diisi. Nama wajib diisi.",
  );
  assert.equal(
    getApiErrorMessage({
      response: { status: 422, data: { errors: { field: [{ detail: "hidden" }] } } },
    }),
    "Periksa kembali data yang diisi.",
  );
});

test("server errors do not expose response details", () => {
  assert.equal(
    getApiErrorMessage({
      response: { status: 500, data: { message: "SQLSTATE: private database detail" } },
    }),
    "Terjadi kesalahan pada server. Coba lagi nanti.",
  );
});

test("HTTP timeout responses are distinct from server failures", () => {
  assert.equal(
    getApiErrorMessage({ response: { status: 504, data: {} } }),
    "Server tidak menyelesaikan permintaan tepat waktu. Coba lagi.",
  );
});

test("network and transport timeout errors have distinct messages", () => {
  assert.equal(
    getApiErrorMessage({ isAxiosError: true, code: "ERR_NETWORK" }),
    "Tidak dapat terhubung ke server. Periksa koneksi dan konfigurasi API.",
  );
  assert.equal(
    getApiErrorMessage({ isAxiosError: true, code: "ECONNABORTED" }),
    "Permintaan ke server melewati batas waktu. Coba lagi.",
  );
  assert.equal(
    getApiErrorMessage({ isAxiosError: true, code: "ETIMEDOUT" }),
    "Permintaan ke server melewati batas waktu. Coba lagi.",
  );
});

test("Question Bank errors keep role messages and safely handle server and network failures", () => {
  assert.equal(
    getQuestionBankErrorMessage({ response: { status: 403, data: {} } }),
    "Akses ini hanya tersedia untuk pengguna SDA yang aktif.",
  );
  assert.equal(
    getQuestionBankErrorMessage({
      response: { status: 500, data: { message: "private server detail" } },
    }),
    "Terjadi kesalahan pada server. Coba lagi nanti.",
  );
  assert.equal(
    getQuestionBankErrorMessage({ isAxiosError: true, code: "ETIMEDOUT" }),
    "Permintaan ke server melewati batas waktu. Coba lagi.",
  );
});

test("non-HTTP application errors preserve their message and caller fallback", () => {
  assert.equal(getApiErrorMessage(new Error("Invalid response shape")), "Invalid response shape");
  assert.equal(getApiErrorMessage({}, "Custom fallback"), "Custom fallback");
});
