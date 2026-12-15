# Implementation Progress Report — Lazismu Assessment

Rekonsiliasi dokumentasi: 1 Desember 2026  
Workspace: `D:\lazismu-assessment`

## 1. Kondisi awal dan batas keamanan

- Backend terpasang dan berjalan pada PHP CLI 8.3.26, Laravel Framework 13.34.0; manifest meminta PHP `^8.3`, Laravel `^13.17`, Sanctum `^4.3`.
- Frontend menggunakan React 19 dan Vite 8.
- `phpunit.xml` secara eksplisit memaksa `DB_CONNECTION=sqlite`, `DB_DATABASE=:memory:`, `DB_URL` kosong, dan mengecualikan dua suite MySQL.
- Dalam rekonsiliasi dokumentasi ini, tidak ada database yang diakses dan tidak ada migration/seeder yang dijalankan. Isi `.env` aktif tidak dibaca.
- Log perubahan sesi mencatat `composer.json`, `phpunit.xml`, `vite.config.js`, `.env.example`, dan migration queue pernah tersentuh pada tahapan implementasi sebelumnya. Karena workspace bukan Git repository terverifikasi, delta semantik setiap patch tidak dapat direkonstruksi. Jangan menyimpulkan bahwa konfigurasi, manifest, dan migration tidak berubah.
- Riwayat sesi sebelumnya melaporkan pengujian MySQL Question Bank terbatas pada database testing `lazismu_question_bank_testing`; itu bukti historis untuk cakupan tersebut saja, bukan verifikasi MySQL menyeluruh atau keadaan database saat ini.
- Rekonsiliasi dokumentasi ini tidak mengakses database. Dokumen historis [`DATABASE_MIGRATION_REVIEW.md`](../../lazismu-backend/DATABASE_MIGRATION_REVIEW.md) melaporkan pemeriksaan metadata read-only pada `lazismu_assessment`; hasil lama tidak diverifikasi ulang dan tidak membuktikan state database saat ini. Tidak ada operasi tulis database yang dilakukan dalam rekonsiliasi ini.
- Workspace bukan Git repository terverifikasi; tidak ada klaim tentang commit atau Git diff.

## 2. Temuan dan implementasi

| ID | Prioritas | Status | Ringkasan |
|---|---|---|---|
| GAP-01 | P1 | VERIFIED | SQL final saja belum mencakup enam tabel Question Bank dan kolom attendance `business_trip_days` yang digunakan source. Migration terkait tersedia; database aktif tidak diperiksa. |
| GAP-02 | P1 | PARTIALLY VERIFIED / NOT VERIFIED | Sesi terdahulu melaporkan 5 tes MySQL Question Bank / 111 assertions lulus dan siklus koreksi constraint pada `lazismu_question_bank_testing`. Kompatibilitas MySQL menyeluruh, migration queue, serta konkurensi create/retry tetap belum diverifikasi pada cakupan terkini. |
| GAP-03 | P2 | BLOCKED — Menunggu Persetujuan Kebijakan Penyimpanan | Lampiran/catatan tetap draft lokal. Tidak ada fitur upload aktif. Tabel `assessment_files` dan model `AssessmentFile` adalah struktur legacy; retensi/storage belum disetujui. |
| GAP-04 | P2 | BLOCKED / NOT VERIFIED | Build Vite dengan URL sementara `http://127.0.0.1:8000` tercatat pada laporan historis; build deployment dengan URL API resmi dan API/browser E2E belum diverifikasi. |
| GAP-05 | P3 | FIXED | Setelah pengguna menetapkan batas divisi, daftar divisi Kadiv dibatasi ke divisinya sendiri; akun Kadiv tanpa divisi ditolak. |
| GAP-06 | P3 | FIXED | Menghapus helper frontend `assessmentService.update()` dan `reportService.get()` yang menunjuk route tidak terdaftar dan tidak memiliki caller internal. |
| GAP-07 | P2 | FIXED — harness diverifikasi via SQLite; suite MySQL NOT VERIFIED | Suite MySQL memakai bootstrap terisolasi; worker menggunakannya juga. Regression test membuktikan cache path unik dan cleanup file. Test menolak tabel fixture yang hilang alih-alih membuat schema. |
| GAP-08 | P1 | BLOCKED | Tidak tersedia database kosong/disposable untuk migrasi penuh; dua database testing yang diperiksa sudah memiliki tabel/data dan hak akses terbatas. |
| GAP-09 | P1 | BLOCKED | Output pencarian pada preflight terdahulu menampilkan nilai rahasia test dari `.env.testing`; kredensial testing dan APP_KEY perlu dirotasi manual sebelum digunakan kembali. |

Audit source tidak mengonfirmasi bypass role/divisi atau kebocoran field Manager pada jalur yang diperiksa. Detail bukti, cara verifikasi, dampak, solusi, risiko, dan test yang diperlukan ada di [NEXT_IMPLEMENTATION_GAP_ANALYSIS.md](./NEXT_IMPLEMENTATION_GAP_ANALYSIS.md).

## 3. Inventaris perubahan dari log sesi

Bagian ini adalah inventaris **file yang tercatat tersentuh**, bukan pernyataan bahwa setiap file dibuat baru. Log mencatat operasi `apply_patch`, tetapi tidak membedakan file baru dari file yang diperbarui dan tidak menyediakan baseline diff. Daftar berikut mencakup tahapan integrasi dan perbaikan yang tercatat pada sesi 30 November–1 Desember 2026; regression test divisi juga tercatat disentuh pada 22 November. Tidak ada penghapusan yang tercatat, tetapi daftar penghapusan tidak dapat dipastikan tanpa riwayat Git.

### Implementasi keamanan dan perbaikan backend

