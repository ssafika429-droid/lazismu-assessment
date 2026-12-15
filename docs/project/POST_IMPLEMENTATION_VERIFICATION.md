# Post-Implementation Verification — Read Only

> **Catatan kronologi:** Laporan ini merekam snapshot read-only sebelum keputusan akhir kebijakan timestamp employee dan sebelum PHPUnit tersedia pada tahap tersebut. Hasil 327 tests / 2.128 assertions adalah hasil historis tahap sebelumnya. Status suite terbaru yang tercatat—330 tests / 2.141 assertions—serta timestamp hanya untuk SDA dan AUD-01 fixed ada di [IMPLEMENTATION_PROGRESS_REPORT.md](./IMPLEMENTATION_PROGRESS_REPORT.md). Hasil historis di bawah tidak dihapus atau dianggap sebagai hasil verifikasi terkini.

## 1. Ruang lingkup dan batas verifikasi

Pemeriksaan ini mencocokkan riwayat perubahan tool pada tahap implementasi dengan isi file saat ini dan metadata file. Git tidak digunakan. Tidak ada file aplikasi, konfigurasi, dependency, migration, seeder, atau database yang diubah pada tahap verifikasi ini. Satu-satunya file yang dibuat pada tahap verifikasi adalah laporan ini.

`.env` tidak dibaca isinya; hanya metadata file diperiksa. Tidak ada koneksi atau query ke `lazismu_assessment`, sehingga pernyataan tentang database di bawah didasarkan pada riwayat eksekusi, bukan inspeksi state database.

## 2. Kesimpulan

- Implementasi F-01 mengalihkan Dashboard ke endpoint count-only dan selector asesmen ke endpoint options yang mengembalikan subset field. Resource employee penuh tetap mengirim field profil kepada role pembaca karena kategori tersebut telah diizinkan.
- Implementasi F-02 secara statis membatasi `family_relations`, hasil tes, dan histori asesmen untuk Manager; komentar review dan informasi promosi masih diserialisasi lewat resource laporan.
- Tidak ditemukan kebutuhan frontend Manager terhadap field yang disembunyikan. Halaman Manager yang diperiksa masih mendapat komentar Kadiv dan data promosi dari laporan.
- Pembatasan divisi untuk Kadiv terlihat pada query employee/assessment dan report; query Manager tidak menerapkan scope divisi. Feature tests terkait ada, tetapi tidak dijalankan pada tahap implementasi karena PHP CLI tidak tersedia.
- **ID employee dan timestamp employee tetap perlu keputusan.** Instruksi verifikasi terbaru menyatakan kebijakan itu belum diputuskan. `EmployeeResource` masih mengirim `id`, `created_at`, dan `updated_at` kepada role yang membaca employee; `AssessmentResource` dan `DivisionReportResource` juga mengirim `employee.id`. Dokumen audit sebelumnya menyebut metadata tersebut telah disetujui, tetapi pernyataan itu tidak dipakai sebagai bukti persetujuan dalam verifikasi ini.
- Tidak ada bukti bahwa database utama disentuh oleh rangkaian perintah implementasi. Database aktual tidak dibaca, jadi perubahan eksternal atau perubahan di luar riwayat eksekusi tidak dapat dipastikan.

## 3. Inventaris file yang berubah pada tahap implementasi

Daftar source/test di bawah berasal dari output `apply_patch` pada tahap implementasi, dicocokkan dengan isi file saat ini. Status `WARNING` berarti isi statis sesuai arah perubahan tetapi runtime PHP belum terverifikasi.

