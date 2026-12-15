import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getApiErrorItems,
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

test("403 membedakan akun nonaktif dan peran yang tidak berhak, pesan tak dikenal tetap umum", () => {
  assert.match(getApiErrorMessage({ response: { status: 403, data: { message: "Akun tidak aktif." } } }), /Akun Anda tidak aktif/);
  assert.match(
    getApiErrorMessage({ response: { status: 403, data: { message: "Anda tidak memiliki akses ke resource ini." } } }),
    /Peran akun yang sedang masuk tidak berhak/,
  );
  assert.equal(
    getApiErrorMessage({ response: { status: 403, data: { message: "rahasia internal" } } }),
    "Anda tidak memiliki izin untuk melakukan tindakan ini.",
  );
});

test("500 tetap pesan gangguan server", () => {
  assert.equal(getApiErrorMessage({ response: { status: 500, data: {} } }), "Terjadi kesalahan pada server. Coba lagi nanti.");
});

test("422 menampilkan semua pesan validasi server secara terstruktur dan aman", () => {
  const error = {
    response: {
      status: 422,
      data: {
        message: "The given data was invalid.",
        errors: {
          period: ["Periode wajib diisi.", "Periode wajib diisi."],
          position: ["Jabatan tujuan wajib diisi."],
          sql: ["SQLSTATE[23000]: Integrity constraint violation at /var/www/app/X.php:12"],
          trace: ["Illuminate\\Database\\QueryException"],
          bad: [{ nested: true }, 42],
        },
      },
    },
  };
  assert.deepEqual(getApiErrorItems(error), ["Periode wajib diisi.", "Jabatan tujuan wajib diisi."]);
  assert.equal(getApiErrorMessage(error), "Periode wajib diisi. Jabatan tujuan wajib diisi.");
});

test("422 dengan format tidak dikenali memakai pesan cadangan", () => {
  const fallback = "Periksa kembali data yang diisi.";
  for (const errors of [undefined, null, [], "teks", { a: ["SQLSTATE[HY000] boom"] }]) {
    const error = { response: { status: 422, data: { message: "Exception at X.php:1", errors } } };
    assert.deepEqual(getApiErrorItems(error), []);
    assert.equal(getApiErrorMessage(error), fallback);
  }
  assert.deepEqual(getApiErrorItems({ response: { status: 500, data: { errors: { a: ["x"] } } } }), []);
});