- Guard AUD-01, scope employee/assessment, dan workflow: [`Controller.php`](../../lazismu-backend/app/Http/Controllers/Controller.php), [`AssessmentAttendanceController.php`](../../lazismu-backend/app/Http/Controllers/Api/AssessmentAttendanceController.php), [`AssessmentController.php`](../../lazismu-backend/app/Http/Controllers/Api/AssessmentController.php), [`AssessmentInterviewController.php`](../../lazismu-backend/app/Http/Controllers/Api/AssessmentInterviewController.php), [`AssessmentScoreController.php`](../../lazismu-backend/app/Http/Controllers/Api/AssessmentScoreController.php), [`AssessmentTestController.php`](../../lazismu-backend/app/Http/Controllers/Api/AssessmentTestController.php), dan [`ReportController.php`](../../lazismu-backend/app/Http/Controllers/Api/ReportController.php). Laporan BPAR/AUD-01 menjadi bukti tujuan; perubahan tiap file tidak dapat dibandingkan tanpa diff.
- Privasi timestamp employee dan field interview: [`EmployeeResource.php`](../../lazismu-backend/app/Http/Resources/Api/EmployeeResource.php), [`EmployeeOptionResource.php`](../../lazismu-backend/app/Http/Resources/Api/EmployeeOptionResource.php), [`DivisionReportResource.php`](../../lazismu-backend/app/Http/Resources/Api/DivisionReportResource.php), dan [`AssessmentInterviewResource.php`](../../lazismu-backend/app/Http/Resources/Api/AssessmentInterviewResource.php). Perilaku source saat ini sesuai kebijakan role yang dicatat; hasil test terdahulu dicantumkan pada §4.
- Scope direktori divisi Kadiv: [`DivisionController.php`](../../lazismu-backend/app/Http/Controllers/Api/DivisionController.php). Perbaikan dan regression test-nya tercatat pada GAP-05.
- Endpoint employee, assessment type, notifikasi, dan filter request: [`EmployeeController.php`](../../lazismu-backend/app/Http/Controllers/Api/EmployeeController.php), [`AssessmentTypeController.php`](../../lazismu-backend/app/Http/Controllers/Api/AssessmentTypeController.php), [`NotificationController.php`](../../lazismu-backend/app/Http/Controllers/Api/NotificationController.php), dan [`IndexAssessmentRequest.php`](../../lazismu-backend/app/Http/Requests/Api/IndexAssessmentRequest.php). Tujuan integrasi tersedia dalam riwayat roadmap; verifikasi individual tiap perubahan tidak dapat dipastikan dari log patch saja.

### Perbaikan frontend

- Question Bank, preview, dan formulir/kuesioner: [`assessmentContract.js`](../../lazizmu-frontend/src/services/assessmentContract.js), [`AssessmentQuestionnairePanel.jsx`](../../lazizmu-frontend/src/components/AssessmentQuestionnairePanel.jsx), [`questionnaire.css`](../../lazizmu-frontend/src/styles/questionnaire.css), [`QuestionBankManagement.jsx`](../../lazizmu-frontend/src/pages/sda/QuestionBankManagement.jsx), [`question-bank.css`](../../lazizmu-frontend/src/styles/question-bank.css), [`App.jsx`](../../lazizmu-frontend/src/App.jsx), [`SidebarDinamis.jsx`](../../lazizmu-frontend/src/layouts/SidebarDinamis.jsx), [`PublishedQuestionBankPreview.jsx`](../../lazizmu-frontend/src/components/PublishedQuestionBankPreview.jsx), [`usePublishedQuestionBank.js`](../../lazizmu-frontend/src/hooks/usePublishedQuestionBank.js), [`FormulirAsesmen.jsx`](../../lazizmu-frontend/src/pages/sda/FormulirAsesmen.jsx), [`FormPenilaian.jsx`](../../lazizmu-frontend/src/pages/sda/FormPenilaian.jsx), dan [`DetailAsesmen.jsx`](../../lazizmu-frontend/src/pages/sda/DetailAsesmen.jsx). Berkas ini tercatat pada fase integrasi Question Bank dan asesmen; browser E2E tidak dijalankan.
- Pagination dan ekspor laporan: [`ReportPagination.jsx`](../lazizmu-frontend/src/components/ReportPagination.jsx), [`reportExport.js`](../../lazizmu-frontend/src/services/reportExport.js), [`useApiList.js`](../../lazizmu-frontend/src/services/useApiList.js), [`LaporanAsesmen.jsx`](../../lazizmu-frontend/src/pages/sda/LaporanAsesmen.jsx), [`LaporanDivisi.jsx`](../../lazizmu-frontend/src/pages/kadiv/LaporanDivisi.jsx), dan [`LaporanEksekutifManager.jsx`](../../lazizmu-frontend/src/pages/manager/LaporanEksekutifManager.jsx). Riwayat fase sebelumnya menyebut pagination server-side dan ekspor; API/browser runtime tidak diverifikasi.
- Dashboard, review, promosi, rekrutmen, akun, dan halaman utama: [`PersetujuanAsesmen.jsx`](../../lazizmu-frontend/src/pages/manager/PersetujuanAsesmen.jsx), [`PenilaianRekrutmen.jsx`](../../lazizmu-frontend/src/pages/sda/PenilaianRekrutmen.jsx), [`PesertaRekrutmen.jsx`](../../lazizmu-frontend/src/pages/sda/PesertaRekrutmen.jsx), [`KelolaAkun.jsx`](../../lazizmu-frontend/src/pages/sda/KelolaAkun.jsx), [`DataKaryawan.jsx`](../../lazizmu-frontend/src/pages/sda/DataKaryawan.jsx), [`Dashboard.jsx`](../../lazizmu-frontend/src/pages/sda/Dashboard.jsx), [`DashboardKadiv.jsx`](../../lazizmu-frontend/src/pages/kadiv/DashboardKadiv.jsx), [`DashboardManager.jsx`](../../lazizmu-frontend/src/pages/manager/DashboardManager.jsx), [`ReviewApprovalManager.jsx`](../../lazizmu-frontend/src/pages/manager/ReviewApprovalManager.jsx), [`RiwayatReview.jsx`](../../lazizmu-frontend/src/pages/kadiv/RiwayatReview.jsx), [`RiwayatArsipManager.jsx`](../../lazizmu-frontend/src/pages/manager/RiwayatArsipManager.jsx), [`RiwayatPenilaian.jsx`](../../lazizmu-frontend/src/pages/sda/RiwayatPenilaian.jsx), [`PromosiKadiv.jsx`](../../lazizmu-frontend/src/pages/kadiv/PromosiKadiv.jsx), [`PengajuanPromosiManager.jsx`](../../lazizmu-frontend/src/pages/manager/PengajuanPromosiManager.jsx), [`KaryawanKontrak.jsx`](../../lazizmu-frontend/src/pages/sda/KaryawanKontrak.jsx), dan [`Home.jsx`](../../lazizmu-frontend/src/pages/Home.jsx). Perubahannya berada dalam roadmap integrasi/workflow; tidak semua perubahan dapat dipetakan ke alasan per file tanpa diff.
- API service: [`api.js`](../../lazizmu-frontend/src/services/api.js) berisi helper API aktif dan penghapusan `assessmentService.update()` serta `reportService.get()` yang tidak memiliki route/caller internal. File ini juga disentuh pada fase integrasi lain; penghapusan helper bukan satu-satunya perubahan pada file tersebut.