| File | Perubahan yang dilakukan | Alasan | Kesesuaian keputusan akses | Risiko regresi | Status |
|---|---|---|---|---|---|
| [EmployeeOptionResource.php](../../lazismu-backend/app/Http/Resources/Api/EmployeeOptionResource.php) | Resource selector hanya mengirim `id`, `employee_code`, `name`, `position`, divisi, status, dan pendidikan. | Membatasi data yang diterima pemilih employee. | Endpoint dipakai SDA saja; pilihan field sesuai pemakaian form. `id` pada endpoint SDA tidak menetapkan kebijakan ID untuk Kadiv/Manager. | Field selector yang belum tercakup dapat menyebabkan tampilan pilihan tidak lengkap; pemeriksaan statis menemukan field yang dipakai. | WARNING |
| [EmployeeController.php](../../lazismu-backend/app/Http/Controllers/Api/EmployeeController.php) | Menambah `count()` dan `options()`; query options memilih kolom terbatas. Index/detail lama tetap memakai `EmployeeResource`. | Menghilangkan pengiriman daftar employee penuh untuk dashboard dan selector. | Route baru dibatasi SDA. Field profil pada route employee penuh tetap tersedia bagi Kadiv/Manager sesuai kategori yang disetujui. ID/timestamp pada route penuh tetap belum disetujui. | Perilaku count, pagination, pencarian, dan serialization belum dibuktikan dengan PHPUnit. | WARNING |
| [api.php](../../lazismu-backend/routes/api.php) | Menambah route employee count/options ber-role SDA; GET hasil tes asesmen berubah menjadi role SDA/Kadiv, tidak termasuk Manager. | Membatasi utilitas selector/count dan menegakkan keputusan Manager tidak melihat hasil tes. | Selaras dengan keputusan role yang diberikan. | Middleware route belum diuji melalui PHPUnit. | WARNING |
| [AssessmentController.php](../../lazismu-backend/app/Http/Controllers/Api/AssessmentController.php) | `detailRelations()` tidak memuat `tests` dan `histories` untuk Manager. | Mencegah field yang dilarang masuk ke detail asesmen Manager. | Sesuai keputusan Manager; Kadiv tetap menerima relasi tersebut dalam scope divisinya. | Resource bergantung pada relasi tidak dimuat; hasil JSON belum diuji runtime. | WARNING |
| [AssessmentResource.php](../../lazismu-backend/app/Http/Resources/Api/AssessmentResource.php) | Menghilangkan `interview.family_relations` dari detail Manager. | Membatasi field keluarga yang tidak disetujui untuk Manager. | Sesuai keputusan; field tetap tersedia untuk SDA/Kadiv. | Penggunaan peran pada serialization belum dijalankan lewat test. | WARNING |
| [AssessmentInterviewResource.php](../../lazismu-backend/app/Http/Resources/Api/AssessmentInterviewResource.php) | Menghilangkan `family_relations` pada respons interview Manager. | Menerapkan aturan yang sama pada endpoint interview langsung. | Sesuai keputusan; endpoint interview Manager tetap memberikan field interview lain yang diizinkan. | PHPUnit belum membuktikan bentuk respons aktual. | WARNING |
| [api.js](../../lazizmu-frontend/src/services/api.js) | Menambah pemanggil `employeeService.count()` dan `employeeService.options()`. | Mengarahkan caller UI ke endpoint payload minimal. | Cocok dengan route baru. | Tidak ada pemanggil production API yang diuji; lint/build frontend lulus dalam riwayat. | PASS |
| [Dashboard.jsx](../../lazizmu-frontend/src/pages/sda/Dashboard.jsx) | Mengganti pengambilan daftar employee dengan count-only, serta menambahkan loading/error state untuk count. | Dashboard hanya memakai total employee. | Mengurangi data yang tidak diperlukan tanpa mengubah tujuan widget. | Kontrak count hanya dibuktikan secara statis; endpoint belum diuji end-to-end. | PASS |
| [FormPenilaian.jsx](../../lazizmu-frontend/src/pages/sda/FormPenilaian.jsx) | Mengganti pemanggilan employee list ke `employeeService.options()`. | Form hanya membutuhkan data untuk pilihan karyawan. | Resource options mengandung ID/kode/nama/posisi/divisi/status/pendidikan yang dipakai komponen. | Risiko rendah dari pemeriksaan statis; integrasi API belum diuji. | PASS |
| [FormulirAsesmen.jsx](../../lazizmu-frontend/src/pages/sda/FormulirAsesmen.jsx) | Mengganti pemanggilan employee list ke `employeeService.options()`. | Sama dengan FormPenilaian. | Field yang dibaca UI tersedia pada resource options. | Integrasi API belum diuji. | PASS |
| [EmployeeApiTest.php](../../lazismu-backend/tests/Feature/Api/EmployeeApiTest.php) | Menambah test count-only, proyeksi field options, dan pembatasan role endpoint baru. | Regression coverage untuk F-01. | Assertions mencerminkan route SDA-only dan payload terbatas. | Test belum dieksekusi. | NOT VERIFIED |
| [AssessmentApiTest.php](../../lazismu-backend/tests/Feature/Api/AssessmentApiTest.php) | Menambah test detail Manager tanpa field keluarga, tes, dan histori. | Regression coverage untuk F-02. | Sesuai pilihan field Manager. | Test belum dieksekusi. | NOT VERIFIED |
| [AssessmentInterviewApiTest.php](../../lazismu-backend/tests/Feature/Api/AssessmentInterviewApiTest.php) | Menambah assertions Kadiv tetap melihat field keluarga dan Manager tidak melihatnya. | Memastikan perbedaan role pada endpoint interview. | Sesuai keputusan Kadiv/Manager. | Test belum dieksekusi. | NOT VERIFIED |
| [AssessmentTestApiTest.php](../../lazismu-backend/tests/Feature/Api/AssessmentTestApiTest.php) | Mengubah ekspektasi Manager pada GET hasil tes menjadi 403. | Regression coverage untuk pembatasan hasil tes. | Sesuai keputusan Manager. | Test belum dieksekusi. | NOT VERIFIED |
| [EMPLOYEE_DATA_PRIVACY_AND_ROLE_AUTHORIZATION_AUDIT.md](../security/EMPLOYEE_DATA_PRIVACY_AND_ROLE_AUTHORIZATION_AUDIT.md) | Membuat/memperbarui laporan audit dengan temuan dan addendum implementasi. | Dokumentasi hasil audit dan tindak lanjut. | Sebagian isi mencatat field employee disetujui; instruksi terbaru menyatakan ID/timestamp belum diputuskan. | Pernyataan terdahulu dapat disalahartikan sebagai persetujuan ID/timestamp. Jangan gunakan sebagai dasar keputusan tersebut. | WARNING |

### Output build yang ikut berubah

Riwayat Vite menunjukkan build berhasil pada `2026-11-30 13:35:43Z` menggunakan environment sementara `VITE_API_BASE_URL=http://127.0.0.1:8000`. Metadata saat ini menunjukkan **53 file** di `dist/` memiliki timestamp build tersebut. Pencarian read-only menemukan placeholder `127.0.0.1:8000` di `dist/assets/index-Dxph7dqG.js`.

