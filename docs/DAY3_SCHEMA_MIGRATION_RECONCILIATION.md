# Day 3 — Rekonsiliasi Schema MySQL dengan Migration dan Model

> **Update 2026-12-06:** the selected full-schema reference is
> `docs/DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql` (32 tables: 19 Core,
> 7 Laravel Support, 6 Question Bank), SHA256
> `E9BD9ADCEDC8DB718BA5ADF8AB6D942F84436B044B4B3B41D7DBE3E3E0000C7D`.
> This prior report's validation-database observations remain historical
> evidence only. No database was accessed or rechecked for this update.
> Environment migration history remains **NOT VERIFIED**; this decision does
> not authorize migration execution.

## Ringkasan

Pemeriksaan dilakukan read-only pada `lazismu_day3_validation_20261205`
melalui `127.0.0.1:3306`, MySQL `8.4.3`. Tidak ada `.env` atau kredensial
yang dibaca; tidak ada migration, seeder, test, atau perintah pengubah
database yang dijalankan.

| Area | Hasil |
|---|---|
| Tabel dalam database validasi | **PASS** — 32 tabel, seluruh nama sesuai gabungan kandidat |
| Tabel yang dibuat migration Laravel | **PASS** — 13 dari 13 tabel ditemukan |
| Tabel core | **WARNING** — 19 tabel berasal dari DDL eksternal; migration baseline hanya memeriksa keberadaan dan jumlah FK |
| Metadata kolom | **PASS terhadap DDL yang diimpor** — tipe, unsigned, precision, nullability, dan default konsisten; catatan default implisit di bawah |
| PK, unique, index, FK | **PASS terhadap DDL yang diimpor** — jumlah dan definisi terinventaris sesuai kandidat |
| CHECK dan generated column | **PASS** — 18 CHECK enforced dan 1 generated column |
| Status migration Laravel | **WARNING** — tabel `migrations` belum ada; database ini dibuat dengan impor DDL, bukan dicatat melalui Laravel |
| Kompatibilitas lintas konfigurasi | **NOT VERIFIED** — charset/collation default tabel tertentu diwarisi dari server |

Database tidak sedang berubah. Pemeriksaan query hanya membaca
`information_schema` dan definisi tabel.

## Tabel dan kolom

Jumlah kolom di bawah berasal dari `information_schema.columns`. Untuk tabel
yang dibuat migration, metadata MySQL cocok secara struktural dengan DDL
kandidat yang bersumber dari migration. Untuk 19 tabel core, hasil cocok
dengan kandidat core yang diimpor, tetapi migration Laravel tidak menyediakan
definisi pembentuk tabel tersebut.

| Tabel | Kolom aktual | Sumber definisi | Hasil |
|---|---:|---|---|
| `assessment_answers` | 7 | Migration Question Bank | PASS |
| `assessment_attendance` | 15 | DDL core + migration `business_trip_days` | PASS |
| `assessment_files` | 9 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `assessment_histories` | 8 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `assessment_interviews` | 17 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `assessment_periods` | 7 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `assessment_question_snapshots` | 18 | Migration Question Bank | PASS |
| `assessment_reviews` | 8 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `assessment_scores` | 11 | DDL core, termasuk `ALTER` akhir sumber | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `assessment_tests` | 8 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `assessment_types` | 6 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `assessments` | 15 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `audit_logs` | 10 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `cache` | 3 | Migration Laravel support | PASS |
| `cache_locks` | 3 | Migration Laravel support | PASS |
| `divisions` | 7 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `employee_status_histories` | 8 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `employees` | 15 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `failed_jobs` | 7 | Migration Laravel support | PASS |
| `indicators` | 13 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `job_batches` | 10 | Migration Laravel support | PASS |
| `jobs` | 7 | Migration Laravel support | PASS |
| `notifications` | 9 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `password_reset_tokens` | 3 | Migration Laravel support | PASS |
| `personal_access_tokens` | 10 | Migration Laravel support | PASS |
| `promotion_details` | 13 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `question_bank_configuration_items` | 9 | Migration Question Bank | PASS |
| `question_bank_configurations` | 9 | Migration Question Bank | PASS |
| `question_versions` | 9 | Migration Question Bank | PASS |
| `questions` | 5 | Migration Question Bank | PASS |
| `roles` | 6 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |
| `users` | 12 | DDL core | PASS terhadap kandidat; NOT VERIFIED terhadap migration pembentuk |

`PASS terhadap kandidat` tidak membuktikan bahwa DDL core merupakan definisi
resmi database aktual di luar target disposable ini. Migration baseline core
tidak mendefinisikan kolom tabel tersebut.

### Perbedaan tampilan metadata yang bukan perbedaan struktur