### Test, konfigurasi, dan migration

- Test tercatat: [`AssessmentInterviewApiTest.php`](../../lazismu-backend/tests/Feature/Api/AssessmentInterviewApiTest.php), [`AssessmentTestApiTest.php`](../../lazismu-backend/tests/Feature/Api/AssessmentTestApiTest.php), [`AssessmentTypeApiTest.php`](../../lazismu-backend/tests/Feature/Api/AssessmentTypeApiTest.php), [`EmployeeApiTest.php`](../../lazismu-backend/tests/Feature/Api/EmployeeApiTest.php), [`NotificationApiTest.php`](../../lazismu-backend/tests/Feature/Api/NotificationApiTest.php), [`ApiAuthenticationTest.php`](../../lazismu-backend/tests/Feature/ApiAuthenticationTest.php), [`InfrastructureMigrationsTest.php`](../../lazismu-backend/tests/Feature/InfrastructureMigrationsTest.php), dan [`MySqlPasswordResetConcurrencyTest.php`](../../lazismu-backend/tests/Feature/MySqlPasswordResetConcurrencyTest.php); test harness [`MySqlTestHarnessIsolationTest.php`](../../lazismu-backend/tests/Unit/MySqlTestHarnessIsolationTest.php) serta infrastructure [`bootstrap.php`](../../lazismu-backend/tests/bootstrap.php). Test divisi [`DivisionsReportsDashboardApiTest.php`](../../lazismu-backend/tests/Feature/Api/DivisionsReportsDashboardApiTest.php) tercatat disentuh pada tahap sebelumnya. Test MySQL dikecualikan dari suite default.
- Konfigurasi yang tercatat tersentuh: [`composer.json`](../../lazismu-backend/composer.json), [`phpunit.xml`](../../lazismu-backend/phpunit.xml), [`vite.config.js`](../../lazizmu-frontend/vite.config.js), dan [`.env.example`](../../lazizmu-frontend/.env.example). `phpunit.xml` saat ini memaksa SQLite in-memory; isi `.env` aktif tidak diperiksa. Alasan dan delta manifest `composer.json` tidak dapat dipastikan tanpa baseline.
- Migration yang tercatat tersentuh: [`0001_01_01_000002_create_jobs_table.php`](../../lazismu-backend/database/migrations/0001_01_01_000002_create_jobs_table.php). `down()` menolak menjatuhkan tabel queue bila masih ada data. Jika worker masih aktif, pemeriksaan lalu drop dapat berlomba dengan insert baru; hentikan worker/dispatch dan periksa tabel sebelum rollback. Tidak ada migration dijalankan dalam rekonsiliasi ini.

### Dokumentasi yang tercatat tersentuh

[`API_CONTRACT_FASE_2_4.md` backend](../api/API_CONTRACT_FASE_2_4.md), [README backend](../../lazismu-backend/README.md), [`DATABASE_MIGRATION_REVIEW.md`](../../lazismu-backend/DATABASE_MIGRATION_REVIEW.md), [`API_CONTRACT_FASE_2_4.md` frontend](../../lazizmu-frontend/docs/API_CONTRACT_FASE_2_4.md), [README frontend](../../lazizmu-frontend/README.md), [`PROJECT_AUDIT_AND_IMPLEMENTATION_REPORT.md`](./PROJECT_AUDIT_AND_IMPLEMENTATION_REPORT.md), [`EMPLOYEE_DATA_PRIVACY_AND_ROLE_AUTHORIZATION_AUDIT.md`](../security/EMPLOYEE_DATA_PRIVACY_AND_ROLE_AUTHORIZATION_AUDIT.md), [`POST_IMPLEMENTATION_VERIFICATION.md`](./POST_IMPLEMENTATION_VERIFICATION.md), [`BACKEND_PRIVACY_AUTHORIZATION_TEST_REPORT.md`](../security/BACKEND_PRIVACY_AUTHORIZATION_TEST_REPORT.md), [`POST_IMPLEMENTATION_SECURITY_REGRESSION_AUDIT.md`](../security/POST_IMPLEMENTATION_SECURITY_REGRESSION_AUDIT.md), [`NEXT_IMPLEMENTATION_GAP_ANALYSIS.md`](./NEXT_IMPLEMENTATION_GAP_ANALYSIS.md), file laporan ini, dan [`SECURITY-REVIEW.md`](../security/SECURITY-REVIEW.md). Log menunjukkan file-file tersebut tersentuh; tidak semua tujuan edit dan perubahan isinya dapat dipastikan dari log saja.

Laporan verifikasi historis juga mencatat 53 file output `dist` dari Vite dengan URL `http://127.0.0.1:8000`. Daftar dan catatan URL lokal dipertahankan pada [`POST_IMPLEMENTATION_VERIFICATION.md`](./POST_IMPLEMENTATION_VERIFICATION.md); output tersebut bukan bukti build deployment yang memakai URL resmi dan tidak diperiksa ulang dalam rekonsiliasi ini.

## 4. Pengujian dan hasil terdahulu

Angka di tabel berikut adalah hasil run yang tercatat dari tahapan sebelumnya, bukan tes yang dijalankan saat rekonsiliasi dokumentasi. Rekonsiliasi ini tidak menjalankan tes atau build.

