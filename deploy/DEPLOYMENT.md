# Panduan Deployment Lazismu Assessment

Dokumen ini untuk menaikkan aplikasi ke server sendiri (Linux + Nginx + PHP-FPM + MySQL).
Semua langkah di bawah dijalankan **di server**, bukan dari alat pengembangan.
Berkas contoh di folder ini: `backend.env.production.example`, `frontend.env.production.example`,
`nginx.example.conf`, `smoke-test.sh`, `backup.sh`.

## 0. Syarat yang harus beres sebelum mulai (BLOCKER)

1. **Skema dan data awal database.** Migrasi di repo ini *tidak membuat* 19 tabel inti
   (`users`, `roles`, `employees`, `assessments`, dst.): migrasi baseline hanya memeriksa bahwa tabel itu sudah ada.
   Hasil uji pada MySQL sekali pakai (MySQL 8.0, bukan 8.4, di lingkungan pengembangan):
   - **DDL inti (`docs/DAY3_CORE_DDL_CANDIDATE_MYSQL84.sql`, 19 tabel) + `php artisan migrate` = BERHASIL**: 15 migrasi jalan,
     skema akhir sama dengan DDL lengkap ditambah kolom `assessments.sda_conclusion`, kecuali collation tabel pendukung.
   - **DDL lengkap (`docs/DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql`, 32 tabel) + `migrate` = GAGAL** (tabel sudah ada).
     Pakai DDL lengkap hanya sebagai acuan/dokumentasi, bukan sebagai titik awal sebelum `migrate`.
   Pilih satu jalur (keputusan pemilik sistem/DBA):
   - **A. Memindahkan database yang sudah berjalan** (mysqldump berisi data, restore ke server baru, lalu `migrate`).
     Data nyata ikut pindah. Wajib didahului pemeriksaan baca-saja (bagian 2) agar tidak ada selisih skema.
   - **B. Database kosong dari DDL inti + `migrate`.** Setelah itu hanya ada 1 jenis asesmen (`PROMOSI_MANAGER`);
     peran `sda`/`kadiv`/`manager`, divisi, 3 jenis asesmen lain, akun asli, indikator, dan formulir harus diisi lewat
     prosedur yang disetujui (tidak ada seeder untuk itu). Cocok hanya bila memang ingin mulai dari data kosong.
2. **Domain.** Frontend dan API harus berada di domain induk yang sama (mis. `app.contoh.org` dan
   `api.contoh.org`) dan keduanya HTTPS. Login memakai cookie sesi; beda domain induk = login gagal.
3. **SMTP.** Fitur lupa/reset password mengirim email; tanpa SMTP asli fitur ini tidak berfungsi.
4. **Akun uji tidak ikut.** Jangan membawa akun QA/uji ke production; buat akun asli dan ganti semua password uji.

## 1. Kebutuhan server

PHP 8.3 (ekstensi: pdo_mysql, mbstring, openssl, fileinfo, ctype, tokenizer, xml, curl, zip),
Composer 2, MySQL 8.4, Nginx, Node 22 + npm (hanya untuk build frontend, boleh di mesin lain), sertifikat HTTPS.
Di `php.ini`: `upload_max_filesize=6M`, `post_max_size=8M` (aplikasi membatasi berkas 5 MB).

## 2. Database

1. **Periksa database asli secara baca-saja** (tanpa mengubah apa pun): ikuti `deploy/db-inspect/README.md`
   (`inspect-db.ps1` lalu `node compare-schema.mjs`). Hasil KURANG/BERBEDA/EXTRA menentukan jalur A atau B.
2. **Backup dulu** database target (jika sudah berisi data) dengan `backup.sh`, dan uji pemulihannya (bagian 7).
3. Buat akun MySQL khusus aplikasi (bukan root) dengan hak `SELECT, INSERT, UPDATE, DELETE` pada database aplikasi.
   Akun terpisah dengan hak DDL dipakai hanya saat menjalankan migrasi, lalu dilepas.
