# Next Implementation Gap Analysis — Lazismu Assessment

## Ringkasan

Backend adalah Laravel 13.34.0 dengan PHP CLI 8.3.26 dan Sanctum; frontend memakai React 19 dan Vite 8. Fokus pemeriksaan adalah route/auth, alur asesmen dan review, resource privasi, laporan/dashboard, pemanggil API utama, konfigurasi test, dan perbedaan SQL baseline dengan migration Laravel. Beban yang diasumsikan adalah beberapa pengguna SDA, Kadiv, dan Manager yang memakai API secara bersamaan; belum ada target concurrency resmi.

Tidak ada kerentanan otorisasi yang dapat dikonfirmasi pada source yang diperiksa. Regression suite terisolasi lulus. Ini bukan bukti MySQL, API live, browser, atau kesiapan production.

## Temuan terverifikasi

### GAP-01 — SQL baseline saja belum mencukupi skema yang dipakai backend

- **Prioritas:** P1
- **Status:** VERIFIED — ketidakcocokan ada pada file skema/migration; state database aktif tidak diperiksa.
- **Lokasi:** `lazismu-backend/lazismu_assessment_revised.sql:33-596`; `lazismu-backend/database/migrations/2026_10_05_130000_add_business_trip_days_to_assessment_attendance.php:11-16`; enam migration Question Bank `2026_11_19_000001`–`000006`; `lazismu-backend/app/Services/Assessment/AssessmentService.php:34-70,243-264`.
- **Bukti:** SQL final mendefinisikan 19 tabel inti, tetapi tidak mendefinisikan enam tabel Question Bank dan tidak memiliki kolom `business_trip_days`. Migration Laravel untuk keenam tabel dan kolom tersebut ada. `AssessmentService::create()` memerlukan konfigurasi Question Bank yang published; attendance juga membaca/menyimpan `business_trip_days`.
- **Dampak:** Mengimpor SQL final saja tanpa migration lanjutan membuat alur create assessment dan attendance tidak cocok dengan source backend.
- **Verifikasi/reproduksi aman:** Bandingkan `CREATE TABLE` dan kolom di SQL dengan migration serta service. Jangan menguji lewat database utama; impor baseline ke MySQL disposable dahulu.
- **Solusi:** Jadikan SQL final baseline skema inti, lalu evaluasi dan terapkan hanya migration yang memang pending pada database disposable. Jangan menjalankan baseline ulang atau membuat migration duplikat untuk 19 tabel inti.
- **Risiko perubahan:** Migration Question Bank memakai constraint/foreign key dan DDL khusus MySQL; urutan dan kompatibilitas perlu diuji pada MySQL sebelum dipertimbangkan untuk deployment.
- **Test yang diperlukan:** Import SQL final ke database disposable kosong, jalankan migration pending secara terkontrol, lalu uji struktur, foreign key, check constraint, create assessment, dan attendance.

### GAP-02 — Kompatibilitas migration dan lock MySQL belum dibuktikan

- **Prioritas:** P1
- **Status:** PARTIALLY VERIFIED / NOT VERIFIED
- **Lokasi:** `lazismu-backend/phpunit.xml:7-31`; `lazismu-backend/database/migrations/2026_11_19_000001`–`2026_11_22_000001`; `lazismu-backend/app/Services/Assessment/AssessmentServiceSupport.php:55-89`; `lazismu-backend/app/Services/Assessment/AssessmentService.php:43-58,86-105`.
- **Bukti:** PHPUnit default memaksa SQLite `:memory:` dan mengecualikan `MySqlPasswordResetConcurrencyTest` serta `MySqlQuestionBankCheckConstraintTest`. Riwayat sesi sebelumnya melaporkan 5 tes MySQL Question Bank / 111 assertions PASS dan siklus koreksi constraint pada `lazismu_question_bank_testing`; hasil terbatas itu tidak membuktikan kompatibilitas seluruh migration terkini. Preflight read-only berikutnya mengonfirmasi dua target test dan hak aksesnya; suite MySQL tetap tidak dijalankan. `lazismu_assessment_testing` sudah berisi 22 tabel dan data, sedangkan `lazismu_question_bank_testing` berisi 14 tabel dan hanya tabel `migrations` yang berisi baris. Sembilan CHECK constraint Question Bank yang diperiksa enforced. Create assessment memeriksa duplikasi dalam transaksi dan mengunci row sequence; test duplikasi yang ada bersifat berurutan, bukan concurrency MySQL.
- **Dampak:** Perilaku DDL MySQL, composite foreign key/CHECK, row locking, dan retry serentak belum dibuktikan pada engine target.
- **Verifikasi/reproduksi aman:** Jalankan MySQL-specific tests hanya setelah target testing kosong, disposable, dan grants-nya diverifikasi. Jangan gunakan `lazismu_assessment` atau database testing yang belum terbukti aman.
- **Solusi:** Sediakan MySQL disposable khusus, verifikasi identitas/izin sebelum test, lalu jalankan migration dan test concurrency yang relevan.
- **Risiko perubahan:** Test MySQL dapat membuat atau mengubah tabel di target yang dipilih; salah target berisiko merusak data.
- **Test yang diperlukan:** Migration dari baseline kosong, constraint/FK, dan dua request create paralel dengan tuple employee/type/period yang sama; pastikan hanya satu asesmen tercatat.