| Pemeriksaan | Hasil | Exit code / bukti |
|---|---|---|
| PHPUnit suite default, konfigurasi eksplisit `phpunit.xml` | **PASS — 330 tests, 2.141 assertions** | 0 |
| PHP syntax pada `app`, `bootstrap`, `config`, `database`, `routes`, `tests` | **PASS — 164/164 file** | 0 |
| Laravel Pint `--test app bootstrap config database routes tests` | **FAIL — beberapa ketidaksesuaian format yang sudah ada; tidak ada formatting otomatis** | 1 |
| ESLint frontend (`npm run lint`) setelah perubahan API service | **PASS** | 0 |
| Pint `--test` pada `DivisionController.php` dan `DivisionsReportsDashboardApiTest.php` | **PASS** | 0 |
| Tes terarah `DivisionsReportsDashboardApiTest.php` | **PASS — 10 tests, 74 assertions** | 0 |
| Build Vite dengan URL sementara | **TERCATAT, bukan build deployment tervalidasi** | `POST_IMPLEMENTATION_VERIFICATION.md` mencatat build dengan `http://127.0.0.1:8000`; URL API resmi belum tersedia. |
| Build deployment dengan URL API resmi | **NOT VERIFIED** | Jangan gunakan bundle yang memakai URL lokal untuk deployment. |
| MySQL Question Bank/check-constraint | **PASS menurut laporan sesi terdahulu, cakupan terbatas** | Tercatat 5 tests / 111 assertions dan siklus koreksi constraint pada `lazismu_question_bank_testing`; tidak dijalankan ulang pada rekonsiliasi ini. |
| MySQL migration menyeluruh, queue migration, dan concurrency terkini | **NOT VERIFIED** | Hasil MySQL terdahulu tidak membuktikan seluruh migration atau skenario concurrency terkini. |
| API live dan browser/E2E | **NOT VERIFIED / tidak dijalankan** | Backend test/live target aman belum disiapkan. |

Pint hanya dijalankan dalam mode `--test`; temuan formatter tidak mengubah file. Suite PHPUnit default menggunakan `phpunit.xml` dan mengecualikan dua tes MySQL. Test scope divisi tercatat gagal sebelum perbaikan, lalu tes terarah dan suite penuh tercatat lulus. Hasil MySQL khusus yang disebut di atas berasal dari tahapan lebih awal dan cakupannya terbatas. API live dan browser/E2E belum terverifikasi.

## 5. Status keamanan dan privasi

- `id` employee tetap tersedia bagi SDA, Kadiv, dan Manager; `created_at`/`updated_at` employee hanya bagi SDA.
- Manager tidak menerima `family_relations`, hasil tes, atau histories pada jalur yang diperiksa; skor, questionnaire, attendance, interview non-family, review, dan data promosi tetap tersedia sesuai keputusan.
- Guard fail-closed AUD-01 untuk Kadiv tanpa `division_id` dipertahankan.
- Route mutasi skor tetap SDA-only; workflow review/penolakan/penutupan tetap mengikuti role dan status yang disepakati.
- Hasil tersebut didukung source review dan feature suite SQLite; bukan sertifikasi keamanan MySQL/production.

## 6. Risiko, blocker, dan langkah berikutnya

1. Sediakan MySQL disposable terpisah, kosong, dan grants DDL yang diverifikasi. Uji baseline SQL diikuti migration yang memang pending; jangan jalankan migration di database utama.
2. Jalankan test MySQL untuk migration, CHECK/FK, dan concurrency create/retry. Pastikan tuple assessment yang sama tidak menghasilkan duplikasi.
3. Pertahankan lampiran/catatan dengan status **BLOCKED — Menunggu Persetujuan Kebijakan Penyimpanan** sebagai draft lokal. Jangan implementasikan upload/storage sampai kebijakan disetujui. `assessment_files` pada SQL final dan model `AssessmentFile` adalah struktur legacy; jangan menghapusnya atau menyimpulkan bahwa upload aktif.
4. Berikan URL API dan origin frontend production resmi sebelum build production dan API/browser integration.
5. Setelah prasyarat tersebut ada, jalankan browser workflow SDA → Kadiv → Manager, termasuk akses lintas divisi, request ulang, dan error path.

**Kesiapan:** regression test isolasi cache worker telah diverifikasi melalui SQLite sebagaimana dicatat pada §7. Hasil itu tidak memverifikasi integrasi MySQL. Proyek belum layak dinyatakan siap production; validasi MySQL, URL production, serta API/browser integration masih belum dilakukan.

## 7. Addendum post-MySQL preflight dan safe remediation — 1 Desember 2026

### Kondisi yang diverifikasi read-only

- Preflight sebelumnya mengidentifikasi MySQL 8.4.3 pada `127.0.0.1:3306` dan akun lokal `lazismu_test_user`. Koneksi hanya diarahkan ke dua database testing; database utama `lazismu_assessment` tidak dikueri.
- `lazismu_assessment_testing` memiliki 22 tabel; baris terdeteksi pada `divisions`, `employee_status_histories`, `employees`, `migrations`, `roles`, `sessions`, dan `users`. Akun memiliki `SELECT` dan `INSERT` pada schema ini, tetapi tidak memiliki `UPDATE`/`DELETE`; suite reset-password tidak siap dijalankan.
- `lazismu_question_bank_testing` memiliki 14 tabel; baris hanya terdeteksi pada `migrations`. Sembilan CHECK constraint yang diperiksa berstatus enforced. Akun memiliki `SELECT`, `INSERT`, dan `UPDATE`, serta hak `CREATE`/`ALTER` pada tiga tabel tertentu; hak DDL tersebut tidak diperlukan oleh suite constraint yang menggunakan insert/update dalam transaksi rollback.
- Kedua schema tersebut bukan database kosong untuk pengujian migration penuh. Tidak ada disposable migration database yang terverifikasi.
- `.env.testing` ada dan diabaikan oleh pola `.gitignore`; status tracking Git tidak dapat diverifikasi karena workspace bukan Git repository terverifikasi. Nilai rahasia tidak disalin ke laporan. Namun output tool pada preflight terdahulu menampilkan nilai kredensial test dan APP_KEY; perlakukan keduanya sebagai terekspos sampai dirotasi. Rotasi tidak dilakukan.

### Perbaikan kategori A

