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
    return "Anda tidak memiliki izin untuk melakukan tindakan ini.";
  }

  if (status === 404) {
    return "Data atau halaman yang diminta tidak ditemukan.";
  }

  if (status === 408 || status === 504) {
    return "Server tidak menyelesaikan permintaan tepat waktu. Coba lagi.";
  }

  if (status === 422) {
    const errors = error.response.data?.errors;

    if (errors && typeof errors === "object") {
      const messages = Object.values(errors)
        .flat()
        .filter((message) => typeof message === "string");

      if (messages.length > 0) return messages.join(" ");
    }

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