### GAP-03 — Lampiran dan catatan rekomendasi masih berupa draft browser

- **Prioritas:** P2
- **Status:** BLOCKED — Menunggu Persetujuan Kebijakan Penyimpanan.
- **Lokasi:** `lazizmu-frontend/src/pages/sda/FormPenilaian.jsx:422,1026-1047`; `lazizmu-frontend/src/pages/sda/FormulirAsesmen.jsx:532-535,994-1019`; `lazismu-backend/routes/api.php`.
- **Bukti:** UI menyatakan file hanya draft lokal dan tidak tersimpan di server; submit menolak saat lampiran/catatan yang belum didukung diisi. Route upload/persistensi backend tidak ditemukan pada pemeriksaan source. Skema SQL final sudah memiliki tabel legacy `assessment_files` dan source memiliki model `AssessmentFile`; keberadaan metadata legacy ini bukan bukti fitur upload aktif.
- **Dampak:** SDA belum dapat menyimpan dokumen atau catatan tersebut bersama assessment; pesan UI mengurangi risiko salah mengira upload berhasil.
- **Verifikasi/reproduksi:** Pilih file atau isi catatan pada kedua form; tidak ada request upload yang terdaftar dan validasi memberi pesan agar bagian tersebut dikosongkan.
- **Keputusan dan solusi:** Pertahankan status **BLOCKED — Menunggu Persetujuan Kebijakan Penyimpanan** dan draft lokal. Batas PDF/JPG/JPEG/PNG, maksimum 10 MB, serta hak akses pernah dibahas sebagai rencana; batas itu bukan persetujuan penyimpanan. Jangan menambah endpoint/schema/penyimpanan atau menghapus tabel/model legacy sebelum kebijakan penyimpanan disetujui.
- **Risiko perubahan:** Penyimpanan atau akses yang salah dapat mengekspos dokumen karyawan atau membuat retensi tidak sesuai.
- **Test yang diperlukan:** Validasi file di server, otorisasi download, ukuran/tipe, retensi, serta uji akses lintas divisi.

### GAP-04 — Build production dan API/browser integration belum dapat diverifikasi

- **Prioritas:** P2
- **Status:** BLOCKED / NOT VERIFIED — URL API production resmi belum dikonfirmasi.
- **Lokasi:** `lazizmu-frontend/vite.config.js:5-8`; `lazizmu-frontend/README.md` bagian deployment/Sanctum; `lazismu-backend/phpunit.xml:7-31`.
- **Bukti:** Konfigurasi Vite menolak build mode production bila `VITE_API_BASE_URL` kosong. Laporan verifikasi historis mencatat build Vite menggunakan URL sementara `http://127.0.0.1:8000` dan output `dist`; itu bukan verifikasi deployment dengan URL resmi. Tidak ada bukti API live/browser E2E.
- **Dampak:** CORS, Sanctum cookie/session lintas origin, login, dan alur SDA → Kadiv → Manager belum diuji melalui HTTP/browser nyata.
- **Verifikasi/reproduksi:** Gunakan environment deployment yang disetujui untuk production build; untuk E2E, jalankan backend hanya dengan database testing yang identitas dan isolasinya telah diverifikasi.
- **Solusi:** Berikan URL API/origin resmi dan sediakan backend test terisolasi. Jangan memakai URL tebakan atau mengubah `.env`.
- **Risiko perubahan:** Nilai API yang salah dapat tertanam permanen dalam bundle production; backend test yang salah target dapat mengakses data non-test.
- **Test yang diperlukan:** Build production menggunakan URL resmi, lalu browser flow login/logout, role access, pagination, review, revisi, keputusan Manager, dan error state.

### GAP-05 — Daftar divisi lintas divisi terlihat oleh Kadiv

- **Prioritas:** P3
- **Status:** VERIFIED — FIXED setelah pengguna menetapkan bahwa Kadiv hanya melihat divisinya sendiri.
- **Lokasi:** `lazismu-backend/routes/api.php` route `GET /divisions`; `lazismu-backend/app/Http/Controllers/Api/DivisionController.php`; `lazizmu-frontend/src/pages/sda/DataKaryawan.jsx:96`.
- **Bukti:** Sebelum perbaikan, route mengizinkan tiga role dan `DivisionController` mengembalikan semua divisi aktif tanpa scope. Caller frontend yang ditemukan hanya halaman SDA. Pengguna menetapkan Kadiv hanya boleh melihat divisinya sendiri.
- **Dampak:** Sebelum perbaikan, direktori organisasi lintas divisi terlihat oleh Kadiv; endpoint tidak memberikan akses ke employee atau assessment lintas divisi.
- **Verifikasi/reproduksi:** Regression test baru gagal sebelum perbaikan: Kadiv menerima dua divisi aktif (ekspektasi satu) dan Kadiv tanpa divisi menerima 200 (ekspektasi 403). Sesudah perbaikan, suite report/dashboard lulus 10/10 tests, 74 assertions.
- **Solusi/perbaikan:** `DivisionController` memfilter hasil ke `division_id` Kadiv dan memakai guard AUD-01 untuk menolak Kadiv tanpa penugasan. SDA dan Manager tetap melihat semua divisi aktif.
- **Risiko perubahan:** Dropdown mendatang yang membutuhkan pemilihan divisi lintas divisi untuk Kadiv perlu keputusan dan endpoint/izin terpisah.
- **Test regresi:** Kadiv hanya melihat divisinya; Kadiv tanpa divisi mendapat 403; SDA dan Manager tetap melihat semua divisi aktif.

