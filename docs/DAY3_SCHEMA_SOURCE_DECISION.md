# Day 3 — Keputusan Sumber Schema Core

> **Pembaruan keputusan 2026-12-06:** pengguna telah menetapkan
> `docs/DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql` sebagai referensi proyek
> full schema 32 tabel (19 Core, 7 Laravel Support, 6 Question Bank), SHA256
> `E9BD9ADCEDC8DB718BA5ADF8AB6D942F84436B044B4B3B41D7DBE3E3E0000C7D`.
> `docs/DAY3_CORE_DDL_CANDIDATE_MYSQL84.sql` tetap referensi Core 19 tabel,
> SHA256 `AA83CB9A7BF286764AFE91D9EEF16A8AAEC3BFA616459BA8FA586A242BE7C2B3`.
> Manifest statis berada di
> `lazismu-backend/database/schema/lazismu-core-v1.json`.
> Isi di bawah adalah catatan historis sebelum keputusan tersebut; kesimpulan
> tentang pemilihan sumber tidak lagi menjadi blocker. Riwayat migration
> environment dan parity database tetap **NOT VERIFIED**.

## Kesimpulan

Sumber struktur paling lengkap yang ditemukan adalah
`D:\lazismu-assessment\lazismu-backend\lazismu_assessment_revised.sql`.
File tersebut berada di luar root repository `lazismu-assessment-github`,
sehingga belum menjadi sumber yang terlacak oleh Git pada checkout ini.
Header file menyatakan MySQL 8.4.3 dan HeidiSQL 12.8; klaim dan provenance itu
belum diverifikasi secara independen.

File tersebut berisi definisi schema dan pernyataan data. Kandidat
`DAY3_CORE_DDL_CANDIDATE_MYSQL84.sql` hanya mengambil blok DDL, tidak
menyertakan data, `CREATE DATABASE`, atau `USE`. Nilai awal penghitung
`AUTO_INCREMENT` dari dump dihilangkan karena mencerminkan keadaan data pada
saat ekspor, bukan definisi struktur. Dua perubahan yang ditemukan di luar
`CREATE TABLE` dasar telah direkonsiliasi:

- `assessment_attendance.business_trip_days` ditambahkan dari migration
  `2026_10_05_130000_add_business_trip_days_to_assessment_attendance.php`.
- Perubahan akhir `assessment_scores` dan CHECK-nya dipertahankan dari
  `ALTER TABLE` pada sumber SQL.

Keputusan ini menetapkan file tersebut sebagai sumber kandidat terlengkap
yang tersedia untuk rekonstruksi. Ini **bukan** bukti bahwa database yang
sedang berjalan memiliki schema yang sama, bukan persetujuan untuk
mengeksekusi kandidat, dan bukan klaim kompatibilitas aktual MySQL 8.4.

## Inventaris 19 tabel inti

`PASS` berarti definisi tabel tersedia dari sumber yang disebut dan
direpresentasikan dalam kandidat. Status itu tidak menyatakan kesesuaian
dengan database aktual.

| Tabel | Sumber definisi | Kelengkapan kandidat | Status |
|---|---|---|---|
| `roles` | `lazismu_assessment_revised.sql` | DDL tabel, kolom, key, dan opsi tabel tersedia | PASS |
| `users` | `lazismu_assessment_revised.sql` | DDL tabel, kolom, key, FK, dan opsi tabel tersedia | PASS |
| `divisions` | `lazismu_assessment_revised.sql` | DDL tabel, kolom, key, dan opsi tabel tersedia | PASS |
| `employees` | `lazismu_assessment_revised.sql` | DDL tabel, kolom, key, FK, dan opsi tabel tersedia | PASS |
| `employee_status_histories` | `lazismu_assessment_revised.sql` | DDL tabel, kolom, key, FK, dan timestamp khusus tersedia | PASS |
| `assessment_types` | `lazismu_assessment_revised.sql` | DDL tabel, kolom, key, dan opsi tabel tersedia | PASS |
| `assessment_periods` | `lazismu_assessment_revised.sql` | DDL tabel dan CHECK rentang tanggal tersedia | PASS |
| `indicators` | `lazismu_assessment_revised.sql` | DDL tabel, key, FK, dan tiga CHECK tersedia | PASS |
| `assessments` | `lazismu_assessment_revised.sql` | DDL tabel, key, FK periode nullable, enum, dan CHECK tersedia | PASS |
| `assessment_scores` | SQL sumber: `CREATE TABLE` dan `ALTER TABLE` akhir | DDL final, FK, unique key, timestamp skor, dan CHECK tersedia | PASS |
| `assessment_attendance` | SQL sumber dan migration Laravel | DDL sumber ditambah `business_trip_days` dari migration | PASS |
| `assessment_interviews` | `lazismu_assessment_revised.sql` | DDL tabel, unique key, FK, dan timestamp tersedia | PASS |
| `assessment_tests` | `lazismu_assessment_revised.sql` | DDL tabel, unique key, FK, dan timestamp tersedia | PASS |
| `assessment_files` | `lazismu_assessment_revised.sql` | DDL tabel, key, FK, dan `uploaded_at` tersedia | PASS |
| `promotion_details` | `lazismu_assessment_revised.sql` | DDL tabel, unique key, FK, dan opsi tabel tersedia | PASS |
| `assessment_reviews` | `lazismu_assessment_revised.sql` | DDL tabel, key, FK, enum, dan `reviewed_at` tersedia | PASS |
| `assessment_histories` | `lazismu_assessment_revised.sql` | DDL tabel, key, FK, dan timestamp tersedia | PASS |
| `audit_logs` | `lazismu_assessment_revised.sql` | DDL tabel, key, FK, dan kolom JSON tersedia | PASS |
| `notifications` | `lazismu_assessment_revised.sql` | DDL tabel, key, FK, dan CHECK status baca tersedia | PASS |