4. **Jika skema sudah ada (jalur A, atau database dibuat dari DDL) tetapi tabel `migrations` belum lengkap**, JANGAN langsung `migrate`:
   migrasi pembuat tabel akan gagal di migrasi pertama ("table already exists") tanpa mengubah apa pun. Selaraskan catatan dulu:
   ```bash
   php artisan migrate:status                    # lihat Ran/Pending
   php artisan migrations:reconcile              # DRY-RUN: tampilkan rencana, tidak menulis apa pun
   php artisan migrations:reconcile --apply      # setelah rencana disetujui; minta konfirmasi, hanya menulis catatan
   php artisan migrate --force                   # sisa migrasi (tambahan kolom/koreksi CHECK/jenis Promosi Manager)
   ```
   `migrations:reconcile` hanya mencatat migrasi pembuat tabel yang tabel dan kolomnya terverifikasi lengkap (11 migrasi);
   migrasi yang mengubah kolom/constraint/data tidak pernah dicatat olehnya. Jika ada tabel/kolom yang kurang, ia
   membiarkannya dan keluar dengan galat: selaraskan skema dengan DBA dulu. Perintah ini tidak membuat tabel `migrations`
   (gunakan `php artisan migrate:install` bila belum ada) dan belum pernah dijalankan pada database Anda.
   Catatan: `migrate --pretend` tidak bisa mendeteksi tabel yang sudah ada, jadi tetap menampilkan `create table`; jangan jadikan itu dasar keputusan.
5. Migrasi yang tersisa setelah rekonsiliasi (diuji pada salinan sekali pakai dengan keadaan seperti database testing):
   - `2026_10_05_130000`: menambah `assessment_attendance.business_trip_days`; dilewati jika kolom sudah ada.
   - `2026_11_22_000001`: mengoreksi 3 CHECK Question Bank. Jika definisi sudah target, tidak mengubah apa pun.
     Sebelum ALTER pertama ia memeriksa SEMUA hal: tabel/kolom, ketiga CHECK dikenal dan ENFORCED, dan data historis.
     Bila ada yang gagal pada tahap itu, tidak ada yang berubah. Introducer charset di definisi CHECK (`_utf8mb4`, `_cp850`,
     `_latin1`, dst.) tersimpan di metadata server menurut charset klien saat DDL dimuat (mis. `mysql.exe` di konsol Windows
     memberi `_cp850`). Introducer kompatibel-ASCII yang diterima: ascii, latin1, utf8, utf8mb3, utf8mb4, cp437, cp850, cp852,
     cp1250, cp1252; charset lain atau nilai selain SCORE/TEXT ditolak ("unknown definition").
     RISIKO: tiga ALTER terpisah (satu per tabel) adalah DDL yang tidak bisa di-rollback. Jika ALTER ke-2 atau ke-3 gagal
     (lock timeout, koneksi putus, ada baris baru yang melanggar), CHECK yang sudah diganti tetap target, sisanya tetap lama,
     dan migrasi tidak tercatat; pesan galat menyebut mana yang sudah/belum berubah. Pulihkan dengan menjalankan `migrate`
     lagi (CHECK yang sudah target dilewati). Jangan memakai `migrate:rollback` untuk ini. Jalankan di jam sepi dan setelah backup.
     Periksa lebih dulu, baca-saja: `php artisan question-bank:inspect-checks` (memakai PDO Laravel yang sama; menampilkan introducer
     dan apakah migrasi mengenali tiap CHECK; berhenti dengan kode keluar 1 bila ada yang hilang/tidak dikenal).
   - `2026_12_10_000002`: menambah SATU baris `PROMOSI_MANAGER` di `assessment_types`; dilewati jika sudah ada. `down()` menolak jika sudah dipakai.
   - `2026_12_10_000001` (kolom `sda_conclusion`): dilewati jika kolom ada; `down()` menolak menghapus kolom.
   Backup dan persetujuan tetap wajib sebelum `migrate --force`.
6. Setelah migrasi: `php artisan migrate:status` harus 16/16 Ran. **Jangan** menjalankan `db:seed`: seeder bawaan hanya membuat akun uji dan menolak berjalan di production.
7. Akun pengguna: halaman Kelola Akun belum punya endpoint (sengaja dinonaktifkan), jadi akun dibuat dari server dengan
   `php artisan accounts:create <username> <sda|kadiv|manager> --name="Nama" --email=alamat@contoh.org [--division=KODE]`.
   Password diminta lewat prompt tersembunyi (min. 12 karakter) dan tidak pernah dicetak; kadiv wajib `--division`.
   Perintah ini hanya memakai role dan divisi yang sudah ada (tidak membuat role/divisi, tidak mengubah hak akses).
   Email dipakai untuk reset password. Kebijakan siapa yang boleh membuat akun tetap keputusan pemilik sistem.

## 3. Backend