## Perbaikan yang sudah dilakukan

### GAP-06 — Helper frontend menunjuk ke route yang tidak ada

- **Prioritas:** P3
- **Status:** VERIFIED — FIXED
- **Lokasi:** `lazizmu-frontend/src/services/api.js`; route backend hanya menyediakan daftar report dan tidak menyediakan `PUT /assessments/{id}` atau `GET /reports/{id}`.
- **Bukti:** Pencarian seluruh source frontend/backend tidak menemukan caller untuk `assessmentService.update()` atau `reportService.get()`.
- **Dampak:** Helper lama dapat mendorong pemanggil baru ke endpoint yang tidak terdaftar dan menghasilkan 404/405.
- **Perbaikan:** Hapus dua helper yang tidak memiliki route maupun caller; tidak ada route atau kontrak aktif yang diubah.
- **Risiko perubahan:** Tidak ada pemanggil internal yang ditemukan. Export helper tersebut tidak dianggap API publik package.
- **Test:** `npm run lint` lulus setelah penghapusan; pencarian ulang tidak menemukan caller.

### GAP-07 — Suite MySQL tidak memakai bootstrap isolasi cache konfigurasi

- **Prioritas:** P2
- **Status:** FIXED — isolasi harness diverifikasi dengan SQLite; suite MySQL NOT VERIFIED.
- **Lokasi:** `lazismu-backend/phpunit.mysql.xml`; `lazismu-backend/phpunit.question-bank.mysql.xml`; `lazismu-backend/tests/bootstrap.php`; `lazismu-backend/tests/Feature/MySqlPasswordResetConcurrencyTest.php`; `lazismu-backend/tests/Unit/MySqlTestHarnessIsolationTest.php`.
- **Bukti:** Sebelum perbaikan, kedua konfigurasi khusus MySQL memakai `vendor/autoload.php`, bukan `tests/bootstrap.php`, sehingga tidak mengarahkan Laravel ke cache konfigurasi sementara seperti suite default. Kedua berkas konfigurasi kini memakai bootstrap test.
- **Dampak:** Cache konfigurasi lama dapat membuat nilai runtime berbeda dari environment PHPUnit. Worker concurrency melakukan bootstrap Laravel terpisah dan harus memakai isolasi yang sama.
- **Perbaikan:** Kedua konfigurasi MySQL dan worker memakai `tests/bootstrap.php`. Bootstrap memilih path cache unik per proses dan saat shutdown hanya menghapus file biasa di path tersebut; symlink tidak dihapus. Worker juga berhenti memuat Composer autoload secara langsung.
- **Risiko perubahan:** Rendah; cleanup dibatasi ke satu nama file acak di temporary directory, tidak mengikuti symlink dan tidak melakukan operasi database.
- **Verifikasi terbaru:** Dengan PHP 8.3.26, test isolasi **3 tests / 92 assertions PASS**, manual-account SQLite **15 tests / 128 assertions PASS**, syntax **3/3 PASS**, dan Pint `--test` **PASS**. Regression subprocess menolak perilaku lama (cache file tertinggal), lalu membuktikan dua proses memperoleh path unik dan file dibersihkan.
- **Batas verifikasi:** Kedua suite MySQL, migration, seeder, dan API live tetap tidak dijalankan. Hasil ini hanya memverifikasi isolasi/cleanup harness melalui SQLite dan proses PHP lokal.

### GAP-08 — Database testing yang ada tidak cocok untuk migrasi penuh atau API integration

- **Prioritas:** P1
- **Status:** BLOCKED
- **Lokasi:** `lazismu-backend/config/database.php`; `lazismu-backend/phpunit.mysql.xml`; `lazismu-backend/phpunit.question-bank.mysql.xml`; grants MySQL yang diperiksa secara read-only.
- **Bukti:** `lazismu_assessment_testing` sudah memiliki tabel/data dan akun hanya memiliki `SELECT`/`INSERT`; suite concurrency memerlukan hak update/delete untuk fixture dan cleanup. `lazismu_question_bank_testing` memiliki skema dan migration record yang sudah ada; bukan target kosong. Tidak ada schema disposable terpisah yang diverifikasi. Suite concurrency juga kini menolak tabel fixture yang hilang alih-alih membuatnya.
- **Dampak:** Migrasi penuh berisiko mengubah schema/data yang sudah ada, sedangkan API dan concurrency test tidak memiliki hak yang diperlukan pada target saat ini.
- **Solusi:** Setelah persetujuan, provision database migration disposable kosong dan database API test terpisah. Batasi hak DDL pada schema migration disposable; batasi hak DML per tabel untuk suite concurrency.
- **Risiko perubahan:** Database salah target atau grants yang terlalu luas dapat memengaruhi data di luar test.
- **Test yang diperlukan:** Verifikasi schema kosong/identitas/grants; jalankan migration dan test API hanya pada database disposable yang baru disetujui. Belum dilakukan.