Semua file berikut adalah output terbangun, bukan perubahan source. URL lokal tertanam pada bundle bersama `dist/assets/index-Dxph7dqG.js`; karena itu **set output ini tidak aman dipakai sebagai build deployment** sebelum dibangun ulang dengan konfigurasi lingkungan yang benar. `dist/favicon.svg`, `dist/icons.svg`, dan `dist/logo.png` bertimestamp lebih lama dan tidak termasuk 53 file yang dikeluarkan build ini.

```text
dist/index.html
dist/assets/AssessmentQuestionnairePanel-BenlI2eV.css
dist/assets/AssessmentQuestionnairePanel-gXQmzY2I.js
dist/assets/Dashboard-D-DkdIca.js
dist/assets/DashboardKadiv-Dgx0y8zD.js
dist/assets/DashboardManager-zIb6xFay.js
dist/assets/DataKaryawan-BtCjkcCp.js
dist/assets/DetailAsesmen-Bw6TomOD.js
dist/assets/DetailManager-BMQ5zSEn.js
dist/assets/DetailReviewKadiv-BMQ5zSEn.js
dist/assets/FormPenilaian-4kKFtZOK.js
dist/assets/FormulirAsesmen-BAJ9Y2IA.js
dist/assets/global-CedDxiCc.js
dist/assets/global-Dmov5Uw5.css
dist/assets/Home-C1hYKcxe.js
dist/assets/index-Dxph7dqG.js
dist/assets/index-nqMpL4T3.css
dist/assets/IndikatorPenilaian-CKUmTPj3.js
dist/assets/KaryawanKontrak-BfaZqISh.js
dist/assets/KelolaAkun-BXJ066IA.js
dist/assets/LaporanAsesmen-DuXxRy63.js
dist/assets/LaporanDivisi-BRLAUJ-Y.js
dist/assets/LaporanEksekutifManager-0RENCCz8.js
dist/assets/logo-home-ME3WUM3x.png
dist/assets/LupaPassword-D-_SCEu0.js
dist/assets/NavbarHeader-CKYYZOeb.js
dist/assets/Notifikasi-BC6MjmYC.js
dist/assets/NotifikasiKadiv-DFKx1RYA.js
dist/assets/NotifikasiManager-DkWELcty.js
dist/assets/PaginationControls-Cc1pLrGi.js
dist/assets/PengajuanPromosiManager-YormkIW-.js
dist/assets/PesertaRekrutmen-2SSykf7Q.js
dist/assets/ProfilAkun-BiUL0HLI.js
dist/assets/ProfilAkun-C6a1Jq_0.js
dist/assets/ProfilAkun-Cj-F40rf.js
dist/assets/ProfilAkunPage-CNmgCmKO.js
dist/assets/PromosiKadiv-DTENTmMi.js
dist/assets/PromosiManager-Hc8QYnUe.js
dist/assets/question-bank-CPk2NEQL.css
dist/assets/QuestionBankManagement-sbGW3Xd6.js
dist/assets/reportExport-D9mwUty6.js
dist/assets/ResetPassword-CWyEV26P.js
dist/assets/ReviewApprovalManager-IyXT-GiA.js
dist/assets/ReviewPenilaian-BA47khKd.js
dist/assets/RiwayatArsipManager-CK7vlCDV.js
dist/assets/RiwayatPenilaian-DXiTyGjl.js
dist/assets/RiwayatReview-4P05wP5I.js
dist/assets/SidebarDinamis-D_Zpmncu.js
dist/assets/SidebarManager-B5W8xYzi.js
dist/assets/useApiList-C8s-PxPP.js
dist/assets/usePublishedQuestionBank-Dsb2pRgJ.js
dist/assets/xlsx-Sx6neS5-.js
dist/assets/zakat-central-BAKjGDk-.jpg
```

## 4. Verifikasi kebijakan akses

| Pertanyaan | Bukti source saat ini | Hasil |
|---|---|---|
| Apakah Kadiv melihat kategori employee yang disetujui? | `EmployeeResource` memuat profil/kontak/notes/riwayat; scope list/detail Kadiv memakai `division_id`. | Sesuai untuk kategori yang disetujui, dalam scope divisi. |
| Apakah Manager melihat kategori employee yang disetujui? | Endpoint employee read mengizinkan Manager dan query employee tidak memberi scope divisi kepada role selain Kadiv. | Sesuai untuk kategori yang disetujui lintas divisi, tetapi keputusan ID dan timestamp masih belum terkonfirmasi. |
| Apakah Manager dilarang dari data keluarga? | `AssessmentResource` dan `AssessmentInterviewResource` menghapus `family_relations` untuk role Manager. | Sesuai secara statis. |
| Apakah Manager dilarang dari hasil tes? | Relasi tests tidak dimuat untuk Manager; `GET /assessments/{id}/test` hanya SDA/Kadiv. | Sesuai secara statis. |
| Apakah Manager dilarang dari histori asesmen? | `AssessmentController::detailRelations()` hanya memuat histories untuk non-Manager. | Sesuai untuk endpoint detail tersebut; tidak ditemukan endpoint histori asesmen terpisah pada route/resource yang diperiksa. |
| Apakah Manager tetap melihat komentar review dan promosi? | `DivisionReportResource` masih mengirim `kadiv_review`, `manager_review`, dan `promotion_detail`; `ReportController` mengizinkan Manager lintas divisi. Halaman Manager membaca komentar Kadiv dan detail promosi. | Sesuai; perubahan serializer tidak menghapus payload laporan. |
| Apakah ID dan timestamp employee telah disetujui? | `EmployeeResource` tetap mengirim `id`, `created_at`, `updated_at`; nested employee ID ada pada `AssessmentResource` dan `DivisionReportResource`. Dokumen audit sebelumnya menyebut persetujuan, sedangkan instruksi verifikasi terbaru menyatakan belum ada jawaban eksplisit. | **UNCLEAR / perlu keputusan**. Tidak disimpulkan sebagai akses yang disetujui. |

