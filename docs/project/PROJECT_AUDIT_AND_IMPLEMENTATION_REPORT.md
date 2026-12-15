# Laporan Audit dan Implementasi Project

Tanggal pemeriksaan: 30 November 2026

## 1. Ringkasan kondisi project

- Backend: Laravel 13.34.0, PHP CLI 8.3.26.
- Frontend: React 19, Vite 8. Build development berhasil membuat 144 modul.
- PHPUnit default memaksa SQLite `:memory:` dan tidak memakai database utama.
- Database utama `lazismu_assessment` tidak dihubungkan atau diubah selama pemeriksaan ini.
- Tidak ada URL API production resmi yang dikonfirmasi. Build production dan integrasi API live tidak dijalankan.
- Browser dapat merender halaman publik. Request ke backend lokal gagal karena koneksi ditolak; ini bukan bukti bahwa login atau workflow API berhasil.
- Workspace tidak menyediakan metadata Git, sehingga daftar perubahan dibatasi pada file yang diedit dalam pekerjaan ini dan perubahan terkait yang direvalidasi.

## 2. Kekurangan, prioritas, dan status

| ID | Prioritas | Area | Lokasi | Masalah | Dampak | Bukti | Solusi | Status |
|---|---|---|---|---|---|---|---|---|
| AUD-01 | P2 | Frontend | `../lazizmu-frontend/src/pages/Home.jsx:119` | Panel login dan hero mobile memakai `width: 100%` bersama padding dalam model `content-box`, sehingga melewati lebar kontainer. | Halaman login dapat bergulir horizontal pada ponsel. | Sebelum perbaikan, viewport 390 px menghasilkan scrollWidth 406 px dan clientWidth 375 px. Setelah perbaikan, tidak ada overflow pada 320, 375, 390, 600, 768, atau 1280 px. | Tambahkan `box-sizing: border-box` pada kedua panel di breakpoint mobile. | FIXED |
| AUD-02 | P2 | Frontend/Backend | `../lazizmu-frontend/src/pages/sda/FormPenilaian.jsx:420`; `../lazizmu-frontend/src/pages/sda/FormulirAsesmen.jsx:533`; `../lazismu-backend/routes/api.php` | Bagian lampiran dan catatan SDA tampil sebagai input, tetapi hanya berupa draft lokal. Penyimpanan form sengaja ditolak jika lampiran atau catatan diisi; backend belum memiliki endpoint penyimpanan lampiran. | Pengguna tidak dapat menyimpan lampiran/catatan dengan asesmen dan dapat salah mengira file sudah terunggah. | Handler hanya menyimpan metadata berkas pada state browser; validasi form menolak penyimpanan. Route API tidak menyediakan endpoint upload. | UI sekarang menyebut draft lokal dan tidak lagi mengiklankan format/batas ukuran yang tidak divalidasi. Fitur penyimpanan backend menunggu keputusan format/ukuran, hak akses unduh, retensi, serta lokasi penyimpanan. | BLOCKED |
| AUD-03 | P1 | Database/QA | `../lazismu-backend/phpunit.mysql.xml`; `../lazismu-backend/phpunit.question-bank.mysql.xml` | Belum ada bukti target MySQL disposable yang kosong dengan izin DDL sesuai untuk menguji migration penuh dan konkurensi. | Kompatibilitas MySQL, rollback dari kondisi kosong, dan perilaku row lock belum terbukti. | Suite default memakai SQLite in-memory. Catatan pengujian terdahulu menyebut database testing yang tersedia tidak kosong dan akun tes tidak memiliki izin cleanup; tiga fixture lama tidak dihapus. Tes constraint Question Bank yang pernah lulus pada database existing bukan pengganti tes migration dari database kosong. | Sediakan database disposable terpisah, kosong, dan dengan grants CREATE/ALTER/INDEX/DROP yang telah diverifikasi. Jangan gunakan database utama atau akun lain sebagai jalan pintas. | BLOCKED |
| AUD-04 | P1 | Integrasi/QA | `../lazizmu-frontend/src/auth/AuthContext.jsx`; `../lazizmu-frontend/src/services/api.js` | Integrasi browser dengan backend tidak dapat diuji karena backend lokal tidak merespons. | Login, session, API per-role, dan alur end-to-end tidak terverifikasi melalui HTTP nyata. | Browser melaporkan `ERR_CONNECTION_REFUSED` pada request `/api/user`; form login tidak disubmit dan backend gagal sebelum memberi respons. | Jalankan backend hanya setelah target DB testing yang aman dipastikan, lalu uji login dan workflow memakai fixture khusus test. | BLOCKED |
| AUD-05 | P1 | Production | `../lazizmu-frontend/vite.config.js` | Build production mensyaratkan `VITE_API_BASE_URL`; URL resmi production belum dikonfirmasi. | Tidak dapat membuktikan konfigurasi bundle, CORS, dan Sanctum untuk production. | Konfigurasi Vite melempar error jika variabel tidak tersedia. Build yang dijalankan hanya mode development. | Berikan URL API resmi dan origin frontend production; gunakan sebagai environment sementara saat build tanpa mengubah file `.env`. | BLOCKED |
| AUD-06 | P3 | QA | `../lazizmu-frontend/package.json` | Frontend tidak memiliki test runner otomatis; validasi responsive dilakukan melalui browser, bukan suite yang dapat diulang oleh CI. | Regression UI dapat kembali tanpa terdeteksi otomatis. | Script yang tersedia hanya `dev`, `build`, `lint`, dan `preview`; tidak ditemukan Playwright/Vitest/Testing Library pada dependency langsung. | Pertimbangkan test browser otomatis saat strategi tooling dan dependency disetujui. | NOT VERIFIED |