- Untuk kolom nullable, `SHOW CREATE TABLE` dapat menampilkan `DEFAULT NULL`
  meskipun migration hanya menyatakan `nullable()`. Nilai default null
  implisit dan eksplisit memiliki hasil nullable yang sama.
- MySQL menampilkan ekspresi CHECK dengan kapitalisasi, tanda kurung, dan
  character-set introducer yang dapat berbeda dari teks migration. Sembilan
  nama CHECK Question Bank ditemukan dan seluruhnya enforced.
- Kolom Question Bank dengan collation eksplisit `utf8mb4_bin` memiliki
  charset efektif `utf8mb4`; parser file-only tidak selalu menyimpulkan
  charset tersebut dari klausa COLLATE.
- Migration support dan Question Bank tidak mematok table charset/collation.
  Tabel-tabel itu aktualnya memakai `utf8mb4_0900_ai_ci` pada target ini.
  Tabel core memakai `utf8mb4_unicode_ci`. Engine aktual seluruh 32 tabel
  adalah InnoDB; migration support tidak secara eksplisit menentukan engine.
  Nilai yang tidak dipatok migration dapat bergantung pada default server.
- Perbandingan teks mentah parser untuk enam tabel Question Bank menghasilkan
  98 tanda `FAIL` yang merupakan perbedaan serialisasi: 57 definisi kolom ditulis ulang oleh
  MySQL, 14 nilai default null, 4 charset hasil inferensi, 1 nullability
  implisit, 1 ekspresi generated column yang dinormalisasi, 9 ekspresi CHECK,
  serta 12 opsi table charset/collation yang memang tidak dideklarasikan
  migration. Pemeriksaan parser yang sama menemukan **nol** perbedaan pada
  tipe, unsigned, auto-increment, ON UPDATE, key/index, atau foreign-key
  signature Question Bank. Karena itu angka 98 tersebut bukan 98 perbedaan
  schema yang harus diperbaiki.

## Foreign key dan aturan aksi

Database memiliki 44 FK: 31 pada core dan 13 pada Question Bank. Tidak
ditemukan FK yang hilang atau berbeda dibanding kandidat yang diimpor.
Parser perbandingan Question Bank juga tidak menemukan perbedaan signature
FK. Migration Question Bank mendefinisikan 13 FK dengan kolom komposit dan
`ON DELETE RESTRICT`; definisi tersebut ditemukan pada schema aktual.

Ringkasan aksi yang dikembalikan MySQL:

| ON DELETE | ON UPDATE | Jumlah FK |
|---|---|---:|
| RESTRICT | NO ACTION | 25 |
| RESTRICT | CASCADE | 2 |
| CASCADE | NO ACTION | 7 |
| SET NULL | NO ACTION | 8 |
| SET NULL | CASCADE | 2 |

`NO ACTION` adalah metadata untuk FK yang tidak menyatakan `ON UPDATE`;
untuk InnoDB perilakunya setara dengan pembatasan RESTRICT. Empat aturan
`ON UPDATE CASCADE` aktual cocok dengan definisi core kandidat. Tidak ada
perbedaan action FK yang ditemukan.

**Batas pembuktian:** baseline migration hanya mengecek jumlah FK 31, bukan
identitas nama, kolom berurutan pada FK komposit, atau aksi referensial.
Karena itu baseline tidak dapat membuktikan semua rincian FK core terhadap
sumber SQL.

## Index, CHECK, dan generated column

| Objek | Target | Aktual | Status |
|---|---:|---:|---|
| Primary key | 32 | 32 | PASS |
| Unique index (di luar PK) | 26 | 26 | PASS |
| Non-unique index | 46 | 46 | PASS |
| Foreign key | 44 | 44 | PASS |
| CHECK | 18 | 18, semuanya `ENFORCED=YES` | PASS |
| Generated column | 1 | 1 | PASS |

Generated column aktual adalah
`question_bank_configurations.published_for_type_id`, `VIRTUAL GENERATED`,
sesuai migration. Tiga CHECK yang ditargetkan migration koreksi tersedia
dalam definisi target: `ck_qv_response_scale`,
`ck_aqs_snapshot_shape`, dan `ck_aa_shape`. Enam CHECK Question Bank lain
serta sembilan CHECK core melengkapi jumlah 18.

Tidak ditemukan perbedaan nama/kumpulan key dan index Question Bank melalui
parser. Indeks dengan nama sama pada tabel berbeda dihitung per pasangan
tabel/index, bukan hanya nama index.

## Migration dan baseline

Migration pembentuk yang ada membuat 13 tabel: tujuh tabel support Laravel
dan enam tabel Question Bank. Semua ditemukan di database validasi. Migration
`business_trip_days` juga terwakili sebagai
`assessment_attendance.business_trip_days INT UNSIGNED NOT NULL DEFAULT 0`.