## 5. Risiko regresi frontend

- **Dashboard SDA:** dari source, halaman memakai employee total, bukan data list. `employeeService.count()` mengembalikan `data.total`, dan UI memvalidasi bentuk angka sebelum menyimpan state. Perubahan konsisten dengan pemakaian halaman. API runtime belum diuji.
- **FormPenilaian dan FormulirAsesmen:** keduanya membaca ID, kode, nama, posisi, divisi, status, dan pendidikan; `EmployeeOptionResource` menyediakan semua field itu. Pemeriksaan statis tidak menemukan field yang hilang. 
- **Halaman Manager:** halaman persetujuan/dashboard membaca `kadiv_review.comments/notes`; halaman promosi membaca `promotion_detail`. Payload tersebut berasal dari `DivisionReportResource`, yang tidak diubah. Pencarian source Manager tidak menemukan pemakaian `family_relations`, hasil tes, atau histories, sehingga tidak ada kehilangan data frontend yang tampak pada code path yang diperiksa.
- **Batas verifikasi:** build dan ESLint lulus menurut riwayat eksekusi, tetapi tidak ada browser smoke test terautentikasi atau API live. Karena PHP/PHPUnit tidak tersedia, respons backend belum diverifikasi runtime.

## 6. Konsistensi pembatasan divisi

- Employee list memaksa `division_id` milik Kadiv dan menolak permintaan filter ke divisi lain; detail menggunakan `visibleEmployees()` dengan scope yang sama.
- Assessment, score, attendance, interview, dan test read query menerapkan `whereHas(employee.division_id = user.division_id)` untuk Kadiv. Report juga menerapkan filter divisi setelah filter request.
- `AssessmentServiceSupport::assertCanAccessAssessment()` menolak Kadiv tanpa divisi atau asesmen di luar divisinya. Manager dan SDA tidak mendapat scope divisi pada query tersebut.
- Feature tests untuk akses employee/assessment lintas divisi, Manager read lintas divisi, serta workflow ditemukan pada `tests/Feature/Api/`. Test tersebut belum dijalankan.
- Penanganan Kadiv tanpa divisi belum seragam: report/service menghasilkan penolakan eksplisit, sedangkan beberapa query baca hanya menjalankan kondisi `where division_id = null`. SQL sumber dan schema test mewajibkan `employees.division_id`, sehingga tidak terbukti ada akses lintas-divisi pada schema itu; schema/database runtime tidak diverifikasi.

**Hasil:** tidak ditemukan bypass lintas-divisi secara statis untuk Kadiv ber-divisi; keseragaman fail-closed untuk akun Kadiv tanpa divisi tetap `WARNING`.

## 7. `.env`, konfigurasi, dependency, migration/seeder, dan database

| Area | Pemeriksaan read-only | Hasil |
|---|---|---|
| `.env` backend/frontend | Isi tidak dibaca. Metadata menunjukkan `.env` backend terakhir ditulis sebelum tahap implementasi dan `.env` frontend juga lebih lama dari build. | Tidak ada perubahan `.env` dalam riwayat patch/perintah. |
| Konfigurasi aplikasi | Riwayat patch tidak mencakup `config/**`; metadata konfigurasi lebih lama dari tahap implementasi. | Tidak berubah pada tahap implementasi yang diperiksa. |
| Build environment | Build dijalankan dengan environment proses sementara `VITE_API_BASE_URL=http://127.0.0.1:8000`. | Bukan perubahan `.env`; placeholder tertanam pada output `dist`, sehingga output tersebut bukan artefak deployment. |
| Dependency | Tidak ada perintah install/update dan tidak ada patch `composer.json`, `composer.lock`, `package.json`, atau `package-lock.json`. Metadata manifest lebih lama dari patch source. | Tidak berubah pada tahap implementasi yang diperiksa. |
| Migration/seeder | Tidak ada patch atau perintah migrate/seed; metadata direktori/filer lebih lama daripada perubahan source. | Tidak berubah menurut riwayat dan metadata. |
| Database utama `lazismu_assessment` | Tidak ada koneksi/query, migration, seeder, atau operasi SQL pada riwayat tahap implementasi. | Tidak ada operasi database yang dilakukan oleh rangkaian kerja ini. State aktual tidak diperiksa dan perubahan eksternal tidak dapat diverifikasi. |

## 8. Hasil verifikasi dan status akhir

| Aspek | Status | Catatan |
|---|---|---|
| F-01 payload Dashboard/selector | PASS secara statis | Dashboard memakai count; selector memakai options minimal. Backend PHPUnit belum dijalankan. |
| Akses employee selain ID/timestamp | PASS secara statis | Field kategori yang disetujui tetap dikirim dalam scope yang diizinkan. |
| Kebijakan employee ID/timestamp | WARNING | Belum diputuskan menurut instruksi verifikasi terbaru; field tetap terekspos pada resource employee penuh dan ID ada di resource terkait. |
| F-02 field Manager | WARNING | Source menyaring data sesuai keputusan; regression tests belum dieksekusi. |
| Komentar review/promosi Manager | PASS secara statis | Tetap dipasok oleh endpoint report yang dipakai UI Manager. |
| Pembatasan divisi Kadiv | WARNING | Query scope terlihat; tests belum dijalankan dan null-division behavior tidak seragam. |
| PHP syntax / PHPUnit / Pint | NOT VERIFIED | PHP CLI tidak tersedia; Docker daemon tidak berjalan. |
| Frontend lint/build | PASS menurut riwayat eksekusi | Build memakai placeholder API lokal dan hanya output build yang memuat URL tersebut. |
| Database utama | NOT VERIFIED | Tidak disentuh oleh riwayat perintah, tetapi state aktual tidak dibaca. |