Tidak ada bug P0 yang terkonfirmasi pada pemeriksaan ini. Tidak ditemukan bukti untuk mengubah hak akses atau aturan bisnis.

## 3. Pemeriksaan keamanan dan alur

- Route bisnis yang memerlukan autentikasi berada di dalam `auth:sanctum`; login, forgot-password, dan reset-password merupakan route publik yang dibatasi throttle. Middleware role/active diterapkan pada endpoint sesuai modul. Controller/service asesmen membatasi data Kadiv berdasarkan divisi karyawan; SDA memiliki akses lintas divisi sesuai pola implementasi saat ini; Manager menangani review lintas divisi dan keputusan final.
- `AssessmentWorkflowService` memeriksa role, divisi, status transisi, dan melakukan perubahan dalam transaksi serta menyimpan riwayat/audit. Pengujian workflow API yang sudah ada mencakup akses Kadiv lintas divisi, aksi yang tidak diizinkan, transisi status, dan keputusan Manager.
- `AssessmentAnswer` membatasi mass assignment ke `snapshot_id`, `response_type`, `score_value`, dan `text_value`. Service jawaban memeriksa bahwa snapshot termasuk asesmen dan tipe/nilai sesuai snapshot.
- Pengujian reset password membuktikan cookie sesi stateful lama ditolak setelah password diubah. Kandidat temuan terdahulu tidak terbukti sebagai kerentanan aktif; controller tidak diubah.
- Question Bank menggunakan pemeriksaan SDA aktif, transaksi/locking untuk konfigurasi, validasi publikasi, dan snapshot pada asesmen. Uji konkurensi MySQL untuk publikasi belum dijalankan.
- Tidak ada upload handler backend yang ditemukan pada route API. File yang dipilih pada form asesmen tidak dikirim ke server.
- Hasil pemeriksaan kode dan SQLite bukan jaminan keamanan production. Matriks endpoint penuh dan otorisasi dengan backend/MySQL live belum dapat diverifikasi.

## 4. File yang diubah

| File | Perubahan |
|---|---|
| `../lazizmu-frontend/src/pages/Home.jsx` | Membatasi panel hero/login pada lebar kontainer di breakpoint mobile. |
| `../lazizmu-frontend/src/pages/sda/FormPenilaian.jsx` | Menjelaskan bahwa lampiran hanya draft lokal dan belum dapat disimpan ke backend. |
| `../lazizmu-frontend/src/pages/sda/FormulirAsesmen.jsx` | Penjelasan draft lokal yang konsisten dengan form penilaian. |
| `../lazismu-backend/tests/Feature/ApiAuthenticationTest.php` | Tes stateful session setelah reset password ditambahkan pada langkah sebelumnya dan divalidasi ulang dalam suite ini. |
| `PROJECT_AUDIT_AND_IMPLEMENTATION_REPORT.md` | Laporan ini. |