- [`phpunit.mysql.xml`](../../lazismu-backend/phpunit.mysql.xml) dan [`phpunit.question-bank.mysql.xml`](../../lazismu-backend/phpunit.question-bank.mysql.xml) kini memakai `tests/bootstrap.php`, yang mengisolasi cache konfigurasi PHPUnit ke path sementara.
- [`MySqlPasswordResetConcurrencyTest.php`](../../lazismu-backend/tests/Feature/MySqlPasswordResetConcurrencyTest.php) kini memeriksa bahwa tabel fixture `roles`, `users`, dan `password_reset_tokens` sudah tersedia. Test tidak lagi membuat tabel secara otomatis; schema yang belum diprovisikan akan ditolak sebelum fixture dibuat.
- Proses worker concurrency kini memuat [`tests/bootstrap.php`](../../lazismu-backend/tests/bootstrap.php) juga. Bootstrap memberi setiap proses path `APP_CONFIG_CACHE` unik dan menghapus hanya file cache biasa pada path tersebut saat shutdown; ia menolak menghapus symlink dan tidak membuat cache file sendiri.
- [`MySqlTestHarnessIsolationTest.php`](../../lazismu-backend/tests/Unit/MySqlTestHarnessIsolationTest.php) mengunci kontrak SQLite `:memory:`, pengecualian test MySQL dan target kedua suite. Tes subprocess menjalankan bootstrap dua kali dengan cache path awal yang berbeda, menulis file cache sementara, lalu membuktikan path unik dan file dibersihkan saat proses selesai.
- [`NEXT_IMPLEMENTATION_GAP_ANALYSIS.md`](./NEXT_IMPLEMENTATION_GAP_ANALYSIS.md) dan [`SECURITY-REVIEW.md`](../security/SECURITY-REVIEW.md) mendapat addendum temuan, status blocker, dan insiden output rahasia tanpa mengulang nilainya; laporan progres ini mencatat status terkini dan tindakan yang menunggu persetujuan.

### Verifikasi perubahan ini

- Hasil historis sebelum perbaikan bootstrap worker: PHPUnit isolasi + manual-account **17 tests, 208 assertions** lulus; bukan bukti untuk implementasi terbaru.
- **Verifikasi terbaru (1 Desember 2026):** PHP 8.3.26 executable yang ditentukan dan ekstensi `pdo_sqlite`, `pdo_mysql`, `dom`, `mbstring`, `openssl`, `tokenizer`, `ctype`, dan `json` tersedia. Syntax PHP **3/3 file PASS**; `MySqlTestHarnessIsolationTest.php` **3 tests / 92 assertions PASS**; `PrepareManualTestAccountsCommandTest.php` **15 tests / 128 assertions PASS**; Pint `--test` pada ketiga file **PASS**. Kedua PHPUnit command memakai `phpunit.xml`, yang memaksa SQLite `:memory:`.
- Sebelum perbaikan cleanup, regression subprocess gagal pada assertion file temporary masih tertinggal (1 test gagal, 4 assertions); setelah perbaikan, 3/3 regression tests lulus. Formatter awal menemukan masalah hanya di `tests/bootstrap.php`; Pint diterapkan hanya pada file itu lalu pemeriksaan akhir lulus.
- Suite MySQL, migration, seeder, dan SQL tulis **tidak dijalankan**. Hasil MySQL CHECK constraint terdahulu tetap hanya hasil historis, bukan run baru.

### Blocker dan urutan tindakan

1. **BLOCKED — rotasi rahasia:** pemilik proyek perlu mengganti kredensial akun MySQL testing dan APP_KEY testing secara manual; jangan mengubah APP_KEY produksi. Perubahan key dapat membuat payload atau data test terenkripsi lama tidak dapat dibaca.
2. **BLOCKED — provisioning:** siapkan database disposable baru untuk migrasi penuh dan target terpisah untuk integrasi API. Jangan gunakan dua schema yang telah berisi tabel/data.
3. **BLOCKED — grants:** setelah target disetujui, beri hak minimum per schema/tabel. Suite Question Bank hanya memerlukan `SELECT`/`INSERT`/`UPDATE`; hak table-level `CREATE`/`ALTER` dapat ditinjau untuk dicabut. Suite concurrency memerlukan `SELECT` pada `roles`, `SELECT`/`INSERT`/`UPDATE`/`DELETE` pada `users`, serta `SELECT`/`INSERT`/`DELETE` pada `password_reset_tokens`; tidak perlu hak membuat schema karena fixture sekarang wajib diprovisikan.
4. Jalankan suite MySQL hanya setelah rotasi, provisioning, dan grants diverifikasi ulang. Migration penuh tetap memerlukan database disposable dan hak DDL terbatas pada schema itu.

## 8. Revalidasi privasi dan otorisasi terarah — 2 Desember 2026

Source resource employee, detail asesmen, laporan, dan controller terkait diperiksa kembali terhadap kebijakan akses terkini: ID employee tersedia pada respons yang diizinkan, timestamp employee hanya bagi SDA, Kadiv fail-closed tanpa divisi, dan Manager tidak menerima `family_relations`, hasil test, atau histori detail asesmen. Tidak ada perubahan source atau test karena perilaku tersebut sudah diterapkan.

Dengan executable PHP 8.3.26 yang ditentukan dan konfigurasi `phpunit.xml`, regresi terarah menggunakan SQLite `:memory:`:

| File test | Hasil |
|---|---|
| `tests/Feature/Api/EmployeeApiTest.php` — tiga filter role/scope/privacy | **PASS — 3 tests / 21 assertions** |
| `tests/Feature/Api/AssessmentApiTest.php` — tiga filter akses Manager/Kadiv | **PASS — 3 tests / 23 assertions** |
| `tests/Feature/Api/DivisionsReportsDashboardApiTest.php` — tujuh filter divisi/laporan | **PASS — 7 tests / 47 assertions** |
| Total run terarah | **PASS — 13 tests / 91 assertions** |

Test tersebut menggunakan schema dan data fixture SQLite in-memory yang dibuat oleh helper test. Tidak ada koneksi MySQL, migration/seeder pada database persisten, atau operasi pada database utama. Ini bukan full suite atau verifikasi production. Karena tidak ada file PHP yang berubah, syntax check dan Pint tidak dijalankan pada tahap ini.

Tidak ditemukan gap kode terbuka yang memenuhi seluruh kriteria implementasi aman. GAP-01/02/08/09 tetap menunggu prasyarat database testing disposable, grants, dan rotasi rahasia; GAP-03 tetap **BLOCKED — Menunggu Persetujuan Kebijakan Penyimpanan**; GAP-04 belum dapat diverifikasi tanpa URL API resmi.

### Tambahan verifikasi workflow — 2 Desember 2026

Regresi terarah tambahan dijalankan dengan PHP 8.3.26, `phpunit.xml`, dan SQLite `:memory:`:

| File test | Hasil |
|---|---|
| `AssessmentWorkflowApiTest.php` — role review, penolakan Kadiv, keputusan final Manager, dan penutupan | **PASS — 5 tests / 47 assertions** |
| `AssessmentScoringApiTest.php` — scope lintas divisi dan larangan mutasi non-SDA | **PASS — 3 tests / 9 assertions** |
| `AssessmentInterviewApiTest.php` — scope Kadiv dan privasi Manager | **PASS — 2 tests / 7 assertions** |
| `AssessmentTestApiTest.php` — scope Kadiv dan larangan akses hasil test oleh Manager | **PASS — 2 tests / 4 assertions** |
| Total run tambahan | **PASS — 12 tests / 67 assertions** |

Test setup menggunakan helper schema/fixture SQLite in-memory; tidak ada migration atau seeder ke database persisten. Tidak ada source yang berubah, sehingga syntax check dan Pint tidak dijalankan. Run ini tidak menggantikan full suite atau verifikasi MySQL/API live/browser.

## 9. Siklus integrasi notifikasi — 2 Desember 2026

Pemeriksaan route aktif dan service API frontend menemukan tindakan klik notifikasi kehilangan navigasi: response backend mencakup `assessment_id`, sedangkan halaman SDA/Kadiv/Manager hanya mencari route eksplisit yang tidak disediakan controller. Perbaikan frontend menambahkan tujuan fallback ke detail asesmen melalui state yang telah didukung halaman detail; route eksplisit tetap diprioritaskan.

| File | Perubahan |
|---|---|
| `lazizmu-frontend/src/services/notificationNavigation.js` | Helper resolusi route eksplisit atau fallback assessment ID dengan validasi ID positif. |
| `lazizmu-frontend/src/pages/sda/Notifikasi.jsx` | Memakai resolver bersama untuk klik item. |
| `lazizmu-frontend/src/pages/kadiv/NotifikasiKadiv.jsx` | Memakai resolver bersama untuk klik item. |
| `lazizmu-frontend/src/pages/manager/NotifikasiManager.jsx` | Memakai resolver bersama untuk klik item. |
| `lazizmu-frontend/src/services/notificationNavigation.test.js` | Tes route eksplisit, fallback assessment, dan ID tidak valid. |

Verifikasi baru: `node --test src/services/notificationNavigation.test.js` **PASS — 3 tests**; `npm run lint` **PASS**. Build tidak dijalankan karena URL API deployment resmi belum tersedia. Tidak ada file PHP berubah; tes backend/syntax/Pint tidak dijalankan pada siklus ini.

Tidak ditemukan route/method mismatch lain pada caller API yang dicocokkan secara statis. Belum ditemukan source yang membuat notifikasi pada transisi workflow; ini perlu keputusan event/penerima dan tidak diimplementasikan. Account provisioning tetap menunggu kebijakan; upload, lampiran, dan Promosi Manager tetap tidak tersedia.

### Estimasi progres dan batas

Persentase penyelesaian tidak dihitung karena dokumen belum menyediakan denominator acceptance criteria yang terukur. Secara kualitatif, UI dan API untuk alur asesmen utama telah tersedia dan beberapa regresi SQLite terarah lulus; validasi engine MySQL, notifikasi otomatis, API/browser live, URL deployment resmi, dan kebijakan fitur tertunda. **Deployment: NOT READY.**

## Siklus implementasi GAP-11 — notifikasi workflow

Notifikasi otomatis kini dibuat di dalam transaksi `AssessmentWorkflowService` untuk:

| Perubahan status | Penerima |
|---|---|
| SDA mengajukan asesmen sampai `REVIEW_KADIV` | Semua Kadiv aktif yang memiliki divisi karyawan asesmen |
| Kadiv menyetujui ke `REVIEW_MANAGER` | Semua Manager aktif |
| Kadiv atau Manager meminta `PERLU_REVISI` | SDA aktif pembuat asesmen |

Penerima tanpa akun aktif yang sesuai tidak menghentikan workflow; tidak dibuat notifikasi untuk penerima yang tidak memenuhi role/divisi. Notifikasi hanya membawa `assessment_id` dan pesan umum. Pada tahap pencatatan ini keputusan penerima notifikasi akhir Manager dan penutupan masih **BLOCKED**; persetujuan dan implementasi berikutnya dicatat pada siklus lanjutan di bawah. Tidak ada perubahan endpoint, kontrak response, migration, atau skema database aktual.

| File | Perubahan |
|---|---|
| `lazismu-backend/app/Services/Assessment/AssessmentWorkflowService.php` | Menambahkan pembuatan notifikasi scoped setelah transisi berhasil, tetap dalam transaksi yang sama. |
| `lazismu-backend/tests/Support/CreatesAssessmentSchema.php` | Menambah tabel notifications hanya pada fixture SQLite in-memory agar sesuai dengan skema SQL final yang dibaca secara statis. |
| `lazismu-backend/tests/Feature/Api/AssessmentWorkflowApiTest.php` | Regresi penerima role/divisi, akun aktif, duplikasi submit, revisi Kadiv/Manager, dan akses lintas divisi. |
| `lazismu-backend/tests/Feature/Services/Assessment/AssessmentWorkflowServiceTest.php` | Memastikan kegagalan audit me-rollback workflow tanpa notifikasi tersimpan. |

Hasil terbaru: kedua kelas workflow **PASS — 52 tests / 370 assertions** pada SQLite `:memory:`. PHP syntax check lulus untuk empat file yang berubah. Pint `--test` lulus untuk keempat file setelah merapikan import dan operator pada fixture yang disentuh. Tidak ada frontend yang berubah sehingga ESLint/build tidak dijalankan.

MySQL, database utama, migration, seeder, SQL, `.env`, kredensial, dan konfigurasi deployment tidak diakses atau diubah. Pada saat laporan ini dibuat, tes MySQL, API live, browser/E2E, serta keputusan penerima final/close masih **NOT VERIFIED / BLOCKED**; persetujuan final/close dan tes SQLite lanjutan dicatat setelahnya. Deployment tetap **NOT READY**.

## Implementasi keputusan akhir dan penutupan GAP-11 — 2 Desember 2026