### GAP-09 — Kredensial testing tampil pada output preflight terdahulu

- **Prioritas:** P1
- **Status:** BLOCKED — rotasi manual diperlukan sebelum koneksi test berikutnya.
- **Lokasi:** Output tool preflight terdahulu yang memuat nilai dari `.env.testing`; file itu diabaikan oleh `.gitignore`, tetapi status tracking Git tidak terverifikasi.
- **Bukti:** Nilai kredensial testing dan APP_KEY terlihat pada output tool; nilai tidak disalin ke dokumen ini. Pemeriksaan tahap ini hanya memeriksa keberadaan key, bukan membaca nilainya.
- **Dampak:** Kredensial test dapat digunakan terhadap schema testing lokal sesuai grant akun; APP_KEY test mengendalikan enkripsi data test.
- **Solusi:** Pemilik proyek perlu mengganti kredensial MySQL testing dan APP_KEY khusus testing secara manual. Jangan memutar APP_KEY produksi.
- **Risiko perubahan:** Key baru dapat membuat payload atau data test terenkripsi lama tidak terbaca. Pastikan hanya key testing yang diganti.
- **Test yang diperlukan:** Setelah rotasi, verifikasi koneksi hanya ke schema testing dan jalankan hanya suite yang telah disetujui. Tidak dilakukan pada tahap ini.

## Cakupan dan batasan audit

Source yang diperiksa mencakup routes/middleware, auth/password reset, employee/assessment/workflow controllers dan services, resource privacy/report, test setup, SQL final dan migration, service API frontend, protected routes/auth context, serta pemanggil utama untuk Dashboard, form, review, report, dan promosi. Fokus deep review adalah autentikasi/otorisasi, scope divisi, detail assessment, transaksi create/review, serta integrasi skema.

Pada audit yang menjadi dasar gap analysis ini tidak dilakukan inspeksi data database, pembacaan isi `.env`, migration/seeder, request API live, browser/E2E, atau test MySQL. Riwayat tahap terdahulu melaporkan tes MySQL Question Bank terbatas seperti dijelaskan pada GAP-02; itu tidak memverifikasi gap MySQL yang masih tersisa. Tidak semua komponen visual dan setiap file Question Bank dibaca baris demi baris; bagian tersebut hanya dicakup melalui route, service, migration, test, dan lint yang relevan.

Inventaris file yang tercatat tersentuh selama tahapan integrasi dan rekonsiliasi tersedia di [IMPLEMENTATION_PROGRESS_REPORT.md](./IMPLEMENTATION_PROGRESS_REPORT.md). Log patch tidak membedakan file yang dibuat dari yang diperbarui dan bukan pengganti Git diff. Angka tes dalam laporan tersebut adalah hasil terdahulu; audit dokumentasi ini tidak menjalankan tes.

Tidak ada temuan P0. Tidak ada bypass role/divisi atau kebocoran field Manager yang dapat dikonfirmasi pada jalur source dan test yang diperiksa. Lihat [IMPLEMENTATION_PROGRESS_REPORT.md](./IMPLEMENTATION_PROGRESS_REPORT.md) untuk hasil verifikasi dan status kesiapan.

## Revalidasi terarah — 2 Desember 2026

Source dan regresi yang terkait kebijakan akses diperiksa ulang. `EmployeeResource`, `AssessmentResource`, dan `DivisionReportResource` menyertakan `employee.id` untuk role yang berhak membaca employee/laporan, sedangkan `created_at` dan `updated_at` employee hanya diserialisasi untuk SDA. Detail asesmen Manager menghilangkan `family_relations`, tidak memuat hasil test atau histories; route test dan scope Kadiv juga diperiksa. Tidak ditemukan gap implementasi terbuka yang memenuhi syarat perbaikan tanpa database, konfigurasi, kredensial, atau keputusan kebijakan baru.

Dengan `phpunit.xml` yang memaksa SQLite `:memory:`, regresi terarah lulus:

- `EmployeeApiTest.php` dengan tiga filter privasi/scope: **3 tests / 21 assertions PASS**.
- `AssessmentApiTest.php` dengan tiga filter detail Manager dan scope Kadiv: **3 tests / 23 assertions PASS**.
- `DivisionsReportsDashboardApiTest.php` dengan tujuh filter divisi/laporan: **7 tests / 47 assertions PASS**.

Total run terarah ini **13 tests / 91 assertions PASS**. Ini bukan full suite, pengujian MySQL, API live, browser/E2E, atau production verification. GAP-01/02/08/09 tetap bergantung pada prasyarat MySQL disposable, grants, dan rotasi rahasia; GAP-03 tetap **BLOCKED — Menunggu Persetujuan Kebijakan Penyimpanan**; GAP-04 tetap menunggu URL API resmi.