Perbaikan terdahulu yang diverifikasi ulang tetapi tidak diubah pada langkah ini: lock urutan kode asesmen lintas jenis, angka antrean Manager dari total paginator, lazy loading, pemisahan chunk XLSX, dan optimasi aset gambar.

## 5. Pengujian

| Pengujian | Hasil |
|---|---|
| PHPUnit default | PASS — 321 tes, 2.053 assertions; konfigurasi memakai SQLite `:memory:`. |
| Feature tests API | PASS — 210 tes, 1.422 assertions. |
| PHP syntax (`app`, `routes`, `database`, `tests`) | PASS — 147 file, 0 syntax failure. |
| Laravel Pint pada file tes yang diubah | PASS. Tidak dilakukan format massal. |
| ESLint | PASS. |
| Frontend development build | PASS — 144 modul; build production tidak dijalankan. |
| Browser responsive smoke test | PASS — halaman publik dirender dan tidak ada horizontal overflow pada 320, 375, 390, 600, 768, dan 1280 px. |
| Browser/API end-to-end | BLOCKED — backend lokal menolak koneksi; tidak menguji autentikasi atau workflow live. |
| MySQL migration/constraint/concurrency | BLOCKED — target disposable kosong dan izin yang sesuai belum diverifikasi. |
| Question Bank CHECK constraint (pemeriksaan terdahulu) | PASS sebelumnya pada database testing existing; tidak dijalankan ulang dan bukan bukti full migration dari database kosong. |
| Build production | BLOCKED — URL API production resmi belum tersedia. |

Suite PHPUnit default mengecualikan tes MySQL khusus. Tes MySQL tidak dijalankan pada database utama maupun database testing yang belum terbukti disposable.

## 6. Status area

| Area | Status | Keterangan |
|---|---|---|
| Backend | WARNING | Suite SQLite, syntax, dan Pint lulus; MySQL serta API live belum terverifikasi. |
| Security | WARNING | Tidak ada celah baru yang terbukti pada bagian yang diperiksa; bukan sertifikasi keamanan production. |
| Workflow | WARNING | Tes workflow API lulus di SQLite; konkurensi MySQL dan E2E live belum dijalankan. |
| Question Bank | WARNING | Suite default lulus; publikasi/locking MySQL belum diuji pada database disposable. |
| Database | BLOCKED | Database utama tidak disentuh; database disposable kosong dengan grants yang tepat belum tersedia/terverifikasi. |
| Frontend | PASS | ESLint, development build, dan responsive smoke check lulus. |
| Integration | BLOCKED | Backend lokal tidak merespons; autentikasi dan integrasi API live belum terbukti. |
| Testing | WARNING | Tes lokal lulus; tes MySQL dan frontend browser otomatis tidak tersedia. |
| Production readiness | NOT READY | URL API production, konfigurasi production, dan verifikasi MySQL/E2E masih diperlukan. |

## 7. Pekerjaan dan prasyarat yang tersisa

1. Konfirmasi kebutuhan lampiran/catatan SDA, format dan batas file, siapa yang boleh melihat/mengunduh, retensi, serta storage. Setelah disetujui, rancang endpoint dan penyimpanan privat dengan validasi server-side.
2. Sediakan MySQL disposable kosong, terpisah, dan grants DDL yang diverifikasi; jalankan migration penuh, pemeriksaan constraint/FK/index, rollback aman, konkurensi kode asesmen, dan publikasi Question Bank.
3. Sediakan backend yang terhubung hanya ke database testing, lalu jalankan browser/API workflow SDA → Kadiv → Manager menggunakan fixture testing.
4. Sediakan URL API dan origin frontend production resmi; verifikasi CORS, Sanctum stateful domains, HTTPS/cookie, storage, queue, cache, dan session sebelum production build/deploy.
5. Pertimbangkan penambahan browser test runner setelah strategi dependency disepakati agar pemeriksaan responsive dapat dijalankan otomatis pada CI.