## 9. Batas perubahan verifikasi

Pada tahap verifikasi ini hanya laporan `POST_IMPLEMENTATION_VERIFICATION.md` yang dibuat. Tidak ada perbaikan, formatting, test execution, browser interaction, pembacaan isi `.env`, atau operasi database.

## 10. Addendum rekonsiliasi inventaris — 1 Desember 2026

Bagian 1–9 dipertahankan sebagai snapshot historis dari tahap verifikasi tersebut. Pemeriksaan rekonsiliasi setelahnya menemukan bahwa pernyataan di §7 tentang tidak adanya patch pada `composer.json`, konfigurasi, dan migration tidak dapat dipakai sebagai inventaris kumulatif: log edit sesi juga mencatat `composer.json`, `phpunit.xml`, `vite.config.js`, `.env.example`, serta migration `create_jobs_table.php` tersentuh. Log `apply_patch` tidak memberikan baseline diff dan tidak membedakan file baru dari file yang diperbarui. Inventaris file yang diketahui tercatat tersentuh dan keterbatasannya ada pada [IMPLEMENTATION_PROGRESS_REPORT.md](./IMPLEMENTATION_PROGRESS_REPORT.md).

### Build dan hasil verifikasi

- §3 mencatat build Vite menggunakan URL sementara `http://127.0.0.1:8000` dan 53 output `dist`. Catatan itu bukan bukti build deployment yang memakai URL API resmi. URL resmi belum tersedia; output lokal tidak boleh dipakai untuk deployment. Daftar output di §3 adalah catatan historis dan tidak diperiksa ulang dalam addendum ini.
- PHPUnit default **330 tests / 2.141 assertions PASS**, PHP syntax **164/164 PASS**, Pint file terkait, dan ESLint tercatat sebagai hasil pengujian terdahulu pada laporan progres. Tidak ada tes, build, atau formatting yang dijalankan saat rekonsiliasi dokumentasi.
- Riwayat sesi yang lebih awal melaporkan tes MySQL Question Bank **5 tests / 111 assertions PASS** dan siklus koreksi constraint pada database testing `lazismu_question_bank_testing`. Itu hanya bukti historis untuk cakupan tersebut; kompatibilitas seluruh migration terkini, migration queue, dan concurrency tetap **NOT VERIFIED**. API live dan browser/E2E juga **NOT VERIFIED**.

### Migration dan lampiran

- Migration `create_jobs_table.php` saat ini membuat tabel queue pada `up()`. `down()` menolak rollback jika `jobs`, `job_batches`, atau `failed_jobs` berisi data. Ini mencegah penghapusan data yang sudah terdeteksi, tetapi rollback dapat gagal bila data masih ada. Jika worker/dispatch tetap aktif, insert di antara pemeriksaan dan drop berisiko lolos dari guard; hentikan worker dan dispatch sebelum rollback. Tidak ada migration dijalankan saat rekonsiliasi.
- Status lampiran saat ini: **BLOCKED — Menunggu Persetujuan Kebijakan Penyimpanan**; form tetap menyimpan draft lokal dan menolak submit untuk lampiran/catatan yang belum didukung backend. Tidak ditemukan endpoint upload/download atau implementasi penyimpanan aktif pada source yang diperiksa.
- Tabel legacy `assessment_files` dalam SQL final dan model `AssessmentFile` sudah ada sebelum fitur upload baru. Jangan menganggapnya sebagai bukti upload aktif dan jangan menghapusnya.

Rekonsiliasi ini bersifat dokumentasi dan source review. Pada tahap rekonsiliasi ini tidak ada file aplikasi/konfigurasi yang diubah, database yang diakses, atau migration yang dijalankan. Isi `.env` aktif tidak dibaca.

## 11. Addendum verifikasi MySQL test harness — 1 Desember 2026

### Perubahan harness dan regression

- `tests/bootstrap.php` membuat path `APP_CONFIG_CACHE` unik per proses dan memasang shutdown cleanup yang hanya menghapus file biasa pada path persis tersebut. Symlink ditolak; tidak ada operasi direktori luas.
- Worker di `MySqlPasswordResetConcurrencyTest.php` memuat bootstrap test yang sama alih-alih memuat Composer autoload secara langsung. Suite MySQL tetap mematok koneksi pada schema testing; default PHPUnit tetap memakai SQLite `:memory:`.
- `MySqlTestHarnessIsolationTest.php` menjalankan proses PHP anak dua kali dengan nilai cache awal berbeda, memeriksa override dan keunikan path, membuat file sementara tanpa rahasia, lalu memastikan shutdown menghapus file tersebut. Sebelum cleanup ditambahkan, regression test gagal karena file masih ada; setelah perbaikan, test lulus.
- Audit source tidak menemukan pembuatan tabel fixture otomatis pada concurrency test. Nilai APP_KEY/password worker berasal dari konfigurasi runtime, bukan literal rahasia; file `.env` dan `.env.testing` tidak dibaca atau diubah dalam verifikasi ini.