19 tabel core tidak dibuat oleh migration yang diperiksa. Migration baseline
`2026_10_05_000000_baseline_lazismu_schema.php`:

1. Memastikan 19 nama tabel core ada menggunakan `Schema::hasTable()`.
2. Menghitung seluruh FK di `information_schema.key_column_usage` untuk
   schema aktif dan membandingkan jumlahnya dengan 31.
3. **Tidak** memeriksa kolom, tipe, nullability, default, PK, unique/index,
   identitas FK, aksi FK, CHECK, generated column, engine, atau collation.

Pada target lengkap ini jumlah FK adalah 44 karena 13 FK Question Bank
ditambahkan. Menjalankan baseline pada schema lengkap ini akan gagal pada
pemeriksaan jumlah 31. Migration tidak dijalankan.

Tabel Laravel `migrations` belum ada. DDL import tidak mencatat riwayat
migration; menjalankan `php artisan migrate` pada database ini berisiko
mencoba membuat ulang tabel yang sudah ada, dan baseline akan gagal sebelum
riwayatnya tercatat.

## Relasi Eloquent

Tidak ditemukan mismatch kolom relasi utama dengan schema aktual:

| Kelompok model | Relasi yang dicocokkan | Hasil |
|---|---|---|
| `Role`, `User`, `Division` | `users.role_id`, `users.division_id`; user/division ke employee dan promotion | PASS |
| `Employee`, `EmployeeStatusHistory` | division, creator, assessments, employee/status history, assessment, changed-by | PASS |
| `Assessment`, `AssessmentPeriod`, `AssessmentType` | employee, type, period nullable, creator, score, attendance, interview, test, files, promotion, review, history, notification | PASS |
| `AssessmentScore`, `AssessmentFile`, `AssessmentReview`, `AssessmentHistory`, `AuditLog`, `Notification` | assessment dan user FK dengan kolom `scored_by`, `uploaded_by`, `reviewer_id`, `performed_by`, atau `user_id` | PASS |
| `Indicator`, `PromotionDetail` | assessment type, creator/scorer, current/proposed division | PASS |
| `Question`, `QuestionVersion`, `QuestionBankConfiguration` | creator, question/version, assessment type, dan configuration items | PASS |
| `QuestionBankConfigurationItem`, `AssessmentQuestionSnapshot`, `AssessmentAnswer` | configuration, item, version, indicator, assessment, snapshot/answer | PASS dengan catatan komposit |

**WARNING — relasi Question Bank komposit:** beberapa method Eloquent memakai
satu kolom FK untuk query relasi, sementara integritas database lebih kuat
dan menggunakan FK komposit. Contohnya item ke question version memakai
`(question_version_id, question_id)`, dan snapshot ke item/version/indicator
memakai pasangan atau triplet kolom. Relasi scalar Eloquent tetap dapat
mencari record melalui primary key, sedangkan constraint komposit menjaga
kecocokan identitas di database; method Eloquent tidak menggambarkan seluruh
batasan komposit.

Timestamp khusus model cocok dengan kolom aktual, termasuk `scored_at`,
`uploaded_at`, `reviewed_at`, dan `changed_at`. Relasi `hasOne` untuk
attendance, interview, test, promotion, dan answer didukung unique index
pada FK terkait.

## Masalah dan pekerjaan yang tersisa

1. **Jangan jalankan `php artisan migrate` pada database validasi saat ini.**
   Tabel migration ledger belum ada, tabel migration-created sudah ada, dan
   baseline mengharapkan 31 FK sementara schema gabungan memiliki 44.
2. Tentukan strategi resmi untuk mengadopsi schema impor ke riwayat migration
   Laravel—termasuk baseline/ledger yang aman—tanpa menjalankan migration
   terhadap database utama atau testing.
3. Tetapkan charset/collation/engine untuk tabel yang migration biarkan pada
   default, jika hasil schema perlu konsisten lintas server.
4. Pertahankan DDL core eksternal beserta provenance sebagai sumber terpisah
   sampai tim menetapkan definisi core yang kanonis; jangan menganggap baseline
   sebagai migration pembentuk.
5. Setelah keputusan ledger dibuat, uji strategi migration dan model pada
   target disposable baru yang diotorisasi. Verifikasi lagi metadata dan
   constraint sebelum memakai database validasi ini untuk pekerjaan lanjutan.

## File dan batas pemeriksaan

Laporan ini tidak mengubah schema, data, migration, kode, konfigurasi, atau
DDL. Tidak ada test atau migration Laravel yang dijalankan. Pemeriksaan
terbatas pada metadata database validasi, migration yang relevan, kandidat
DDL, parser offline, dan deklarasi relasi model.