Penerima notifikasi untuk keputusan akhir Manager dan penutupan telah disetujui: hanya SDA aktif yang tercatat pada `assessments.created_by`. `AssessmentWorkflowService::review()` mengirim notifikasi ketika Manager mengakhiri review dengan `DISETUJUI` atau `DITOLAK`; pesan menyebut status hasil aktual. `close()` mengirim notifikasi generik setelah transisi ke `SELESAI`. Keduanya menggunakan transaksi dan helper notifikasi yang sama; tidak ada perubahan workflow, akses, response API, frontend, atau schema.

| File | Perubahan |
|---|---|
| `lazismu-backend/app/Services/Assessment/AssessmentWorkflowService.php` | Notifikasi final dan close kepada SDA pembuat aktif setelah transisi valid. |
| `lazismu-backend/tests/Feature/Api/AssessmentWorkflowApiTest.php` | Tes status approve/reject, penerima eksklusif, pesan tanpa komentar privat, close gagal/berhasil, dan penolakan transisi berulang. |
| `lazismu-backend/tests/Feature/Services/Assessment/AssessmentWorkflowServiceTest.php` | Tes rollback ketika insert notifikasi keputusan final atau close gagal. |

Verifikasi baru: `AssessmentWorkflowApiTest.php`, `AssessmentWorkflowServiceTest.php`, dan `NotificationApiTest.php` **PASS — 61 tests / 446 assertions** dengan `phpunit.xml`/SQLite `:memory:`. PHP syntax **PASS** pada tiga file PHP berubah; Pint `--test` **PASS** pada ketiganya. Tes MySQL, retry paralel, API live, dan browser/E2E tidak dijalankan. Database, SQL, migration, seeder, `.env`, kredensial, dan deployment config tidak diakses atau diubah.

Semua transisi notifikasi workflow yang disepakati sekarang terimplementasi dan lulus tes SQLite terarah. Integrasi MySQL/runtime tetap **NOT VERIFIED**; deployment tetap **NOT READY**.

## Verifikasi lanjutan GAP-11 — rollback insert notifikasi

Audit read-only mengidentifikasi gap cakupan: tes sebelumnya memaksa kegagalan audit sebelum insert notifikasi. Satu tes layanan baru mengintersep percobaan INSERT notifikasi kedua, setelah insert pertama berhasil dalam transaksi. Tes memverifikasi bahwa exception me-rollback status/timestamp asesmen, riwayat, audit, skor, dan notifikasi pertama.

| Pemeriksaan | Hasil |
|---|---|
| Tes rollback insert notifikasi terarah | **PASS — 1 test / 8 assertions** |
| `AssessmentWorkflowApiTest.php`, `AssessmentWorkflowServiceTest.php`, `NotificationApiTest.php` | **PASS — 58 tests / 396 assertions** |
| PHP syntax `AssessmentWorkflowServiceTest.php` | **PASS** |
| Pint `--test` pada file PHP berubah | **PASS** |

Tes memakai `phpunit.xml` yang memaksa SQLite `:memory:`; hanya intervensi sebelum query INSERT kedua dieksekusi, tanpa migration/seeder atau perubahan schema. Ini tidak menguji error constraint/PDO MySQL. Pada saat bagian ini dicatat, penerima final/close masih menunggu persetujuan; keputusan dan implementasinya tercatat pada siklus berikutnya. Retry paralel dan locking MySQL, API live, serta browser/E2E tetap **NOT VERIFIED**. Status deployment tetap **NOT READY**.

## Full project review — current audit cycle

The review rechecked current backend routes and high-risk service/resource paths, React route protection and API services, key endpoint contracts, and the project verification baseline. No P0–P2 source-code defect was confirmed in the reviewed scope, so no application code was changed. The frontend API contract was corrected to match backend search behavior, and a non-portable local-session link was removed from both contract copies.

| Verification | Current result |
|---|---|
| Focused backend API tests (auth, employees, assessments, reports/dashboard, scoring/interview/test, indicators, Question Bank) | **PASS — 151 tests / 1,056 assertions**, explicit `phpunit.xml` SQLite `:memory:` |
| PHP syntax in `app`, `routes`, and `tests` | **PASS — 134 files** |
| Frontend ESLint | **PASS — `npm run lint`** |
| Frontend notification-navigation unit tests | **PASS — 3 tests** via Node's test runner |
| Backend Pint baseline | **FAIL — 30 PHP files reported by `pint --test`; not mass-formatted** |
| Frontend production build / browser E2E / live API | **NOT VERIFIED**; official API origin and deployment environment are not available |
| MySQL schema, migrations, transaction concurrency, external mail | **NOT VERIFIED**; no MySQL or database was accessed |

The prior GAP-11 workflow/notification run (**61 tests / 446 assertions**) remains the existing evidence and was not repeated because no GAP-11 regression was identified. Account provisioning and attachment upload/download remain blocked by existing business scope. Deployment is **NOT READY**.

## Deep endpoint authorization audit and fix — 2 Desember 2026

The endpoint-by-endpoint security review found one confirmed P2/MEDIUM privacy issue: the Manager could receive `status_histories` on employee detail. `EmployeeController::show()` now loads that relation only for SDA/Kadiv, and `EmployeeResource` also enforces that role allowlist at serialization. Regression assertions cover Manager omission and preserve SDA/Kadiv visibility; no workflow or authorization policy was broadened.

Fresh verification: focused `EmployeeApiTest.php` **17 tests / 94 assertions PASS**; the complete API feature-test directory **224 tests / 1,574 assertions PASS** under `phpunit.xml`/SQLite `:memory:`. PHP syntax and Pint `--test` passed on both changed PHP files. No MySQL, SQL, migration, seeder, `.env`, or secret was accessed. MySQL/runtime/deployment remain **NOT VERIFIED / NOT READY**.

## Frontend error handling — 3 Desember 2026