## Rekonsiliasi dengan aplikasi

- Terdapat model Eloquent untuk seluruh 19 tabel inti. Relasi FK utama pada
  model sesuai nama kolom dan tabel referensi dalam kandidat.
- `assessments.assessment_period_id` didefinisikan nullable sebagai
  `BIGINT UNSIGNED`, memiliki FK ke `assessment_periods.id` dengan
  `ON DELETE SET NULL`, dan diwakili relasi `Assessment::period()` serta
  `AssessmentPeriod::assessments()`.
- Relasi `hasOne` untuk attendance, interview, test, dan promotion didukung
  unique key pada `assessment_id`.
- Kolom waktu khusus di kandidat selaras dengan konfigurasi model yang
  diperiksa: `scored_at`, `uploaded_at`, `reviewed_at`, dan `changed_at`;
  beberapa model juga menonaktifkan `updated_at` sebagaimana kolom tabelnya.
- `business_trip_days` digunakan oleh model, request/service, resource, dan
  test; definisi finalnya datang dari migration, bukan `CREATE TABLE` awal.
- Nilai status/action yang diperiksa pada validasi request dan workflow
  tercakup oleh enum pada DDL.
- Fixture SQLite `tests/Support/CreatesAssessmentSchema.php` tetap hanya
  fixture: ia tidak menetapkan definisi MySQL, tidak mencakup
  `assessment_files` dan `promotion_details`, dan tidak menggantikan FK,
  engine, charset, atau collation dari sumber DDL.

Pemeriksaan aplikasi ini adalah rekonsiliasi terarah atas model, relasi,
field khusus, workflow, request, resource, dan test yang menyentuh area
tersebut; bukan audit penuh setiap operasi tulis aplikasi.

## Hasil pemeriksaan kandidat

Pemeriksaan statis atas file kandidat menemukan:

- 19 tabel dan 19 primary key.
- 31 foreign key.
- 13 unique key dan 26 index non-unique.
- 9 CHECK; 0 generated column.
- Semua tabel ditempatkan sebelum tabel child yang mereferensikannya.
- Tidak ada pernyataan DML, `CREATE DATABASE`, `USE`, atau penghitung
  `AUTO_INCREMENT` tingkat tabel di kandidat.

Angka 31 memenuhi jumlah yang disebut baseline migration, tetapi baseline
hanya menghitung FK di seluruh schema. Ia tidak memeriksa identitas FK,
urutan kolom komposit, atau aksi referensial. Karena itu jumlah yang sama
bukan bukti bahwa schema aktual identik.

## Keputusan dan kekurangan yang tersisa

- Migration baseline **tidak cukup** menjadi sumber definisi 19 tabel:
  migration itu hanya memeriksa keberadaan tabel dan jumlah FK.
- File SQL bertag adalah sumber dokumentasi terbaik yang tersedia; simpan
  provenance, revisi, dan pemiliknya di repository/project record sebelum
  memperlakukannya sebagai definisi kanonis jangka panjang.
- Kandidat ini hanya schema core. Kandidat support Laravel dan Question Bank
  tetap terpisah di `DAY3_DDL_CANDIDATE_MYSQL84.sql`; rekonsiliasi gabungan
  seluruh 32 tabel belum dilakukan.
- Belum ada pemeriksaan terhadap database aktual. Identitas seluruh FK,
  definisi kolom, SQL mode, enforcement CHECK, dan metadata server aktual
  tetap **NOT VERIFIED**.
- Tidak ada SQL, migration, seeder, atau test suite yang dijalankan dan tidak
  ada database yang diakses atau diubah.

## Langkah berikutnya

1. Konfirmasi pemilik, revisi, dan provenance file SQL; pertahankan schema-only
   sebagai artefak proyek yang dapat dilacak tanpa membawa data contoh.
2. Rekonsiliasi kandidat core ini dengan kandidat support/Question Bank,
   khususnya parent key dan seluruh FK, sebelum menggabungkan artefak.
3. Siapkan target MySQL 8.4 disposable yang terisolasi, dengan izin eksplisit
   dan rencana pemulihan; jangan mengasumsikan database testing yang ada aman.
4. Setelah izin diberikan, validasi DDL dan metadata pada target tersebut,
   lalu bandingkan semua kolom, key, FK, CHECK, engine, charset/collation,
   timestamp precision, SQL mode, serta enforcement CHECK dengan sumber yang
   disetujui.

**Status Day 3 DDL: parsial.** Sumber dan kandidat core tersedia, tetapi
validasi MySQL 8.4 aktual dan rekonsiliasi gabungan belum dilakukan.