### Tambahan verifikasi workflow — 2 Desember 2026

Empat kelompok regresi yang menutup alur SDA → Kadiv → Manager, otorisasi skor, scope interview, serta pembatasan hasil test Manager dijalankan secara terarah memakai `phpunit.xml` dan SQLite `:memory:`:

- `AssessmentWorkflowApiTest.php`: **5 tests / 47 assertions PASS**.
- `AssessmentScoringApiTest.php`: **3 tests / 9 assertions PASS**.
- `AssessmentInterviewApiTest.php`: **2 tests / 7 assertions PASS**.
- `AssessmentTestApiTest.php`: **2 tests / 4 assertions PASS**.

Total tambahan **12 tests / 67 assertions PASS**. Tidak ada gap implementasi aman yang terungkap. Suite penuh, MySQL, API live, browser/E2E, dan build deployment tetap belum diverifikasi.

## Siklus penyelesaian berikutnya — 2 Desember 2026

### GAP-10 — Klik notifikasi terkait asesmen tidak membuka asesmen

- **Prioritas:** P1 — integrasi tindakan notifikasi tidak menyelesaikan tujuan pengguna.
- **Bukti:** `NotificationController::index()` mengirim `assessment_id` tetapi tidak mengirim `target_url`/route. Tiga halaman notifikasi hanya menavigasi berdasarkan route eksplisit; akibatnya notifikasi dengan `assessment_id` hanya ditandai terbaca. `DetailAsesmen` sudah menerima `assessmentId` melalui route state dan memuat detail lewat endpoint yang menerapkan scope role/divisi.
- **Perbaikan:** Tambah resolver tujuan bersama yang mempertahankan route eksplisit dan menjadikan ID asesmen valid sebagai fallback ke `/detail-asesmen`. Terapkan pada SDA, Kadiv, dan Manager.
- **Status:** FIXED. Tes regresi Node bawaan **3 tests** lulus; ESLint lulus.
- **Batas:** Tidak menambah endpoint atau mengubah response backend. Otorisasi data tetap pada endpoint detail; UI tidak memperluas akses.

### GAP-11 — Notifikasi otomatis workflow

- **Prioritas:** P2 — perilaku produk perlu ditetapkan, bukan diasumsikan.
- **Bukti historis:** Sebelum implementasi workflow, controller hanya menyediakan daftar notifikasi milik pengguna dan aksi tandai-terbaca; belum ditemukan penulis otomatis pada transisi.
- **Dampak sebelum implementasi:** Pengguna tidak dapat mengandalkan adanya notifikasi baru dari submit/review.
- **Status terbaru:** COMPLETE untuk transisi workflow yang disepakati — notifikasi dibuat dalam transaksi workflow, dibatasi oleh penerima role/divisi/pembuat, dan tidak mengubah kontrak API. Mekanisme eksternal, MySQL, dan runtime live tetap tidak diverifikasi.
- **Transisi yang diimplementasikan:**
  - SDA: `DRAFT`/`PERLU_REVISI` → `DIAJUKAN` → `REVIEW_KADIV`; satu notifikasi dikirim setelah kedua transisi berhasil kepada setiap akun Kadiv aktif yang divisinya sama dengan divisi karyawan.
  - Kadiv: `REVIEW_KADIV` → `REVIEW_MANAGER`; notifikasi dikirim kepada setiap Manager aktif.
  - Kadiv atau Manager: tahap review terkait → `PERLU_REVISI`; notifikasi dikirim hanya kepada SDA aktif yang tercatat sebagai pembuat asesmen.
  - Manager: keputusan akhir `DISETUJUI` atau `DITOLAK`; notifikasi hanya kepada SDA aktif pembuat asesmen dan menyebut status aktual.
  - Manager: `DISETUJUI` → `SELESAI`; notifikasi penutupan hanya kepada SDA aktif pembuat asesmen.
- **Pesan:** Notifikasi memuat kode asesmen dan tujuan/status umum. Komentar review tidak disalin ke notifikasi; navigasi tetap menggunakan `assessment_id` dan endpoint detail yang sudah menerapkan otorisasi.
- **Kegagalan dan duplikasi:** Notifikasi disimpan dalam transaksi yang sama dengan perubahan status, review, riwayat, dan audit. Validasi gagal tidak membuat notifikasi; pengajuan ulang pada status yang tidak sesuai ditolak. Jika tidak ada penerima aktif yang memenuhi scope, workflow tetap berjalan seperti sebelumnya dan tidak ada notifikasi yang dibuat.
- **Persetujuan bisnis:** Penerima SDA pembuat asesmen untuk keputusan akhir Manager dan penutupan disetujui pada 2 Desember 2026; kedua alur kini diimplementasikan. Tidak ada penerima lain yang diasumsikan.
- **Batas tersisa:** Retry paralel/locking MySQL, integrasi API live/browser, dan mekanisme eksternal tetap **NOT VERIFIED**.
- **Langkah berikutnya:** Setelah ada target disposable dan izin, verifikasi kompatibilitas transaksi MySQL; deployment tetap menunggu semua prasyarat environment.