### Hasil verifikasi terbaru

Bagian §8 di atas tetap snapshot historis. Perintah addendum ini memakai executable `C:\laragon\bin\php\php-8.3.26-Win32-vs16-x64\php.exe`, bukan `php` dari PATH, dari working directory backend.

| Pemeriksaan | Hasil |
|---|---|
| PHP version dan ekstensi | **PASS** — PHP 8.3.26; `pdo_sqlite`, `pdo_mysql`, DOM/XML, `mbstring`, `openssl`, `tokenizer`, `ctype`, `json` tersedia. |
| PHP syntax — `tests/bootstrap.php`, `MySqlTestHarnessIsolationTest.php`, `MySqlPasswordResetConcurrencyTest.php` | **PASS — 3/3 file** |
| `MySqlTestHarnessIsolationTest.php` dengan `phpunit.xml` | **PASS — 3 tests, 92 assertions** |
| `PrepareManualTestAccountsCommandTest.php` dengan `phpunit.xml` | **PASS — 15 tests, 128 assertions** |
| Pint `--test` untuk ketiga file PHP yang berubah | **PASS** |
| Suite MySQL / migration / seeder / SQL tulis | **NOT RUN** sesuai batasan; bukan bukti integrasi MySQL. |

Kedua target PHPUnit di atas memakai `phpunit.xml`, yang memaksa SQLite `:memory:`. Tidak ada koneksi ke database utama atau database MySQL yang dibuka. Selain perubahan test harness yang dijelaskan di atas, `phpunit*.xml`, konfigurasi aplikasi, dependency, migration, `.env`, rahasia, database, dan grants tidak diubah. File cache yang dibuat oleh regression subprocess dibersihkan sebelum proses keluar; tidak ada artifact sementara yang dimaksudkan untuk dipertahankan.

### Status

Harness isolasi dan cleanup **PASS untuk verifikasi SQLite/proses lokal**; integrasi MySQL **NOT VERIFIED**. Pengujian MySQL hanya dapat dipertimbangkan setelah kredensial testing dan APP_KEY testing yang sebelumnya terekspos dirotasi manual, target disposable/grants diverifikasi, dan izin eksplisit diberikan. Database `lazismu_assessment` tidak boleh digunakan.

## 12. Revalidasi kebijakan employee dan akses asesmen — 2 Desember 2026

Bagian sebelumnya dipertahankan sebagai catatan kronologis. Kebijakan ID employee dan timestamp telah diklarifikasi setelah snapshot historis §2: ID tetap tersedia bagi SDA, Kadiv, dan Manager pada respons yang berhak mereka akses; `created_at` dan `updated_at` employee hanya bagi SDA. Pemeriksaan source terkini menemukan `EmployeeResource`, `AssessmentResource`, dan `DivisionReportResource` konsisten dengan aturan timestamp tersebut.

Detail asesmen Manager tidak menyertakan `family_relations`, hasil test, atau histories. Guard Kadiv tanpa divisi diterapkan pada endpoint employee, assessment, nested assessment data, division list, dan reports yang diperiksa. SDA/Manager tetap melihat seluruh divisi aktif.

Verifikasi regresi terbaru menggunakan PHP 8.3.26, `phpunit.xml`, dan SQLite `:memory:`:

| Target | Hasil |
|---|---|
| `EmployeeApiTest.php` — 3 filter privasi/scope | **PASS — 3 tests / 21 assertions** |
| `AssessmentApiTest.php` — 3 filter akses Manager/Kadiv | **PASS — 3 tests / 23 assertions** |
| `DivisionsReportsDashboardApiTest.php` — 7 filter divisi/laporan | **PASS — 7 tests / 47 assertions** |
| Total | **PASS — 13 tests / 91 assertions** |

Run ini terarah, bukan full suite. Schema dan fixture dibuat hanya di SQLite in-memory oleh test helper; tidak ada koneksi MySQL, perubahan database persisten, migration/seeder persisten, atau akses ke database utama. Tidak ada source yang berubah, sehingga syntax check dan Pint tidak dijalankan. MySQL, API live, browser/E2E, dan production readiness tetap **NOT VERIFIED**.

## 13. Verifikasi regresi workflow dan role — 2 Desember 2026

Run tambahan memakai PHP 8.3.26, `phpunit.xml`, dan SQLite `:memory:` untuk menguji transisi SDA → Kadiv → Manager, larangan penolakan final oleh Kadiv, otorisasi skor, serta pembatasan interview/hasil test:

| Target | Hasil |
|---|---|
| `AssessmentWorkflowApiTest.php` | **PASS — 5 tests / 47 assertions** |
| `AssessmentScoringApiTest.php` | **PASS — 3 tests / 9 assertions** |
| `AssessmentInterviewApiTest.php` | **PASS — 2 tests / 7 assertions** |
| `AssessmentTestApiTest.php` | **PASS — 2 tests / 4 assertions** |
| Total tambahan | **PASS — 12 tests / 67 assertions** |

Isi test dan setup-nya diperiksa sebelum run: schema/fixture dibuat pada SQLite in-memory oleh helper, tidak memakai koneksi MySQL dan tidak menjalankan migration/seeder ke database persisten. Tidak ada source PHP berubah; syntax/Pint tidak relevan pada run ini. Pengujian ini bukan full suite, MySQL, API live, browser/E2E, atau production verification.

