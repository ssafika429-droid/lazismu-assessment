// Pesan validasi (HTTP 422) dari server dalam bentuk daftar. Hanya string yang aman ditampilkan:
// pesan yang tampak teknis (stack trace, SQL, path berkas, nama kelas) dibuang, duplikat digabung,
// dan panjangnya dibatasi. Mengembalikan [] bila format tidak dikenali (pemanggil memakai fallback).
const TECHNICAL_PATTERN = /SQLSTATE|stack trace|\bat\s+\S+\.php|\.php:\d+|Illuminate\\|App\\|vendor[\\/]|Exception\b|Traceback/i;
const MAX_MESSAGE_LENGTH = 300;

export const getApiErrorItems = (error) => {
  if (error?.response?.status !== 422) return [];
  const errors = error.response.data?.errors;
  if (!errors || typeof errors !== "object" || Array.isArray(errors)) return [];

  const seen = new Set();
  const items = [];
  Object.values(errors).flat().forEach((message) => {
    if (typeof message !== "string") return;
    const text = message.trim();
    if (!text || text.length > MAX_MESSAGE_LENGTH || TECHNICAL_PATTERN.test(text) || seen.has(text)) return;
    seen.add(text);
    items.push(text);
  });
  return items;
};

export const getApiErrorMessage = (
  error,
  fallback = "Permintaan gagal.",
) => {
  const status = error?.response?.status;

  if (!error?.response) {
    if (error?.code === "ECONNABORTED" || error?.code === "ETIMEDOUT") {
      return "Permintaan ke server melewati batas waktu. Coba lagi.";
    }

    if (error?.isAxiosError) {
      return "Tidak dapat terhubung ke server. Periksa koneksi dan konfigurasi API.";
    }

    return error?.message || fallback;
  }

  if (status === 401) {
    return "Sesi tidak valid atau kredensial salah. Silakan masuk kembali.";
  }

  if (status === 403) {
    // Hanya dua pesan backend yang dikenal dan aman yang dibedakan; selain itu pesan umum.
    const serverMessage = error.response.data?.message;
    if (serverMessage === "Akun tidak aktif.") {
      return "Akun Anda tidak aktif. Hubungi SDA atau administrator.";
    }
    if (
      serverMessage === "Anda tidak memiliki akses ke resource ini."
      || serverMessage === "Akun tidak memiliki akses untuk tindakan ini."
    ) {
      return "Peran akun yang sedang masuk tidak berhak melakukan tindakan ini. Masuk dengan akun SDA yang aktif.";
    }
    return "Anda tidak memiliki izin untuk melakukan tindakan ini.";
  }

  if (status === 404) {
    return "Data atau halaman yang diminta tidak ditemukan.";
  }

  if (status === 408 || status === 504) {
    return "Server tidak menyelesaikan permintaan tepat waktu. Coba lagi.";
  }

  if (status === 422) {
    const items = getApiErrorItems(error);
    if (items.length > 0) return items.join(" ");

    return "Periksa kembali data yang diisi.";
  }

  if (status >= 500) {
    return "Terjadi kesalahan pada server. Coba lagi nanti.";
  }

  return error.response.data?.message || fallback;
};

export const getQuestionBankErrorMessage = (
  error,
  fallback = "Permintaan Question Bank belum berhasil. Periksa kembali lalu coba lagi.",
) => {
  const status = error?.response?.status;

  if (status === 401) return "Sesi berakhir. Silakan masuk kembali.";
  if (status === 403) return "Akses ini hanya tersedia untuk pengguna SDA yang aktif.";
  if (status === 404) return "Data tidak ditemukan atau sudah tidak tersedia.";
  if (status === 409) {
    return "Data berubah atau konfigurasi tidak dapat diubah pada statusnya saat ini. Muat ulang halaman.";
  }
  if (
    status === 408 ||
    status === 504 ||
    status >= 500 ||
    (error?.isAxiosError && !error.response)
  ) {
    return getApiErrorMessage(error, fallback);
  }
  if (status === 422) return getApiErrorMessage(error, fallback);

  return fallback;
};