```bash
cd /var/www/lazismu/backend            # isi folder lazismu-backend (tanpa .env, tanpa vendor)
composer install --no-dev --optimize-autoloader
cp /jalur/aman/backend.env.production.example .env   # lalu isi nilainya
php artisan key:generate               # sekali saja; JANGAN diganti setelah ada data sesi/enkripsi
chown -R www-data:www-data storage bootstrap/cache
chmod -R u+rwX,g+rwX storage bootstrap/cache
php artisan config:cache && php artisan route:cache && php artisan event:cache
```

Jangan ikut ke server (salin hanya kode aplikasi): `.env*` lokal, `lazismu-backend/prepare-qa-accounts.php`,
`lazismu-backend/restore_assessment_types.php`, `database/database.sqlite`, `database/sql/`, `database/migration-drafts/`,
`tests/`, semua `*.sql` (dump/DDL), folder `database-backups/`, `docs/`, dan `node_modules/`. Gunakan `git archive`/`rsync --exclude`
atau salin manual; jangan menyalin seluruh folder kerja.

Catatan:
- `.env` harus `chmod 600`, dimiliki pengguna PHP-FPM, dan tidak boleh berada di dalam `public/`.
- Berkas unggahan asesmen disimpan privat di `storage/app/private/assessment-files` dan hanya bisa diunduh
  lewat API yang memeriksa hak akses. Folder ini harus ikut dibackup (`backup.sh`). Tidak perlu `storage:link`.
- Setelah mengubah `.env`, jalankan ulang `php artisan config:cache`.
- Di belakang load balancer/proxy HTTPS, atur trusted proxies; dengan Nginx langsung ke PHP-FPM seperti contoh, tidak perlu.

## 4. Frontend

Di mesin build (atau server):

```bash
cd lazizmu-frontend
npm ci
VITE_API_BASE_URL=https://api.contoh.org npm run build   # hasil di dist/
```

Salin isi `dist/` ke root web frontend (lihat `nginx.example.conf`). Alamat API tertanam saat build;
mengganti domain API = build ulang. Build production menolak alamat kosong/lokal/berisi kredensial.

## 5. Nginx dan HTTPS

Pakai `nginx.example.conf` sebagai dasar: HTTP dialihkan ke HTTPS, SPA memakai `try_files ... /index.html`,
API hanya membuka `public/`, `client_max_body_size 6m`, file tersembunyi ditolak.

## 6. Uji asap setelah deploy

```bash
API_URL=https://api.contoh.org APP_ORIGIN=https://app.contoh.org deploy/smoke-test.sh
# Dengan uji login (kredensial hanya dari lingkungan, jangan ditulis di berkas):
SMOKE_LOGIN=... SMOKE_PASSWORD=... API_URL=... APP_ORIGIN=... deploy/smoke-test.sh
```

Lalu uji manual di peramban, per peran (SDA, Kadiv, Manager):
login, Kelola Asesmen (terbitkan formulir tiap objek), Penilaian SDA tiap objek (simpan draf, unggah berkas, submit),
Review Kadiv, persetujuan Manager, Laporan, Riwayat, logout, reset password (email benar-benar sampai).

## 7. Backup dan pemulihan

- Jadwalkan `backup.sh` lewat cron harian (kredensial lewat file opsi `chmod 600`, bukan argumen).
  Akun backup cukup `SELECT, LOCK TABLES, SHOW VIEW, TRIGGER` (skrip memakai `--no-tablespaces`).
- Salin backup ke lokasi **di luar server**. Dump berisi data pribadi karyawan: simpan terenkripsi/terbatas aksesnya.
- **Uji pemulihan** (sudah diuji pada database sekali pakai: jumlah tabel, FK, baris, dan riwayat migrasi identik):
  ```bash
  mysql -e "CREATE DATABASE lazismu_pulih CHARACTER SET utf8mb4"
  gunzip -c /var/backups/lazismu/db-YYYYMMDD-HHMMSS.sql.gz | mysql --defaults-extra-file=~/.lazismu-backup.cnf lazismu_pulih
  tar -xzf /var/backups/lazismu/files-YYYYMMDD-HHMMSS.tgz -C /var/www/lazismu/backend/storage/app/private
  ```
  Bandingkan jumlah baris tabel utama dengan database asal sebelum menyatakan backup valid.

## 8. Rollback

Simpan rilis sebelumnya (folder atau tag). Rollback kode: kembalikan folder, `php artisan config:cache`.
Rollback database: pulihkan dari backup sebelum migrasi (migrasi baseline tidak bisa di-rollback; migrasi fitur hanya menambah).

## 9. Checklist go-live