- **Perbaikan:** Pemetaan error API dan Question Bank dipindahkan ke helper murni agar dapat diuji dengan Node tanpa framework tambahan. HTTP 401, 403, 404, 422, 408/504, dan 5xx kini dibedakan; pesan server 5xx tidak ditampilkan. Error Axios jaringan dan kode timeout transport mendapat pesan berbeda. Konfigurasi Axios/Sanctum tidak diubah.
- **Alur UI:** Pemeriksaan source pada login dan dashboard SDA/Kadiv/Manager menunjukkan loading/error dipisahkan; `useApiList` mengakhiri loading dan mengisi error saat request gagal, sehingga error berbeda dari daftar kosong. Tombol mutasi utama sudah menonaktifkan submit saat menyimpan. Tidak ada perubahan pada bagian ini.
- **Evaluasi performa:** `reportService.listAll()` tetap mengumpulkan semua halaman di memori untuk ekspor; notifikasi tetap mengambil seluruh daftar user. Tidak diubah karena pengukuran beban belum tersedia dan pembatasan/pagination dapat mengubah perilaku/kontrak API.
- **Verifikasi baru:** `node --test src/services/apiErrors.test.js src/services/notificationNavigation.test.js` **11 tests PASS**; `npm run lint` **PASS** dari folder frontend; `node --check` pada modul API/helper/test **PASS**. Tidak menjalankan build karena URL API resmi belum tersedia. Timeout transport dipetakan dari kode error, tetapi tidak menambahkan batas waktu client baru.
- **Batas:** Tidak ada akses MySQL/database, environment, atau secret. Backend regression, MySQL/runtime, browser/E2E, konfigurasi Sanctum/CORS, dan deployment tidak diverifikasi pada siklus ini; status deployment tetap **NOT READY**.

## Guard submit ganda formulir asesmen — 3 Desember 2026

- **Temuan:** `FormPenilaian` dan `FormulirAsesmen` menjalankan beberapa request berurutan untuk satu simpan/kirim. Keduanya menonaktifkan tombol dengan state React, tetapi belum memiliki lock sinkron di handler; request berulang masih dapat dipicu sebelum render tombol nonaktif.
- **Perbaikan:** Tambah `runExclusiveSubmission()` dan gunakan lock berbasis `useRef` pada kedua handler. Request kedua selama proses aktif tidak menjalankan callback; lock dilepas setelah sukses maupun error. Workflow, endpoint, urutan request, dan API contract tidak berubah.
- **Verifikasi:** `node --test` dari frontend menemukan dan menjalankan **13 tests PASS**; `npm run lint` **PASS**. `node --check` lulus untuk helper/test JavaScript; file JSX diperiksa parser ESLint. Tidak menjalankan build karena URL API resmi belum tersedia.
- **Batas:** Tes menguji lock concurrency secara unit dan tidak menjalankan React/browser, backend feature suite, MySQL, atau API live. Tidak ada database, environment, secret, dependency, atau konfigurasi yang disentuh; deployment tetap **NOT READY**.

## Backend authorization review — 3 Desember 2026

- **Hasil review statis terdelegasi:** tidak ada kerentanan keamanan yang terkonfirmasi pada source dan tests yang ditinjau.
- **Batas bukti:** hasil review tidak memberikan daftar route-method atau skenario regresi spesifik yang belum memiliki bukti test. Tidak ada test baru ditambahkan agar tidak menggandakan atau membuat skenario secara spekulatif.
- **Verifikasi runtime:** tidak ada test/command/backend test yang dijalankan. Database, termasuk MySQL dan SQLite, tidak diakses; tidak ada SQL, migration, seeder, environment, secret, atau konfigurasi yang dibaca/diubah.
- **Status:** seluruh klaim runtime, MySQL, dan deployment tetap **NOT VERIFIED**; laporan ini bukan sertifikasi keamanan menyeluruh.

## Regression test authorization lanjutan — 3 Desember 2026

- **Cakupan yang ditambahkan:** regression test feature untuk role Kadiv pada tujuh endpoint Question Bank questions; Kadiv pada GET assessment types, GET/POST indicators, POST employees, dan GET manager dashboard; serta kombinasi workflow yang sebelumnya belum memiliki bukti langsung.
- **Perubahan test:** `QuestionBankQuestionApiTest::test_only_active_sda_can_use_question_authoring_endpoints` kini juga menguji Kadiv pada semua tujuh route dan memastikan jumlah questions, versions, audit logs, serta status archive tidak berubah. `AssessmentTypeApiTest::test_only_sda_can_list_assessment_types`, `IndicatorApiTest::test_only_sda_can_read_or_manage_indicators`, `EmployeeApiTest::test_manager_has_read_only_access_and_cannot_manage_employees`, dan `DivisionsReportsDashboardApiTest::test_manager_dashboard_summary_uses_actual_assessment_statuses_and_types` diperluas agar mencakup Kadiv; pengujian POST employees juga memeriksa jumlah employee tidak berubah.
- **Workflow:** `AssessmentWorkflowApiTest::test_sda_cannot_review_or_complete_and_manager_cannot_submit` kini mencakup Kadiv ditolak saat submit dan memeriksa status/history/review/audit tetap; test baru `test_sda_cannot_manager_review_or_reject_at_manager_stage` mencakup penolakan SDA pada kedua route di tahap Manager serta tidak adanya efek samping. Penolakan Kadiv pada complete **sudah dibuktikan** oleh `test_complete_is_manager_only_and_closes_only_an_approved_assessment`; test itu tidak diduplikasi.
- **Privasi questionnaire:** test baru `AssessmentQuestionBankAggregationApiTest::test_manager_can_read_only_the_authorized_assessment_questionnaire` memeriksa jawaban teks melalui GET questionnaire, tidak memuat data employee/interview family/test/history yang dikecualikan, tidak membocorkan jawaban assessment lain, dan menolak akses Kadiv lintas divisi. Penolakan Manager mengubah jawaban sudah dibuktikan di `AssessmentAnswerApiTest::test_non_sda_role_cannot_save_answers`; tidak diduplikasi.
- **Source aplikasi/API/database:** tidak diubah. File test terkait diperiksa dan diperbarui, tetapi test tidak dijalankan. Tidak ada command, Artisan, SQL, database, environment, secret, atau konfigurasi yang diakses/diubah.
- **Verifikasi:** semua perubahan test ditulis, tetapi **seluruh test belum dijalankan** sesuai batasan pengguna. Syntax, assertion aktual, serta runtime masih **NOT VERIFIED**; hasil tidak boleh disebut PASS.
- **Gap yang tersisa:** test belum dijalankan pada lingkungan aman. MySQL, API live, browser/E2E, integrasi Sanctum/CORS, dan deployment readiness tetap **NOT VERIFIED/BLOCKED** sesuai prasyarat yang tercatat. Tidak ada vulnerability terkonfirmasi dari pekerjaan ini.