## 14. Regresi navigasi notifikasi — 2 Desember 2026

**Masalah yang diverifikasi:** API notifikasi mengembalikan `assessment_id`, tetapi handler tiga role tidak memiliki fallback ketika route eksplisit tidak tersedia. Halaman detail bersama menerima `assessmentId` melalui route state dan mengakses detail melalui endpoint API yang sudah menerapkan otorisasi.

**Perubahan:** Resolver frontend bersama mempertahankan route eksplisit; jika tidak ada dan `assessment_id` valid, tujuan menjadi `/detail-asesmen` dengan state `{ assessmentId }`. Ketiga halaman notifikasi menggunakannya. Tidak ada perubahan backend/API/database.

| Verifikasi | Hasil |
|---|---|
| `node --test src/services/notificationNavigation.test.js` | **PASS — 3 tests** |
| `npm run lint` | **PASS** |
| Frontend production build | **NOT RUN** — URL API resmi belum dikonfirmasi |
| Backend PHP syntax/Pint/PHPUnit | **NOT RUN** — tidak ada file PHP yang berubah |

Tes unit helper memastikan fallback ID, prioritas route eksplisit, dan penolakan ID tidak valid. Ini belum memverifikasi klik browser, response API live, role access pada runtime, atau navigasi saat API gagal.

## 15. Siklus audit frontend/backend — 2 Desember 2026

Pencocokan statis route aktif, service API, dan route backend tidak menemukan ketidaksesuaian URL/method tambahan pada halaman asesmen, karyawan, review, reports, Question Bank, notifikasi, dan password reset yang diperiksa. Halaman Kelola Akun, impor/template Excel, upload lampiran, dan Promosi Manager tetap ditandai belum tersedia sesuai batasan/kebijakan; tidak ada fungsi upload yang ditambahkan.

Tidak ditemukan pada source aplikasi yang diperiksa proses pembuatan notifikasi saat workflow berubah. Keberadaan mekanisme eksternal tidak diperiksa; aturan event dan penerima belum disetujui/terverifikasi sehingga notifikasi otomatis berstatus **NOT VERIFIED / BLOCKED**.

Database utama dan MySQL tidak diakses. `.env`/`.env.testing`, rahasia, grants, migration, seeder, dan konfigurasi deployment tidak dibaca atau diubah. Build deployment, API live, browser/E2E, MySQL migration/concurrency, dan deployment readiness tetap **NOT VERIFIED**; deployment tetap **NOT READY**.

## 16. Implementasi notifikasi workflow

Pembuatan notifikasi ditempatkan setelah perubahan workflow berhasil, tetapi masih di dalam transaksi database yang sama. Hanya tiga alur dengan penerima yang didukung oleh role/divisi/pembuat asesmen yang diimplementasikan: submit SDA ke Kadiv divisi karyawan, persetujuan Kadiv ke Manager aktif, dan permintaan revisi dari Kadiv/Manager ke SDA pembuat yang aktif. Penerima yang tidak aktif, tidak ada, atau tidak memenuhi scope tidak menerima notifikasi; workflow tidak diubah menjadi bergantung pada keberadaan akun penerima.

| Verifikasi | Hasil |
|---|---|
| `AssessmentWorkflowApiTest.php` | **PASS — 36 tests / 309 assertions** |
| `AssessmentWorkflowServiceTest.php` | **PASS — 16 tests / 61 assertions** |
| Total regresi workflow | **PASS — 52 tests / 370 assertions** |
| PHP `-l` pada empat file PHP berubah | **PASS — 4 file tanpa syntax error** |
| Pint `--test` pada empat file berubah | **PASS** — semua file lulus setelah fixture diformat untuk import dan operator. |

Setup yang diperiksa menggunakan `phpunit.xml` dengan SQLite `:memory:` dan test fixture lokal; tidak ada migration atau seeder yang dijalankan. Tidak ada koneksi MySQL, akses database persisten, atau pembacaan `.env`. Tidak ada endpoint/response API, migration, schema aktual, atau frontend yang diubah.

Pada saat bagian ini dicatat, penerima untuk keputusan akhir Manager (`DISETUJUI`/`DITOLAK`) dan penutupan (`SELESAI`) masih **BLOCKED**. Kebijakan dan implementasinya kemudian diperbarui pada bagian 18. Pengujian MySQL, API live, browser/E2E, dan deployment tetap **NOT VERIFIED**; deployment tetap **NOT READY**.

## 17. Regresi rollback pada kegagalan insert notifikasi

Gap pada tes rollback sebelumnya ditutup dengan tes layanan yang mengintersep percobaan INSERT notifikasi kedua. INSERT pertama telah dijalankan di dalam transaksi sebelum exception; setelah rollback, tes memastikan data asesmen (termasuk status dan timestamp), skor, riwayat, audit, dan seluruh notifikasi kembali ke keadaan awal.

| Verifikasi | Hasil |
|---|---|
| Tes baru terarah | **PASS — 1 test / 8 assertions** |
| Tiga kelas regresi API/service/notifikasi | **PASS — 58 tests / 396 assertions** |
| PHP syntax pada file PHP yang berubah | **PASS** |
| Pint `--test` pada file PHP yang berubah | **PASS** |

