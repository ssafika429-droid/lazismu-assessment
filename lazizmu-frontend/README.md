# Sistem Penilaian Lazismu — Frontend

Frontend React + Vite terintegrasi dengan backend Laravel di folder `../lazismu-backend`. Kontrak aktual Fase 2–4 ada di [API_CONTRACT_FASE_2_4.md](../docs/api/API_CONTRACT_FASE_2_4.md). Build frontend saja tidak membuktikan koneksi API atau perilaku runtime.

## Menjalankan aplikasi

```bash
npm install
Copy-Item .env.example .env
npm run dev
```

Isi `VITE_API_BASE_URL` dengan origin backend Laravel, lalu restart Vite. Jangan taruh secret di variabel `VITE_*`; nilainya akan masuk ke bundle browser.

Untuk production, sediakan `VITE_API_BASE_URL` pada environment proses build. Build production gagal jika nilainya kosong, bukan URL absolut HTTP(S), memakai kredensial URL, atau menunjuk ke host lokal/loopback. URL production belum ditentukan di repository dan tidak boleh diganti dengan URL development.

## Integrasi API

Client API mengirim kredensial cookie dan header XSRF. Route privat memakai autentikasi Sanctum dan role tetap harus ditegakkan backend.

Route utama yang dipakai frontend meliputi login/profil/logout, karyawan/divisi/indikator, Question Bank, asesmen/questionnaire, review, laporan/dashboard, notifikasi, dan pemulihan password. Frontend memuat jenis asesmen aktif dari `/api/assessment-types` agar ID database tidak dipatok di bundle. Laporan memakai paginator Laravel; baca `data`, `links`, dan `meta` sesuai kontrak backend.

Manajemen akun masih diblokir: backend belum menyediakan route atau kebijakan provisioning akun. Halaman SDA tidak mengirim request pembuatan akun sampai kebijakan role, divisi, kredensial awal, dan pemulihan akun disetujui.

Promosi Manager belum didukung backend; UI menandai alur tersebut belum tersedia dan tidak membuat request asesmen dengan tipe yang tidak dikenal. Impor Excel dan unduh template juga belum tersedia di backend. Halaman rekrutmen tidak mengirim file dan menampilkan status bahwa fitur belum tersedia.

## Persyaratan Laravel Sanctum dan CORS

- Daftarkan origin frontend beserta port di `SANCTUM_STATEFUL_DOMAINS`.
- CORS harus mengizinkan origin frontend secara eksplisit, credentials, header dan method yang digunakan; jangan gunakan wildcard origin bersama credentials.
- Pastikan domain cookie session, `SESSION_SECURE_COOKIE`, dan `SameSite` sesuai topologi host/HTTPS.
- Aktifkan akses cookie untuk endpoint CSRF, login, profil, dan logout.
- Lindungi route memakai middleware/policy Laravel. `ProtectedRoute` hanya kontrol UX.

## Verifikasi lokal

```bash
npm run build
npm run lint
```

Jalankan lint dan build pada setiap perubahan. Build production juga memerlukan nilai `VITE_API_BASE_URL` dari konfigurasi deployment yang disetujui; build tidak membuktikan koneksi API atau perilaku browser.
