# DEPLOYMENT_READINESS — checklist berdasarkan bukti (2026-12-15)

**Kesimpulan jujur: BELUM siap produksi.** Kode sudah teruji di container; deployment dan verifikasi di lingkungan pengguna belum dilakukan.

## PASS (bukti ada, lingkungan container)
- Fitur inti 4 jenis asesmen: buat, isi, kirim, tinjau; tanpa asesmen ganda (UI e2e di MySQL 8.0 sekali pakai).
- Bank pertanyaan (hapus bersyarat 409), versi formulir + aktivasi ulang, hapus DRAFT, Detail snapshot-only.
- Optimasi Lanjutkan Draft: 15→7 request, duplikat 4→0, median tampil ~390→~170 ms (container).
- Alert global + penyempurnaan akhir (tautan validasi, penanda field, 422 terstruktur): vitest 237/237, node 78/78, ESLint bersih, e2e browser 25/25.
- phpunit 532/532 (SQLite :memory:). Berkas frontend laptop = container (13 berkas polish dicocokkan hash 2026-12-15; 54 berkas Alert sebelumnya).
- Panduan, contoh env/nginx, smoke test, backup ada di `deploy/`.

## BLOCKED (butuh keputusan/aksi pengguna)
- Jalur database: A (pindahkan DB berjalan) atau B (DB kosong dari DDL inti) — migration baseline tidak membuat 19 tabel inti.
- Domain induk sama untuk frontend+API, HTTPS.
- SMTP asli (lupa/reset password).
- `VITE_API_BASE_URL` produksi: build produksi ditolak guard tanpa nilai ini.
- Akun asli dibuat, semua akun/password uji dirotasi (`docs/security/TESTING_CREDENTIAL_ROTATION_PLAN.md`).
- 226+ perubahan belum di-commit (menunggu persetujuan).

## NOT VERIFIED
- **Backend dan UI di laptop dengan MySQL 8.4.3 lokal** (VM bridge tanpa PHP/MySQL; tidak terjangkau dari lingkungan pengembangan). Seluruh angka performa hanya dari container.
- Bug E pada DB QA `lazismu_ui_testing_20261209` (tidak disentuh).
- HTTP 422 asli dari server (hanya diuji dengan respons tiruan).
- Deployment nyata, smoke test di server, backup/restore, beban pengguna paralel.
- Fitur Excel: belum ada backend (lihat `EXCEL_IMPORT_DECISION_AND_AUDIT.md`); ditunda.
- Penyeragaman Alert pada layar yang tidak diaudit ulang di browser selain 4 form penilaian dan kartu kosong formulir.

## Urutan aman menuju deployment
1) Pengguna menjalankan test di laptop (MySQL 8.4.3, DB uji terpisah). 2) Putuskan jalur DB. 3) Review + commit. 4) Siapkan server sesuai `deploy/DEPLOYMENT.md`. 5) Smoke test.
