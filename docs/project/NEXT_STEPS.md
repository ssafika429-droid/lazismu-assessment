# NEXT_STEPS

Hanya pekerjaan yang belum selesai. Hal yang sudah PASS tidak diulang.

## Kritis
1. **Putuskan jalur database deployment** (butuh keputusan pengguna): A = pindahkan DB berjalan (dump + restore + `migrate`, didahului pemeriksaan baca-saja `deploy/db-inspect`); B = DB kosong dari DDL inti + `migrate` lalu isi peran/divisi/jenis asesmen/akun/indikator/formulir lewat prosedur disetujui.
2. **Commit** 226 perubahan (setelah pengguna meninjau dan menyetujui). Pastikan `.env`, dump SQL, `.mcp.json`, `.codex\config.toml` tidak ikut.

## Tinggi
3. **Verifikasi laptop pada MySQL 8.4.3** (jalankan di laptop, bukan lewat bridge): backend `php artisan test` dengan DB uji terpisah; UI manual 4 jenis: buat → simpan → kirim; hapus draft; aktivasi versi; Detail.
4. **Bug E pada DB QA pengguna**: verifikasi manual; jangan diubah oleh AI tanpa izin.
5. **Ukur performa Lanjutkan Draft di laptop** (bandingkan dengan angka container di `PROJECT_STATUS.md`).

## Sedang
6. Import Excel (opsional, **butuh persetujuan rencana dulu**): lihat `EXCEL_IMPORT_DECISION_AND_AUDIT.md`; kemungkinan butuh migration (keputusan pemilik).
6b. Verifikasi 422 asli dari server dan sisa layar Alert di browser (opsional).
7. Perbarui `docs/README.md` bagian 5 (deployment sudah ada) dan tandai `docs/PROGRES-KELOLA-ASESMEN.md` sebagai historis.
8. Tinjau folder lama `D:\lazismu-assessment\lazismu-backend|lazizmu-frontend|docs`: setelah backup terverifikasi, pengguna memutuskan arsip/hapus (jangan oleh AI).

## Persiapan deployment (lihat `deploy/DEPLOYMENT.md`)
Server Linux + Nginx + PHP-FPM + MySQL 8.4; domain induk sama untuk frontend dan API, HTTPS; SMTP asli; `VITE_API_BASE_URL` produksi saat build; buang akun QA, buat akun asli, ganti semua password uji (`docs/security/TESTING_CREDENTIAL_ROTATION_PLAN.md`); jalankan `deploy/smoke-test.sh` dan siapkan `deploy/backup.sh`.

## Opsional
Rapikan dokumen DAY3 (tiga DDL kandidat) setelah keputusan skema; hapus berkas `.bak` deploy setelah ditinjau.

## Butuh keputusan pengguna
Jalur DB (A/B); waktu commit dan struktur commit; nasib folder lama; URL produksi; penyedia SMTP.