- [ ] `APP_ENV=production`, `APP_DEBUG=false`, `SESSION_SECURE_COOKIE=true`, HTTPS aktif
- [ ] `CORS_ALLOWED_ORIGINS`, `SANCTUM_STATEFUL_DOMAINS`, `FRONTEND_URL` berisi domain frontend asli (bukan localhost)
- [ ] Akun database aplikasi non-root; password kuat; `.env` berizin 600
- [ ] Akun uji/QA tidak ada; password awal diganti
- [ ] SMTP diuji (reset password)
- [ ] `smoke-test.sh` lulus; alur 4 objek diuji dengan data nyata
- [ ] Backup berjalan dan pemulihan pernah diuji
- [ ] `grep -n "<" .env` kosong (tidak ada placeholder `<...>` yang tertinggal)
- [ ] Rute probe `/api/test/*` tidak ada di production (`php artisan route:list --path=api/test` kosong)

## 10. Status finalisasi (diperbarui 11 Desember 2026)

Hasil uji pada salinan disposable (MySQL 8.0.46 di lingkungan uji, bukan 8.4.3), tanpa menyentuh database utama:
backend 489 tes lulus, frontend 111 tes vitest lulus, lint bersih, production build berhasil, dan alur
SDA -> Kadiv -> Manager -> Selesai lulus lewat browser sungguhan. Sebelum go-live, ulangi uji di staging dengan MySQL 8.4.3.

### 10.1 Upgrade database utama (urutan wajib)

1. Backup baru database utama (`mysqldump`), simpan di luar server aplikasi.
2. `deploy\verify-primary-backup.ps1 -User root` pada salinan disposable (tahap 1: dry-run dan `--pretend`).
3. Tahap 2 dengan `-Apply` harus PASS: 16/16 migrasi Ran, 33 tabel, data lama utuh, 4 jenis asesmen.
4. Jendela pemeliharaan: matikan akses pengguna, backup ulang, lalu pada database utama jalankan berurutan:
   `php artisan migrations:reconcile` (dry-run; 8 migrasi pembuat tabel akan DIBIARKAN, itu benar),
   `php artisan migrate --pretend`, lalu `php artisan migrate --force`.
5. Verifikasi: `migrate:status` semua Ran, 4 jenis asesmen, jumlah baris tabel lama sama dengan sebelum migrasi.
6. Rollback = restore backup langkah 4. Jangan memaksa `reconcile --apply` untuk tabel yang belum ada.

### 10.2 Domain dan HTTPS

- [ ] Frontend dan API berada di domain induk yang sama (mis. `app.contoh.org` dan `api.contoh.org`) agar cookie Sanctum terkirim.
- [ ] `SESSION_DOMAIN=.contoh.org`, `SESSION_SECURE_COOKIE=true`, `SESSION_SAME_SITE=lax`.
- [ ] `SANCTUM_STATEFUL_DOMAINS` berisi host frontend (tanpa skema), `CORS_ALLOWED_ORIGINS` dan `FRONTEND_URL` berisi URL frontend `https://...`.
- [ ] `VITE_API_BASE_URL` diisi URL API produksi saat `npm run build` (jangan ubah tanpa persetujuan).
- [ ] Sertifikat HTTPS valid dan HTTP dialihkan ke HTTPS; login diuji di browser (cookie `Secure`, tidak ada error CORS/419).
- [ ] Nginx `client_max_body_size 6m`; PHP `upload_max_filesize=6M`, `post_max_size=8M`.

### 10.3 SMTP

- [ ] Isi `MAIL_MAILER=smtp`, host, port, enkripsi, username, password, `MAIL_FROM_ADDRESS` dengan data asli.
- [ ] Reset password menolak mailer `log`; uji kirim email nyata ke satu alamat uji dan buka tautannya.

### 10.4 Backup

- [ ] `deploy/backup.sh` dijadwalkan (cron harian), hasilnya disalin ke luar server, retensi ditentukan.
- [ ] Pemulihan dicoba ke database disposable (`verify-primary-backup.ps1`) minimal sekali sebelum go-live.

### 10.5 Akun dan Kelola Akun

Kelola Akun (`/kelola-akun`, khusus SDA) kini tersedia. Identitas orang selalu dipilih dari tabel `employees`;
akun ditautkan lewat `users.employee_id` (UNIQUE di database, jadi satu karyawan hanya bisa punya satu akun).
Peran yang didukung hanya SDA, Kadiv, Manager. Password sementara acak ditampilkan SATU kali saat akun dibuat atau direset;
pengguna wajib menggantinya saat login pertama (server menolak semua endpoint lain sebelum itu). Menonaktifkan, mengubah peran,
dan mereset akses mencabut semua token/sesi lama. Semua tindakan tercatat di `audit_logs` (`ACCOUNT_*`) tanpa password.
Akun tidak pernah dihapus, sehingga riwayat asesmen tetap utuh.