Database utama, `.env`, kredensial, dependency, dan konfigurasi production tidak diubah. Tidak ada migration, seeder, atau deployment yang dijalankan.

## 8. Addendum audit integrasi dan workflow — 30 November 2026

Pemeriksaan ini melanjutkan laporan sebelumnya. Route diverifikasi melalui `php artisan route:list --path=api --json` dan dibandingkan dengan `routes/api.php`, service API, caller React, controller, serta feature tests. Tidak ada `.env` yang dibaca atau diubah. API live tidak diuji karena port lokal 8000, 4173, dan 5179 tidak memiliki listener.

### Temuan baru

| ID | Prioritas | Area | Lokasi | Masalah dan bukti | Dampak | Solusi | Status |
|---|---|---|---|---|---|---|---|
| INT-01 | P2 | Integrasi/Workflow | `../lazismu-backend/routes/api.php:144`; `../lazismu-backend/app/Services/Assessment/AssessmentWorkflowService.php:287`; `../lazizmu-frontend/src/services/api.js:406`; `../lazizmu-frontend/src/pages/manager/RiwayatArsipManager.jsx:35` | Sebelumnya backend menyediakan aksi Manager `POST /assessments/{id}/complete` untuk transisi `DISETUJUI` → `SELESAI`, tetapi React tidak memiliki pemanggilnya. Pengguna memilih aksi penutupan eksplisit di Riwayat/Arsip Manager. Kini ada tombol yang hanya tampil untuk asesmen `DISETUJUI`, meminta konfirmasi, memanggil route tersebut, menampilkan error, dan memuat ulang daftar. | Sebelum perubahan, Manager tidak dapat menutup asesmen melalui UI. | Implementasi `approvalService.complete` dan tombol eksplisit di Riwayat/Arsip Manager. | FIXED — build/lint dan feature test backend lulus; live UI/API NOT VERIFIED |
| INT-02 | P2 | Security/Data Governance | `../lazismu-backend/app/Http/Resources/Api/EmployeeResource.php:27`; `../lazismu-backend/routes/api.php:82` | Resource employee mengembalikan nomor telepon, email, pendidikan, gender, catatan, dan riwayat status kepada role yang boleh membaca employee. Kadiv dibatasi ke divisinya; SDA dan Manager membaca lintas divisi. Tidak ditemukan matriks klasifikasi/need-to-know yang menetapkan apakah semua field ini memang boleh dilihat semua role tersebut. | Potensi paparan data pribadi bila kebijakan akses lapangan lebih ketat daripada akses record yang berlaku sekarang; belum terbukti sebagai pelanggaran otorisasi. | Konfirmasi field yang boleh dilihat tiap role, lalu minimalkan Resource per role bila diperlukan. | BLOCKED |
| INT-03 | P3 | Integrasi | `../lazizmu-frontend/src/services/api.js:158`; `../lazizmu-frontend/src/services/api.js:346` | `assessmentService.update()` membentuk `PUT /assessments/{id}` dan `reportService.get()` membentuk `GET /reports/{id}`, tetapi kedua route tidak terdaftar. Pencarian caller frontend tidak menemukan pemakaian keduanya; `assessmentService.update` juga diberi komentar kompatibilitas kode lama. | Tidak ada kegagalan pada alur aktif yang teramati. Jika dipakai di kemudian hari, request akan berakhir 404/405. | Jangan tambahkan endpoint tanpa kebutuhan. Hapus helper atau implementasikan endpoint hanya saat ada caller/fitur yang disetujui. | OPEN — tidak aktif |

Tidak ditemukan bug baru P0/P1 yang dapat dibuktikan dari pemeriksaan ini. Perbedaan status `DISETUJUI` dan `SELESAI` kini tetap dipertahankan: approve adalah keputusan, sementara penutupan administratif merupakan aksi Manager terpisah yang memerlukan konfirmasi. Halaman Kelola Akun secara eksplisit menonaktifkan provisioning karena backend belum memiliki endpoint dan kebijakan pemberian akses belum ditetapkan. Upload/lampiran tetap draft lokal sesuai AUD-02 sebelumnya.

### Matriks endpoint API terdaftar