#### Verifikasi rollback saat insert notifikasi gagal — 2 Desember 2026

- **Temuan audit sebelumnya:** Tes rollback hanya memaksa kegagalan audit sebelum proses insert notifikasi; rollback setelah satu notifikasi tersimpan belum dibuktikan.
- **Perbaikan:** Ditambahkan tes layanan yang mengintersep percobaan INSERT notifikasi kedua. INSERT pertama sudah dieksekusi dalam transaksi; exception pada INSERT kedua menguji rollback status, timestamp submit, riwayat, audit, skor, dan notifikasi pertama.
- **Hasil baru:** Tes terarah **1 test / 8 assertions PASS**. Tiga kelas terarah (`AssessmentWorkflowApiTest.php`, `AssessmentWorkflowServiceTest.php`, `NotificationApiTest.php`) **58 tests / 396 assertions PASS** dengan `phpunit.xml`.
- **Batas:** Hook SQLite mengintersep query sebelum driver menjalankan INSERT kedua; ini membuktikan atomic rollback sesudah insert pertama, tetapi bukan pengujian error constraint/PDO MySQL. Konkurensi/retry paralel MySQL tetap **NOT VERIFIED**.

#### Notifikasi keputusan akhir Manager dan penutupan — 2 Desember 2026

- **Audit transisi:** Keputusan akhir terjadi di `review()` saat role Manager melakukan `APPROVE` atau `REJECT`, dengan status hasil `DISETUJUI` atau `DITOLAK`. Penutupan terjadi di `close()` saat status `DISETUJUI` berubah ke `SELESAI`; keduanya telah memiliki transaksi dan pemeriksaan status.
- **Penerima:** Persetujuan bisnis menetapkan hanya SDA `created_by`. Helper notifikasi yang sama membatasi role `sda`, ID pembuat, dan akun aktif.
- **Implementasi:** Keputusan memakai status aktual transisi pada pesan generik; penutupan mengirim pesan generik. Keduanya berada setelah transisi di transaksi yang sama. Tidak ada komentar review atau data sensitif dalam pesan.
- **Regresi:** API menguji keputusan approve/reject, status, penerima eksklusif, komentar privat tidak terbawa, percobaan ulang tidak menggandakan notifikasi, close gagal/berhasil/berulang. Tes service menguji rollback status/review/riwayat/audit saat insert notifikasi final atau close gagal.
- **Batas:** Notifikasi final/close tidak berlaku untuk SDA non-pembuat, Kadiv, maupun Manager. Uji MySQL dan browser tetap **NOT VERIFIED**.

### Inventaris statis frontend dan status integrasi

Route aktif di `App.jsx` memisahkan halaman SDA, Kadiv, dan Manager dengan `ProtectedRoute`. Caller pada Dashboard, data karyawan, asesmen/questionnaire, skor, attendance, interview, hasil test, review, reports, Question Bank, notifikasi, dan reset password dicocokkan dengan route API yang dibaca; tidak ditemukan mismatch URL/method tambahan pada jalur tersebut.

UI provisioning akun tetap dinonaktifkan karena kebijakan belum disetujui. Impor/template Excel, lampiran, dan jenis Promosi Manager tetap diberi penanda belum tersedia; tidak ada upload yang diimplementasikan. Pemeriksaan ini statis: tidak membuktikan browser, koneksi API live, CORS/Sanctum lintas origin, atau perilaku responsive runtime.

GAP-01/02/08/09 tetap **BLOCKED / NOT VERIFIED** oleh kebutuhan MySQL disposable, grants, dan rotasi rahasia. GAP-04 tetap belum dapat ditutup tanpa URL API/origin resmi.

## Full project review — current audit cycle

- **Cakupan statis:** auth/session, role dan scope divisi, employee privacy, assessment dan workflow, scoring, reports/dashboard, indicators/Question Bank, notifications, route React, service API, dan dokumen kontrak.
- **Temuan kode P0–P2:** tidak ada kerentanan atau regresi fungsi yang terkonfirmasi pada jalur yang ditinjau. Endpoint divisions, reports, indicators, notifications, dan transisi workflow yang dipakai frontend ditemukan di route backend.
- **P3 dokumentasi — FIXED:** salinan kontrak frontend tidak menyebut seluruh filter pencarian employee, assessment, dan reports yang ada pada source/backend contract. Ketiga baris diselaraskan; salinan frontend dan backend kini identik.
- **P3 privasi dokumentasi — FIXED:** tautan spesifikasi pada dua kontrak API mengandung path sesi lokal; tautan itu dihapus karena file acuannya tidak ada di repository.
- **P3 kualitas — OPEN:** `pint --test` masih melaporkan 30 file PHP tidak sesuai formatter. Tidak dilakukan format massal karena tidak terkait perbaikan fungsional/keamanan audit.
- **Verifikasi:** 151 tes SQLite `:memory:` / 1.056 assertions lulus; 3 tes Node navigasi notifikasi lulus; syntax 134 file PHP lulus; ESLint frontend lulus. GAP-11 tidak dijalankan ulang pada siklus ini; hasil terarah sebelumnya tercatat pada addendum di atas.
- **Batas:** Pint gagal pada baseline saat ini; MySQL, API/browser live, production build, concurrency, dan konfigurasi deployment belum diverifikasi. Deployment tetap **NOT READY**.