Perintah PHPUnit memakai `phpunit.xml`: SQLite `:memory:`, tidak mengakses MySQL, dan tidak menjalankan migration/seeder. Intercept dilakukan sebelum driver mengeksekusi INSERT kedua; ini bukan simulasi error constraint/PDO dari MySQL. Tidak ada tes paralel, API live, atau browser/E2E dalam verifikasi ini.

Pada saat verifikasi ini, keputusan penerima notifikasi keputusan akhir Manager dan penutupan masih **BLOCKED**. Persetujuan bisnis dan implementasi setelahnya dicatat pada bagian 18. Integrasi MySQL dan deployment tetap **NOT VERIFIED / NOT READY**.

## 18. Notifikasi keputusan akhir Manager dan penutupan

Kebijakan penerima yang disetujui menetapkan SDA pembuat asesmen sebagai satu-satunya penerima untuk keputusan akhir Manager dan penutupan. Service mengambil identitas pembuat dari `created_by` dan memakai helper yang mensyaratkan role `sda`, ID tersebut, serta akun aktif.

Keputusan final hanya terjadi pada review Manager yang menghasilkan `DISETUJUI` atau `DITOLAK`; notifikasi generik menyebut status aktual tersebut. Penutupan hanya terjadi pada `DISETUJUI` → `SELESAI`; pesan menyebut asesmen telah ditutup. Kedua penulisan berada setelah transisi dalam transaksi workflow. Status/validasi yang ada tetap menentukan boleh tidaknya transisi, dan pengulangan setelah transisi ditolak.

| Verifikasi | Hasil |
|---|---|
| Tes API keputusan Manager approve/reject dan penerima/pesan | **PASS** — termasuk SDA lain, Kadiv, Manager, dan komentar privat tidak menerima/masuk pesan. |
| Tes API close gagal, berhasil, dan duplikasi | **PASS** |
| Tes rollback insert untuk keputusan final dan close | **PASS** — status, review/riwayat/audit, dan notifikasi tidak tertinggal. |
| Tiga kelas workflow/notifikasi | **PASS — 61 tests / 446 assertions** |
| PHP syntax dan Pint `--test` pada tiga file PHP berubah | **PASS** |

Run PHPUnit memakai `phpunit.xml` yang memaksa SQLite `:memory:`. Ini bukan bukti transaksi atau locking MySQL. MySQL, API live, browser/E2E, retry paralel, serta sistem notifikasi eksternal tetap **NOT VERIFIED**. Skema, migration, seeder, frontend, dan kontrak API tidak berubah; deployment tetap **NOT READY**.

## 19. Full-project review — current audit cycle

| Area | Hasil yang diverifikasi |
|---|---|
| Backend API dan database-facing code | Route divisions/reports/indicators/notifications tersedia; test terarah auth, employee, assessment, report/dashboard, scoring, interview/test, indicator, dan Question Bank lulus. Tidak ada akses database selain SQLite in-memory test. |
| Workflow dan otorisasi | Jalur SDA/Kadiv/Manager, scope divisi, skor, dan notifikasi diperiksa statis; bukti tes GAP-11 sebelumnya tetap tercatat di bagian 16–18 dan tidak dijalankan ulang. |
| Frontend dan integrasi | `ProtectedRoute` membatasi halaman berdasarkan role; service API menggunakan endpoint yang ditemukan pada backend. `npm run lint` dan 3 tes Node navigasi notifikasi lulus. Tidak ada browser/live API run. |
| Privasi dan keamanan | Review statis khusus tidak mengonfirmasi kerentanan pada jalur yang ditinjau. Otorisasi runtime tetap harus dibuktikan di environment deployment. |
| Dokumentasi kontrak | Deskripsi pencarian employee/assessment/report pada salinan frontend diselaraskan dengan source; tautan path sesi lokal dihapus. Kedua salinan kontrak kini sama. |
| Kualitas | Syntax **134 file PHP lulus**; tes terarah **151 tests / 1.056 assertions lulus**. Pint `--test` **FAIL** pada 30 file PHP yang sudah ada; tidak dilakukan perubahan format massal. |

Perintah Pint dan tes tidak menjalankan migration/seeder. Dua tes MySQL khusus dikecualikan oleh `phpunit.xml`; MySQL, production build, CORS/session lintas origin, browser/E2E, dan deployment tidak diuji. Kesimpulan tetap **PARTIAL / NOT READY FOR DEPLOYMENT**.

## 20. Deep endpoint authorization — Manager employee history

Audit source mengonfirmasi bahwa detail employee sebelumnya selalu memuat `statusHistories`, sementara resource menyerialisasikannya kepada semua role. `EmployeeController::show()` kini hanya memuat relasi itu untuk SDA/Kadiv, dan `EmployeeResource` membatasi serialisasinya pada kedua role tersebut. Tes SDA/Kadiv memastikan perilaku yang diizinkan tetap tersedia; tes Manager menegaskan field dan alasan riwayat tidak muncul. Kontrak API backend/frontend diperbarui tanpa perubahan endpoint.

| Verifikasi | Hasil |
|---|---|
| `EmployeeApiTest.php` | **PASS — 17 tests / 94 assertions** |
| Seluruh `tests/Feature/Api` | **PASS — 224 tests / 1.574 assertions** |
| PHP syntax dua file berubah | **PASS** |
| Pint `--test` dua file berubah | **PASS** |

Semua tes dijalankan melalui `phpunit.xml` dengan SQLite `:memory:`. Tidak menjalankan MySQL, SQL langsung, migration, atau seeder. Perilaku MySQL, API live, dan deployment tetap **NOT VERIFIED**.