Semua status di bawah adalah verifikasi statis atas route dan caller, bukan bukti request HTTP live. `Sanctum` berarti route memerlukan sesi/token Sanctum; `aktif` berarti middleware akun aktif juga diterapkan.

| Endpoint | Method | Auth | Role | Frontend caller | Status |
|---|---|---|---|---|---|
| `/sanctum/csrf-cookie` | GET | Cookie CSRF Sanctum | Publik | `requestCsrfCookie()` sebelum login | Terpetakan; live NOT VERIFIED |
| `/api/login` | POST | Publik, throttle | Publik | `AuthContext.login` → `authService.login` | Terpetakan; live NOT VERIFIED |
| `/api/forgot-password` | POST | Publik, throttle | Publik | `LupaPassword` → `passwordService.requestReset` | Terpetakan; live NOT VERIFIED |
| `/api/reset-password` | POST | Publik, throttle | Publik | `ResetPassword` → `passwordService.reset` | Terpetakan; live NOT VERIFIED |
| `/api/user` | GET | Sanctum, aktif | SDA/Kadiv/Manager | `AuthContext.refreshSession/login` → `authService.me` | Terpetakan; live NOT VERIFIED |
| `/api/me` | GET | Sanctum, aktif | SDA/Kadiv/Manager | Tidak dipanggil; alias `/api/user` | Terdaftar, tidak dipakai |
| `/api/logout` | POST | Sanctum | Semua pengguna terautentikasi | `AuthContext.logout`, dipanggil `NavbarHeader` | Terpetakan; kegagalan ditampilkan dan navigasi ke login |
| `/api/notifications` | GET | Sanctum, aktif | SDA/Kadiv/Manager | Halaman notifikasi → `notificationService.list` | Terpetakan; live NOT VERIFIED |
| `/api/notifications/{notification}/read` | PATCH | Sanctum, aktif | SDA/Kadiv/Manager | Halaman notifikasi → `notificationService.markAsRead` | Terpetakan; live NOT VERIFIED |
| `/api/assessment-types` | GET | Sanctum, aktif | SDA | `usePublishedQuestionBank` → `assessmentTypeService.list` | Terpetakan; live NOT VERIFIED |
| `/api/divisions` | GET | Sanctum, aktif | SDA/Kadiv/Manager | `DataKaryawan` → `divisionService.list` | Terpetakan; live NOT VERIFIED |
| `/api/reports` | GET | Sanctum, aktif | SDA/Kadiv/Manager | Halaman laporan/dashboard → `reportService.list/listAll` | Filter report memakai `assessment_type_code`; Kadiv dibatasi divisi; live NOT VERIFIED |
| `/api/manager/dashboard-summary` | GET | Sanctum, aktif | Manager | Dashboard/Review Manager → `managerDashboardService.summary` | Terpetakan; live NOT VERIFIED |
| `/api/indicators` | GET, POST | Sanctum, aktif | SDA | `IndikatorPenilaian`, form asesmen, `QuestionBankManagement` | Terpetakan; live NOT VERIFIED |
| `/api/indicators/{indicator}` | PUT, DELETE | Sanctum, aktif | SDA | `IndikatorPenilaian` → `indicatorService.update/remove` | Terpetakan; live NOT VERIFIED |
| `/api/question-bank/questions` | GET, POST | Sanctum, aktif | SDA | `QuestionBankManagement` | Terpetakan; live NOT VERIFIED |
| `/api/question-bank/questions/{question}` | GET | Sanctum, aktif | SDA | Tidak ada caller langsung pada alur yang ditemukan | Terdaftar, caller tidak ditemukan |
| `/api/question-bank/questions/{question}/versions` | GET, POST | Sanctum, aktif | SDA | `QuestionBankManagement` → `listVersions/createVersion` | Terpetakan; live NOT VERIFIED |
| `/api/question-bank/questions/{question}/archive` | POST | Sanctum, aktif | SDA | `QuestionBankManagement` → `archiveQuestion` | Terpetakan; live NOT VERIFIED |
| `/api/question-bank/questions/{question}/restore` | POST | Sanctum, aktif | SDA | `QuestionBankManagement` → `restoreQuestion` | Terpetakan; live NOT VERIFIED |
| `/api/question-bank/configurations` | GET, POST | Sanctum, aktif | SDA | `QuestionBankManagement` | Terpetakan; live NOT VERIFIED |
| `/api/question-bank/configurations/published` | GET | Sanctum, aktif | SDA | `usePublishedQuestionBank` → `getPublishedConfiguration` | Terpetakan; live NOT VERIFIED |
| `/api/question-bank/configurations/{configuration}` | GET | Sanctum, aktif | SDA | `QuestionBankManagement` → `getConfiguration` | Terpetakan; live NOT VERIFIED |
| `/api/question-bank/configurations/{configuration}/items` | POST | Sanctum, aktif | SDA | `QuestionBankManagement` → `addConfigurationItem` | Terpetakan; live NOT VERIFIED |
| `/api/question-bank/configurations/{configuration}/items/order` | PUT | Sanctum, aktif | SDA | `QuestionBankManagement` → `reorderConfigurationItems` | Terpetakan; live NOT VERIFIED |
| `/api/question-bank/configurations/{configuration}/items/{item}` | PATCH, DELETE | Sanctum, aktif | SDA | `QuestionBankManagement` → update/remove item | Terpetakan; live NOT VERIFIED |
| `/api/question-bank/configurations/{configuration}/publish` | POST | Sanctum, aktif | SDA | `QuestionBankManagement` → `publishConfiguration` | Terpetakan; live NOT VERIFIED |
| `/api/employees` | GET | Sanctum, aktif | SDA/Kadiv/Manager | `DataKaryawan`, dashboard SDA → `employeeService.list` | Terpetakan; query divisi Kadiv dibatasi |
| `/api/employees` | POST | Sanctum, aktif | SDA | `DataKaryawan` → `employeeService.create` | Terpetakan; live NOT VERIFIED |
| `/api/employees/{employee}` | GET | Sanctum, aktif | SDA/Kadiv/Manager | Tidak ada pemanggil detail API langsung yang ditemukan | Terdaftar, caller tidak ditemukan; Kadiv scope diuji |
| `/api/employees/{employee}` | PUT, PATCH | Sanctum, aktif | SDA | `DataKaryawan` → `employeeService.update` (PUT) | Terpetakan; live NOT VERIFIED |
| `/api/employees/{employee}` | DELETE | Sanctum, aktif | SDA | Tidak dipanggil UI; controller mengembalikan 409 untuk mempertahankan histori | Terdaftar, nonaktif secara desain |
| `/api/assessments` | GET | Sanctum, aktif | SDA/Kadiv/Manager | Dashboard, daftar, riwayat → `assessmentService.list` | Terpetakan; filter dan paginator digunakan |
| `/api/assessments` | POST | Sanctum, aktif | SDA | Form asesmen → `assessmentService.create` | Terpetakan; live NOT VERIFIED |
| `/api/assessments/{assessment}` | GET | Sanctum, aktif | SDA/Kadiv/Manager | Tidak ditemukan pemanggil langsung `assessmentService.get()`; halaman detail memakai data navigasi/list | Terdaftar, caller tidak ditemukan; scope Kadiv diuji |
| `/api/assessments/{assessment}` | DELETE | Sanctum, aktif | SDA | Tidak dipanggil UI; controller mengembalikan 409 untuk mempertahankan histori | Terdaftar, nonaktif secara desain |
| `/api/assessments/{assessment}/questionnaire` | GET | Sanctum, aktif | SDA/Kadiv/Manager | `AssessmentQuestionnairePanel` dan form → `getQuestionnaire` | Terpetakan; scope diuji |
| `/api/assessments/{assessment}/question-answers` | PATCH | Sanctum, aktif | SDA | `AssessmentQuestionnairePanel` → `saveQuestionAnswers` | Terpetakan; validasi snapshot diuji |
| `/api/assessments/{assessment}/scores` | GET, POST | Sanctum, aktif | GET: SDA/Kadiv/Manager; POST: SDA | Form asesmen → `getScores/saveScore` | Terpetakan; validasi skor diuji |
| `/api/assessments/{assessment}/scores/{score}` | PATCH | Sanctum, aktif | SDA | Form asesmen → `updateScore` | Terpetakan; otorisasi/status diuji |
| `/api/assessments/{assessment}/attendance` | GET | Sanctum, aktif | SDA/Kadiv/Manager | Form asesmen → `getAttendance` | Terpetakan; akses divisi diuji |
| `/api/assessments/{assessment}/attendance` | PUT, PATCH | Sanctum, aktif | SDA | Form memakai PUT `saveAttendance`; helper PATCH tidak ditemukan dipakai | PUT terpetakan; PATCH tidak dipakai UI |
| `/api/assessments/{assessment}/interview` | GET | Sanctum, aktif | SDA/Kadiv/Manager | Form asesmen → `getInterview` | Terpetakan; akses divisi diuji |
| `/api/assessments/{assessment}/interview` | PUT, PATCH | Sanctum, aktif | SDA | Form memakai PATCH `saveInterview` | Terpetakan; akses tulis diuji |
| `/api/assessments/{assessment}/test` | GET | Sanctum, aktif | SDA/Kadiv/Manager | Form asesmen → `getTest` | Terpetakan; akses divisi diuji |
| `/api/assessments/{assessment}/test` | PUT, PATCH | Sanctum, aktif | SDA | Form memakai PATCH `saveTest` | Terpetakan; akses tulis diuji |
| `/api/assessments/{assessment}/submit` | POST | Sanctum, aktif | SDA | Form asesmen → `assessmentService.submit` | Terpetakan; transisi diuji |
| `/api/assessments/{assessment}/kadiv-review` | POST | Sanctum, aktif | Kadiv | `DashboardKadiv` → `approvalService.kadivReview` | Terpetakan; akses lintas divisi diuji |
| `/api/assessments/{assessment}/manager-review` | POST | Sanctum, aktif | Manager | Helper `approvalService.managerReview`; tidak ditemukan pemanggil komponen | Terdaftar, tidak dipakai UI |
| `/api/assessments/{assessment}/request-revision` | POST | Sanctum, aktif | Kadiv/Manager | Dashboard Kadiv dan halaman persetujuan Manager | Terpetakan; transisi diuji |
| `/api/assessments/{assessment}/reject` | POST | Sanctum, aktif | Manager | Halaman persetujuan Manager → `approvalService.reject` | Terpetakan; transisi diuji |
| `/api/assessments/{assessment}/approve` | POST | Sanctum, aktif | Kadiv/Manager | Dashboard Kadiv dan halaman persetujuan Manager → `approvalService.approve` | Terpetakan; transisi diuji |
| `/api/assessments/{assessment}/complete` | POST | Sanctum, aktif | Manager | Riwayat/Arsip Manager → `approvalService.complete` setelah konfirmasi pengguna | Caller ditambahkan; feature test API PASS; live NOT VERIFIED |
| `/api/test/sda`, `/api/test/kadiv`, `/api/test/manager` | GET | Sanctum | Role sesuai nama route | Tidak ditemukan pemanggil UI | Terdaftar, tidak dipakai |