## Deep endpoint authorization audit — 2 Desember 2026

- **GAP-12 — Manager menerima riwayat status employee:** temuan terkonfirmasi P2/MEDIUM pada `GET /api/employees/{employee}`. Controller memuat `statusHistories`, lalu resource sebelumnya mengirimnya tanpa pembatasan role.
- **Perbaikan:** `EmployeeController::show()` hanya memuat `statusHistories` untuk SDA/Kadiv; `EmployeeResource` juga hanya menyerialisasi field itu bagi kedua role tersebut. Manager tidak menerima riwayat atau alasan status. Tes memastikan perilaku yang diizinkan tetap tersedia.
- **Status:** FIXED. `EmployeeApiTest.php`: **17 tests / 94 assertions PASS**. Seluruh tes `tests/Feature/Api`: **224 tests / 1.574 assertions PASS**. Syntax dan Pint `--test` pada dua file PHP berubah lulus.
- **Cakupan audit:** seluruh kelompok route pada `routes/api.php` dipetakan untuk operasi baca/tulis, role, pembatasan divisi, validasi/relasi, serialisasi, serta tes yang tersedia. Tidak ada temuan P0/P1 tambahan yang terkonfirmasi.
- **Batas:** tes memakai SQLite `:memory:`; MySQL, runtime/API live, dan deployment tidak diverifikasi. Temuan baru ini memperbarui kesimpulan audit sebelumnya yang hanya mencakup jalur dan bukti saat itu.

## Perbaikan frontend aman — 3 Desember 2026

- **FE-01 — Pesan error HTTP tidak konsisten dan 5xx dapat membocorkan pesan server:** **FIXED** pada `lazizmu-frontend/src/services/apiErrors.js`. Mapper umum dan Question Bank membedakan 401/403/404/422/408/504/5xx, network error, dan timeout transport; detail response 5xx tidak ditampilkan. Pemetaan timeout berlaku bila error membawa kode timeout atau server mengirim 408/504. Tidak ada timeout Axios baru yang ditetapkan.
- **Regresi:** `src/services/apiErrors.test.js` menguji role denial, resource not found, validasi, penyensoran 500, timeout, network, dan error non-HTTP.
- **Verifikasi:** Node test untuk helper dan navigasi notifikasi **11 tests PASS**; ESLint frontend dan `node --check` untuk modul berubah **PASS**. Build tidak dijalankan karena URL API deployment resmi belum tersedia. Tidak ada dependency ditambah.
- **Loading/empty/duplicate submit:** pemeriksaan source terhadap helper daftar, login, dan dashboard role tidak menemukan perbaikan aman yang perlu dilakukan pada siklus ini; loading/error sudah terpisah dan aksi utama menonaktifkan submit saat berjalan. Tidak ada test browser baru untuk pola visual tersebut.
- **FE-02 — Akumulasi ekspor laporan dan notifikasi:** **OPEN / WARNING**. `reportService.listAll()` menampung seluruh halaman untuk ekspor, dan `NotificationController@index` mengembalikan seluruh notifikasi. Tidak diubah karena perlu pengukuran data nyata dan perubahan pagination dapat memengaruhi kontrak/perilaku.
- **Batas dan status rilis:** MySQL, database utama, API live, browser/E2E, environment, credential, Sanctum/CORS/session production, dan URL deployment tidak diperiksa. Build deployment tetap **NOT VERIFIED**; deployment tetap **NOT READY**.

## Guard pengiriman ganda formulir — 3 Desember 2026

- **FE-03 — Dua formulir asesmen SDA belum memiliki lock submit sinkron:** **FIXED** pada `FormPenilaian.jsx` dan `FormulirAsesmen.jsx`. Sebelumnya pengamanan mengandalkan state `isSaving` untuk menonaktifkan tombol; lock sinkron kini mencegah handler kedua menjalankan rantai request sebelum render berikutnya.
- **Implementasi/test:** `services/submissionGuard.js` menolak pemanggilan concurrent dan melepas lock pada sukses/error. `services/submissionGuard.test.js` memverifikasi hanya satu callback berjalan dan lock dipulihkan setelah rejection.
- **Verifikasi:** `node --test` menemukan **13 tests PASS**; `npm run lint` lulus. Uji browser dan API tidak dijalankan. Guard hanya berlaku dalam satu komponen/browser tab; backend tetap menjadi perlindungan untuk request paralel lintas tab/client.
- **Status backlog lain:** FE-01 error mapping tetap FIXED; FE-02 report/notification tetap OPEN/WARNING. GAP schema MySQL, rotasi credential test, origin resmi, Sanctum/session deployment, dan browser E2E tetap BLOCKED atau NOT VERIFIED sesuai prasyarat yang tercatat.

## Backend security review — 3 Desember 2026