- [ ] Terapkan migrasi Kelola Akun mengikuti 10.7 (Anda yang menentukan kapan).
- [ ] Setelah migrasi: masuk sebagai SDA, tautkan akun SDA/Kadiv/Manager lama ke data karyawan yang benar secara manual
      (jangan menebak berdasarkan kemiripan nama; akun yang belum terverifikasi boleh dibiarkan tidak tertaut).
- [ ] Putuskan kebijakan: siapa yang memegang akun SDA, serah-terima password sementara (langsung ke orangnya), dan penonaktifan.
- [ ] `php artisan accounts:create` (CLI) tetap ada untuk keadaan darurat; akun yang dibuat lewat CLI belum tertaut ke karyawan.
- [ ] Akun uji/QA tidak ada di produksi; password awal diganti.

### 10.7 Menerapkan migrasi Kelola Akun (dijalankan oleh Anda)

Migrasi `2026_12_11_000001_add_employee_link_and_password_flag_to_users_table` hanya menambah dua kolom pada `users`:
`employee_id` (BIGINT UNSIGNED NULL, UNIQUE, FK ke `employees.id` RESTRICT) dan `must_change_password` (TINYINT(1) NOT NULL DEFAULT 0).
Tidak ada baris yang diubah atau dihapus; akun lama tetap tidak tertaut dan tidak diwajibkan ganti password.
Diuji pada MySQL 8.0.46 disposable (bukan 8.4.3): migrate, rollback, dan migrate ulang berhasil; jumlah dan isi akun lama tidak berubah.

1. Backup baru database utama (`mysqldump`), simpan di luar server aplikasi.
2. Jalankan `deploy\verify-primary-backup.ps1 -User root -Apply` pada salinan disposable. Kini yang diharapkan 16/16 migrasi Ran.
3. Pemeriksaan email duplikat (hanya SELECT, aman dijalankan). `users.email` sengaja BELUM diberi UNIQUE; login mencari username atau email dan
   menolak bila ada lebih dari satu akun yang cocok, jadi duplikat perlu dirapikan dulu:
   ```sql
   SELECT LOWER(email) AS email, COUNT(*) AS jumlah, GROUP_CONCAT(username) AS akun
   FROM users WHERE email IS NOT NULL AND email <> '' GROUP BY LOWER(email) HAVING COUNT(*) > 1;

   SELECT a.username AS username, b.username AS pemilik_email_sama
   FROM users a JOIN users b ON a.id <> b.id AND LOWER(a.username) = LOWER(b.email);
   ```
   Hasil kosong = aman. Bila ada baris, putuskan akun mana yang benar sebelum menambahkan UNIQUE pada email (tidak termasuk migrasi ini).
4. Jendela pemeliharaan, pada database utama: `php artisan migrate --pretend` (harus berisi 4 pernyataan `alter table users`, tanpa drop/update/delete),
   lalu `php artisan migrate --force`.
5. Verifikasi: `SHOW COLUMNS FROM users` memuat `employee_id` dan `must_change_password`; `SELECT COUNT(*) FROM users WHERE must_change_password = 1` = 0;
   jumlah baris `users` sama dengan sebelum migrasi; `php artisan migrate:status` 16/16 Ran.
6. Urutan rilis: migrasi dulu, baru backend, lalu frontend (`npm run build`). Kode login tetap berjalan pada skema lama, tetapi endpoint akun memerlukan kolom baru.
7. Rollback: `php artisan migrate:rollback --step=1` membuang dua kolom itu (tautan akun-karyawan hilang; akun, karyawan, dan riwayat tidak tersentuh),
   atau restore backup langkah 1.
### 10.6 Keputusan bisnis yang masih terbuka

- Kadiv reviewer untuk Promosi Manager, dan apakah dasbor Manager/Pengajuan Promosi ikut menghitung Promosi Manager.
- Arti kolom "Skor Nilai" di dasbor Kadiv (jumlah mentah `total_score` atau persentase berbobot `score_percentage`).
- Penempatan Hasil Psikotes dan perubahan database di `docs/PROGRES-KELOLA-ASESMEN.md`.
- Persetujuan tidak otomatis mengubah status karyawan; submit tanpa kehadiran masih diizinkan.