Route `DELETE` employee/assessment di atas sengaja menolak penghapusan dengan 409; bukan API delete yang berhasil. Tidak ditemukan route upload/download file atau route provisioning pengguna. Frontend halaman Kelola Akun menyatakan provisioning belum tersedia. Pemeriksaan route juga menemukan helper frontend tanpa route untuk `PUT /api/assessments/{id}` dan `GET /api/reports/{id}`; keduanya tidak memiliki caller aktif, jadi tidak menyebabkan kegagalan integrasi yang teramati.

### Otorisasi, format respons, dan penanganan error

- Route bisnis berada di bawah `auth:sanctum`; endpoint khusus memakai `active` dan `role`. Scope record juga diterapkan di controller/service, bukan hanya pada middleware. Feature tests mencakup ID asesmen, skor, attendance, interview, dan review Kadiv lintas divisi serta query laporan/employee. SDA/Manager memperoleh cakupan lintas divisi sesuai implementasi sekarang.
- Report pages mengirim `assessment_type_code`, yang diterima `ReportController`; assessment pages mengirim `assessment_type`, yang diterima `IndexAssessmentRequest`. Paginator memakai `data` dan `meta`; `useApiList` membaca keduanya dan `reportService.listAll` memeriksa nomor halaman/metadata sebelum melanjutkan export.
- Frontend meminta cookie CSRF sebelum login, mengirim `withCredentials`/XSRF, lalu memeriksa `/api/user`. Backend mengaktifkan `statefulApi()`. Logout membersihkan state lokal dan menampilkan peringatan jika request server gagal. Pola ini cocok secara statis, tetapi cookie/CORS/session live belum diuji.
- Error handler frontend memiliki pesan khusus untuk 401 dan 422; untuk 403/404/500 ia memakai pesan JSON server atau fallback. Tidak ditemukan bukti kebocoran exception dari controller yang diperiksa, tetapi status HTTP live belum diverifikasi.
- Belum ada route manajemen akun atau upload/download. Kebutuhan role untuk field data pribadi, provisioning akun, dan storage lampiran tetap menunggu keputusan kebijakan.