- **Temuan:** review statis terdelegasi tidak mengonfirmasi vulnerability pada source dan tests yang ditinjau.
- **Coverage gap:** laporan review tidak menyebut route-method atau skenario authorization/IDOR/privacy tertentu yang belum memiliki regression test. Karena itu tidak ada test backend baru yang ditambahkan secara spekulatif.
- **Batas:** tidak ada test atau command backend dijalankan; user melarang akses database dan test yang dapat menyentuhnya. MySQL, SQLite runtime, API live, serta konfigurasi aktif tetap **NOT VERIFIED**. Catatan ini tidak mengubah status blocker terdahulu atau menyatakan seluruh endpoint telah teruji.

## Regression test authorization lanjutan — 3 Desember 2026

### Cakupan yang ditutup dengan test langsung

| Area | Route/skenario | Bukti test |
|---|---|---|
| Question Bank questions | Kadiv ditolak pada GET/POST collection, GET question, GET/POST versions, archive, dan restore | `QuestionBankQuestionApiTest::test_only_active_sda_can_use_question_authoring_endpoints`; assertion mencakup ketujuh request, Manager/inactive SDA tetap tercakup, dan tidak ada perubahan jumlah record/audit atau status archive. |
| Assessment type | Kadiv dan Manager ditolak; test SDA yang ada tetap membuktikan akses | `AssessmentTypeApiTest::test_only_sda_can_list_assessment_types`. |
| Indicators | Kadiv dan Manager ditolak pada GET dan POST; test SDA yang ada membuktikan operasi sah | `IndicatorApiTest::test_only_sda_can_read_or_manage_indicators`; jumlah indicator tidak berubah. |
| Employee create | Kadiv dan Manager ditolak pada POST; akses GET Manager dan create SDA tetap tercakup test yang sama/file terkait | `EmployeeApiTest::test_manager_has_read_only_access_and_cannot_manage_employees`; jumlah employee tidak berubah. |
| Manager dashboard | Kadiv dan SDA ditolak; Manager berhasil | `DivisionsReportsDashboardApiTest::test_manager_dashboard_summary_uses_actual_assessment_statuses_and_types`. |
| Workflow submit | Kadiv dan Manager ditolak; SDA submit sukses dibuktikan test workflow lain | `AssessmentWorkflowApiTest::test_sda_cannot_review_or_complete_and_manager_cannot_submit`; status, review, history, dan audit tetap. |
| Keputusan Manager | SDA ditolak pada manager-review dan reject | `AssessmentWorkflowApiTest::test_sda_cannot_manager_review_or_reject_at_manager_stage`; status, review, history, dan audit tetap. |
| Penutupan | Kadiv dan SDA ditolak, Manager berhasil menutup assessment approved | Sudah tercakup oleh `AssessmentWorkflowApiTest::test_complete_is_manager_only_and_closes_only_an_approved_assessment`; tidak diduplikasi. |
| Questionnaire Question Bank | Manager dapat membaca jawaban teks snapshot dan field yang dikecualikan tidak hadir; assessment lain tidak ikut terungkap; Kadiv lintas divisi mendapat 404 | `AssessmentQuestionBankAggregationApiTest::test_manager_can_read_only_the_authorized_assessment_questionnaire`. Manager tidak dapat menulis jawaban telah dibuktikan oleh `AssessmentAnswerApiTest::test_non_sda_role_cannot_save_answers`; tidak diduplikasi. |

### File dan batas verifikasi

- Test files yang diperbarui: `lazismu-backend/tests/Feature/Api/QuestionBankQuestionApiTest.php`, `AssessmentTypeApiTest.php`, `IndicatorApiTest.php`, `EmployeeApiTest.php`, `DivisionsReportsDashboardApiTest.php`, `AssessmentWorkflowApiTest.php`, dan `AssessmentQuestionBankAggregationApiTest.php`.
- Method baru: `AssessmentWorkflowApiTest::test_sda_cannot_manager_review_or_reject_at_manager_stage` dan `AssessmentQuestionBankAggregationApiTest::test_manager_can_read_only_the_authorized_assessment_questionnaire`. Method role lainnya diperluas, bukan diduplikasi.
- Tidak ada perubahan pada controller, middleware, service, model, route, kontrak API, SQL/schema, seeder, konfigurasi, dependency, atau file environment.
- **Status implementasi:** gap test yang dipilih ditulis; test belum dijalankan. Karena tidak ada test, command, atau akses DB yang diizinkan pada siklus ini, syntax/runtime dan hasil assertions berstatus **NOT VERIFIED**, bukan PASS.
- **Vulnerability terkonfirmasi:** tidak ada berdasarkan bukti statis yang diperoleh. Ketiadaan hasil runtime tidak membuktikan seluruh perilaku aman.
- **Pekerjaan tersisa:** (1) jalankan test feature yang berubah setelah tersedia izin dan konfigurasi DB test disposable yang terverifikasi; (2) tangani assertion/test failure bila ada tanpa mengubah source aplikasi sebelum review terpisah; (3) tetap verifikasi MySQL, API live, browser/E2E, Sanctum/CORS, dan deployment berdasarkan prasyarat yang sudah tercatat.