## 9. Verifikasi aktual addendum

| Pemeriksaan | Hasil |
|---|---|
| `php artisan route:list --path=api --json` | PASS — route terdaftar berhasil diinventarisasi; tidak memerlukan request atau perubahan database. |
| PHPUnit default | PASS — 321 tests, 2.053 assertions; `phpunit.xml` memaksa SQLite `:memory:` dan mengecualikan tes MySQL. |
| Feature test Manager close | PASS — 1 test, 13 assertions untuk memastikan hanya Manager menutup asesmen yang `DISETUJUI`. |
| PHP syntax (`app`, `routes`, `database`, `tests`) | PASS — 147 file, 0 syntax failure. |
| ESLint setelah perubahan UI | PASS — `npm run lint`. |
| Frontend development build setelah perubahan UI | PASS — `npm run build -- --mode development`, 144 modul. |
| Regression test UI otomatis | NOT VERIFIED — frontend belum memiliki test runner; validasi baru mencakup lint/build dan kontrak route yang diuji backend. |
| Default `npm run build` | BLOCKED — mode production memerlukan `VITE_API_BASE_URL`; URL production resmi belum diberikan. Tidak diisi dengan URL rekaan. |
| Laravel Pint `--test` | WARNING — menemukan 31 file yang perlu formatter pada cakupan project; tidak ada file PHP yang diubah pada addendum ini, jadi tidak dilakukan format massal. Tanpa metadata Git, status terhadap baseline lama tidak dapat dibedakan. |
| HTTP API/browser live | BLOCKED — port lokal 8000 tidak listening; tidak ada request autentikasi/penulisan yang dicoba. Port frontend 4173 dan 5179 juga tidak listening. |
| MySQL, constraint, migration, concurrency | BLOCKED — database utama tetap tidak diakses; database disposable kosong belum diverifikasi. |
| Production readiness | NOT READY — endpoint completion UI/policy data pribadi perlu keputusan; API/MySQL live dan URL production belum diverifikasi. |

Addendum menambahkan pemanggil API dan aksi UI Manager pada `../lazizmu-frontend/src/services/api.js` dan `../lazizmu-frontend/src/pages/manager/RiwayatArsipManager.jsx`, serta memperbarui laporan ini. Tidak ada perubahan backend PHP, dependency, `.env`, konfigurasi production, database, atau fixture. Development build menulis artefak hasil build ke `../lazizmu-frontend/dist`; karena workspace tidak memiliki metadata Git, perubahan relatif terhadap artefak yang mungkin sudah ada tidak dapat ditentukan. Tidak ada migration, seeder, SQL write, deployment, atau operasi penghapusan yang dijalankan.

### Keputusan dan langkah berikutnya

1. Verifikasi aksi tutup eksplisit melalui UI dan API live setelah backend tersedia pada database testing yang aman; regression test UI otomatis belum tersedia.
2. Tentukan matriks field employee per role untuk nomor telepon, email, pendidikan, gender, catatan, dan riwayat status.
3. Pertahankan endpoint provisioning akun dan lampiran dalam status blocked sampai kebijakan akses/kredensial serta storage/retensi disetujui.
4. Setelah target database testing disposable aman dan URL API resmi tersedia, uji Sanctum, CORS, login/logout/reset, dan seluruh workflow melalui HTTP nyata. Jalankan pengujian MySQL hanya terhadap database disposable yang telah diverifikasi.
