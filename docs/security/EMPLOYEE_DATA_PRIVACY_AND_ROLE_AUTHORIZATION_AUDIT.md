# Audit Privasi Data Karyawan dan Otorisasi Role

> **Catatan kronologi:** Bagian 1–11 mencatat audit dan keputusan pada tahap sebelumnya. Kebijakan timestamp employee dan status AUD-01 kemudian diperbarui; addendum §12 adalah acuan terkini dan mempertahankan catatan lama sebagai riwayat.

## 1. Ringkasan eksekutif

Audit awal dilakukan secara statis pada source backend, route, resource, feature tests, dan pemakaian frontend. Tidak ditemukan bukti statis bahwa Kadiv dengan `division_id` terisi dapat membaca data karyawan atau asesmen milik divisi lain: query backend membatasi record dan test yang relevan tersedia. Test tersebut tidak dijalankan.

Audit awal mengidentifikasi dua paparan data pada respons API. Setelah pengguna memilih kebijakan dan menyetujui tindak lanjut, Manager tidak lagi menerima beberapa field asesmen sensitif; keputusan serta perubahan tercatat pada bagian 11.

1. `EmployeeResource` mengirim kontak, profil, catatan, riwayat status, dan metadata pada endpoint employee penuh. Pengguna kemudian secara eksplisit mengizinkan kategori field tersebut untuk Kadiv/Manager serta mengizinkan `id` dan timestamp teknis; batas record Kadiv tetap per divisi. Overfetch Dashboard dan selector telah dikurangi.
2. Detail asesmen memuat jawaban, skor/kehadiran, wawancara, hasil tes, histori, dan review. Sesuai keputusan pengguna, Manager tidak menerima `family_relations`, hasil tes, dan histori asesmen; review/promosi tetap tersedia untuk keputusan final. Kadiv tetap berwenang atas kategori yang dipilih dalam divisinya.

Paparan tersebut adalah perilaku respons yang terbukti, tetapi bukan bukti akses oleh role yang tidak berwenang: kebijakan akses per-field belum ditemukan dalam dokumentasi yang diperiksa. Karena itu tidak disimpulkan sebagai kebocoran lintas-divisi atau pelanggaran aturan bisnis yang telah disepakati.

**Status penting:** tidak ada request ke API live, browser, atau database yang dilakukan. Skema pada SQL sumber dan schema test diperiksa sebagai bukti kode; kondisi database terpasang dan data aktual tidak diverifikasi. Tidak ada migration, seeder, atau tes yang dijalankan.

## 2. Ruang lingkup dan metode

Pemeriksaan mencakup:

- Route API dan middleware autentikasi/role.
- `EmployeeResource`, resource asesmen/laporan, controller dan service terkait.
- Implementasi scope Kadiv dan akses SDA/Manager.
- Feature tests untuk akses employee, asesmen, review workflow, dan laporan.
- Pemanggil employee/assessment/report pada frontend serta halaman yang menggunakan field terkait.
- Pencarian dokumentasi pada `docs/` untuk aturan privasi atau matriks field-role.

Tidak ditemukan deklarasi `Gate`/`Policy` atau pemanggilan authorization policy pada direktori `app` yang diperiksa. Pengamanan yang terlihat mengandalkan `auth:sanctum`, middleware `active`/`role`, scope query controller, dan pemeriksaan service.

## 3. Inventaris field data karyawan

Matriks berikut mencerminkan keputusan field-role yang diberikan pengguna setelah audit awal. Akses record tetap dibatasi sesuai divisi untuk Kadiv.

| Field / jenis data | Endpoint dan resource | Akses record menurut role | Pemakaian frontend yang ditemukan | Risiko / status field |
|---|---|---|---|---|
| `id`, `employee_code` — identifier | `GET /api/employees`, `GET /api/employees/{employee}`; `EmployeeResource` | ALLOWED — SDA/Manager semua divisi; Kadiv divisinya | `DataKaryawan`, selector asesmen. Dashboard kini hanya meminta count | Pengguna mengizinkan identifier, termasuk database ID; query tetap dibatasi sesuai role. |
| `name`, `position`, `division.id/code/name` — identitas dan konteks pekerjaan | Endpoint employee; juga ringkasan pada `AssessmentResource` dan `DivisionReportResource` | ALLOWED — mengikuti scope record | Daftar/profil karyawan, selector asesmen, daftar asesmen dan laporan | Field dipakai untuk pengelolaan dan review. |
| `status`, `start_date` — status dan masa kerja | Endpoint employee; status juga ada pada ringkasan asesmen | ALLOWED — mengikuti scope record | `DataKaryawan`, selector/form asesmen | Diizinkan pengguna. |
| `phone`, `email` — kontak pribadi/kerja | `EmployeeResource` pada daftar dan detail employee | ALLOWED — mengikuti scope record | Dipakai halaman `DataKaryawan`; tidak lagi dikirim pada Dashboard count atau selector asesmen | Pengguna secara eksplisit mengizinkan field ini untuk Kadiv/Manager; overfetch di halaman yang tidak memerlukannya telah dikurangi. |
| `education` — latar pendidikan | `EmployeeResource`; `EmployeeOptionResource` untuk selector | ALLOWED — mengikuti scope record | `DataKaryawan` dan label ringkas pada formulir asesmen | Selector hanya menerima field yang digunakannya. |
| `gender` — karakteristik personal | `EmployeeResource` | ALLOWED — mengikuti scope record | Dikelola dan ditampilkan pada `DataKaryawan`; tidak disertakan pada selector | Akses disetujui pengguna; tidak dikirim pada selector. |
| `notes` — catatan bebas | `EmployeeResource` | ALLOWED — mengikuti scope record | Dikelola pada `DataKaryawan`; tidak disertakan pada selector | Akses disetujui pengguna; tidak dikirim pada selector. |
| `status_histories[].old_status/new_status/reason/changed_at` dan `changed_by.id/name` — riwayat status | `EmployeeResource` saat relasi `statusHistories` dimuat | ALLOWED — detail employee dalam scope role | Tidak digunakan oleh frontend yang diperiksa | Akses disetujui pengguna; tetap tersedia hanya pada respons employee yang memuat relasi riwayat. |
| `created_at`, `updated_at` — metadata waktu | `EmployeeResource` | ALLOWED — mengikuti scope record | Tidak diperlukan oleh Dashboard count atau selector | Pengguna mengizinkan timestamp tetap tersedia pada resource employee lengkap. |

**Bukti serializer dan pemanggil:** `EmployeeResource` menyerialisasi field lengkap pada `../lazismu-backend/app/Http/Resources/Api/EmployeeResource.php:16-46`; endpoint count/options dibatasi SDA di `../lazismu-backend/routes/api.php:82-93` dan controller pada `../lazismu-backend/app/Http/Controllers/Api/EmployeeController.php:69-103`. `DataKaryawan` memetakan profil lengkap di `../lazizmu-frontend/src/pages/sda/DataKaryawan.jsx:24-44`; Dashboard memakai count-only (`../lazizmu-frontend/src/pages/sda/Dashboard.jsx:18-38`); selector menggunakan opsi employee terbatas (`../lazizmu-frontend/src/pages/sda/FormPenilaian.jsx:170-190`). Route UI `DataKaryawan` hanya untuk SDA (`../lazizmu-frontend/src/App.jsx:71`), sedangkan API employee read penuh tetap mengikuti kebijakan yang telah disetujui.

### Data asesmen terkait yang memuat informasi karyawan

| Field / jenis data | Resource / endpoint | Akses implementasi | Pemakaian frontend / risiko |
|---|---|---|---|
| Skor, bobot, skor tertimbang, catatan skor, waktu penilaian | `AssessmentResource.scores`; `GET /api/assessments/{id}/scores` | ALLOWED — ketiga role dalam scope record | Form SDA memakai endpoint skor; Manager dan Kadiv dapat membaca skor sesuai keputusan pengguna. |
| Snapshot pertanyaan serta jawaban teks/skor | `AssessmentResource.questionnaire`; `GET /api/assessments/{id}/questionnaire` | ALLOWED — ketiga role dalam scope record | Panel questionnaire dipakai pada form asesmen; akses baca kepada Kadiv/Manager disetujui pengguna. |
| Kehadiran, rincian hari, persentase, `notes` | `AssessmentResource.attendance`; endpoint attendance | ALLOWED — ketiga role dalam scope record | Ringkasan dipakai pada laporan; detail dibuka sesuai keputusan pengguna. |
| Wawancara selain `family_relations` | `AssessmentResource.interview`, `AssessmentInterviewResource`; endpoint interview | ALLOWED — ketiga role dalam scope record | Diizinkan untuk review. |
| `family_relations` — informasi hubungan keluarga | Resource interview pada detail dan endpoint khusus | ALLOWED — SDA/Kadiv; DENIED — Manager | Field tidak disertakan pada resource Manager setelah keputusan pengguna. |
| `disc_result`, `kreaplin_result`, `aik_result`, `cognitive_result` — hasil tes | `AssessmentResource.tests`; endpoint test | ALLOWED — SDA/Kadiv; DENIED — Manager | Manager tidak menerima relasi `tests` dan ditolak pada endpoint khusus. |
| Histori status, aksi, deskripsi, waktu, nama pelaku | `AssessmentResource.histories` | ALLOWED — SDA/Kadiv; DENIED — Manager | Relasi histories tidak dimuat untuk Manager. |
| `final_result`, komentar/catatan review, rekomendasi promosi, posisi/divisi saat ini dan usulan | `DivisionReportResource`; `GET /api/reports` | ALLOWED — ketiga role dalam scope record | Tetap tersedia bagi Manager untuk keputusan final sesuai klarifikasi pengguna. |

Bukti: `AssessmentResource` memuat field di atas pada `../lazismu-backend/app/Http/Resources/Api/AssessmentResource.php:55-209`; laporan menyerialisasi hasil/review/promosi di `../lazismu-backend/app/Http/Resources/Api/DivisionReportResource.php:17-78`. `GET /api/assessments/{id}` memuat relasi detail sesuai role pada `../lazismu-backend/app/Http/Controllers/Api/AssessmentController.php:76-85,155-178`.

## 4. Matriks akses field employee per role

Makna: `ALLOWED` berarti kebutuhan tersebut dinyatakan jelas dan implementasi membatasi akses sesuai aturan; `DENIED` berarti ditolak eksplisit; `UNCLEAR` berarti kebijakan field belum diberikan; `INCONSISTENT` berarti respons/perilaku berbeda; `NOT VERIFIED` berarti bukti tidak cukup.

| Kelompok field | SDA | Kadiv | Manager | Catatan |
|---|---|---|---|---|
| Melihat record employee pada cakupan lintas divisi sesuai tugas | ALLOWED | ALLOWED hanya divisi sendiri | ALLOWED lintas divisi | Kebutuhan akses role dinyatakan dan query backend membatasi record Kadiv. |
| Seluruh field employee yang terinventaris (termasuk kontak, profil, notes, dan riwayat status) | ALLOWED | ALLOWED hanya divisi sendiri | ALLOWED lintas divisi | Disetujui eksplisit pengguna; Dashboard dan selector memakai endpoint dengan payload terbatas. |
| Skor, questionnaire/jawaban, attendance, dan interview selain `family_relations` | ALLOWED | ALLOWED hanya divisi sendiri | ALLOWED lintas divisi | Sesuai keputusan field-role yang diberikan setelah audit awal. |
| `family_relations`, hasil tes, dan histori asesmen | ALLOWED | ALLOWED hanya divisi sendiri | DENIED | Manager tidak menerima field tersebut pada detail dan ditolak pada endpoint hasil tes. |
| Komentar review dan data promosi | ALLOWED | ALLOWED hanya divisi sendiri | ALLOWED lintas divisi | Manager tetap menerima data yang dibutuhkan untuk keputusan final. |
| Mengubah data employee | ALLOWED | DENIED | DENIED | Route dan request membatasi mutasi employee kepada SDA; test terkait tersedia. |
| Menghapus data employee | DENIED secara efektif | DENIED | DENIED | Route delete employee hanya SDA, tetapi handler mengembalikan HTTP 409 untuk mempertahankan histori. |

## 5. Matriks otorisasi endpoint

Matriks merangkum route bisnis; status menunjukkan akses endpoint, bukan persetujuan field-level. `Kadiv (divisi sendiri)` berarti controller/service mengecek divisi record. Lokasi route utama: `../lazismu-backend/routes/api.php:28-147`.

| Endpoint / metode | SDA | Kadiv | Manager | Frontend caller / bukti |
|---|---|---|---|---|
| `GET /api/employees`, `GET /api/employees/{employee}` | ALLOWED — semua divisi | ALLOWED — hanya divisi sendiri | ALLOWED — semua divisi | `DataKaryawan`; field lengkap sesuai keputusan pengguna. Detail API tidak mempunyai pemanggil `employeeService.show` yang ditemukan. |
| `GET /api/employees/count`, `GET /api/employees/options` | ALLOWED — SDA saja | DENIED | DENIED | Endpoint count mengirim total saja; options hanya mengirim field selector. Dipakai Dashboard dan form asesmen SDA. |
| `POST /api/employees`, `PUT/PATCH /api/employees/{employee}` | ALLOWED | DENIED | DENIED | `DataKaryawan`; route role SDA dan request validasi. |
| `DELETE /api/employees/{employee}` | DENIED secara efektif (409) | DENIED (403) | DENIED (403) | Handler sengaja menolak penghapusan untuk mempertahankan histori. |
| `GET /api/assessments`, `GET /api/assessments/{assessment}`, questionnaire, scores, attendance, interview | ALLOWED — semua divisi | ALLOWED — hanya divisi sendiri | ALLOWED — semua divisi | Berbagai dashboard, daftar/report, dan panel questionnaire. `assessmentService.get()` tersedia tetapi pemanggilan langsungnya tidak ditemukan; detail API tetap aktif. Field tertentu pada detail Manager disaring sesuai keputusan pengguna. |
| `GET /api/assessments/{id}/test` | ALLOWED | ALLOWED — hanya divisi sendiri | DENIED | Manager tidak boleh melihat hasil tes menurut keputusan field-role. |
| `POST /api/assessments`, update jawaban, tulis scores/attendance/interview/test | ALLOWED | DENIED | DENIED | Form asesmen SDA. Route mutasi dibatasi SDA; service edit juga membatasi role dan status asesmen. |
| `DELETE /api/assessments/{assessment}` | DENIED secara efektif (409) | DENIED (403) | DENIED (403) | Route hanya SDA tetapi controller menolak penghapusan data asesmen historis. |
| `POST /api/assessments/{id}/submit` | ALLOWED | DENIED | DENIED | SDA mengirim asesmen untuk review. |
| `POST /api/assessments/{id}/kadiv-review` | DENIED | ALLOWED — hanya divisi sendiri | DENIED | UI review Kadiv; service memeriksa cakupan dan tindakan. |
| `POST /api/assessments/{id}/manager-review`, `/reject`, `/complete` | DENIED | DENIED | ALLOWED — keputusan final sesuai status workflow | Halaman review/arsip Manager. |
| `POST /api/assessments/{id}/approve`, `/request-revision` | DENIED | ALLOWED — tahap Kadiv dan divisinya | ALLOWED — tahap Manager dan status valid | Service memeriksa role/status; `reject` khusus Manager. |
| `GET /api/reports` | ALLOWED — lintas divisi | ALLOWED — hanya divisi sendiri | ALLOWED — lintas divisi | Halaman laporan SDA/Kadiv/Manager. Controller menerapkan scope setelah filter dan menolak Kadiv tanpa divisi. |
| `GET /api/divisions` | UNCLEAR | UNCLEAR | UNCLEAR | Route mengizinkan semua role dan mengembalikan daftar divisi aktif; kebijakan apakah semua role perlu melihat seluruh daftar belum ditemukan. |
| `GET /api/assessment-types`, indicators, question-bank; mutasi indikator/question-bank | ALLOWED | DENIED | DENIED | Route membatasi grup ini ke SDA. |
| `GET /api/manager/dashboard-summary` | DENIED | DENIED | ALLOWED | Middleware Manager saja. |
| `GET /api/notifications`, `PATCH /api/notifications/{id}/read` | ALLOWED — notifikasi sendiri | ALLOWED — notifikasi sendiri | ALLOWED — notifikasi sendiri | Query menggunakan relasi notifikasi milik user yang login; tidak ditemukan IDOR lintas pengguna. |
| `/api/me`, `/api/user`, `/api/logout` | ALLOWED — sesi sendiri | ALLOWED — sesi sendiri | ALLOWED — sesi sendiri | Route memakai Sanctum; `/me` dan `/user` juga memerlukan akun aktif. |
| `/api/test/sda`, `/api/test/kadiv`, `/api/test/manager` | Hanya endpoint SDA | Hanya endpoint Kadiv | Hanya endpoint Manager | Endpoint pemeriksaan role, tidak mengirim data employee. |

## 6. Temuan

Temuan F-01 dan F-02 berikut merekam kondisi saat audit awal; keputusan dan status terkini setelah persetujuan pengguna ada pada bagian 11.

### F-01 — Field employee personal dikirim ke semua role pembaca employee

- **Tingkat risiko:** MEDIUM
- **Confidence:** 9/10 untuk perilaku respons; belum dapat menilai apakah penerima melanggar kebijakan karena aturan per-field belum tersedia.
- **Lokasi:** `../lazismu-backend/app/Http/Resources/Api/EmployeeResource.php:16-46`; `../lazismu-backend/app/Http/Controllers/Api/EmployeeController.php:23-68,105-220`; route `../lazismu-backend/routes/api.php:82-94`.
- **Kondisi:** Resource yang sama mengirim `phone`, `email`, `education`, `gender`, `notes` kepada setiap role yang dapat membaca record. Detail juga memuat `status_histories` dengan alasan dan nama pengubah jika relasi dimuat. GET employee terbuka untuk ketiga role; scope Kadiv membatasi record, sedangkan SDA/Manager tidak dibatasi divisi.
- **Dampak:** Informasi kontak, karakteristik personal, catatan bebas, dan alasan riwayat menjadi tersedia lewat API kepada role pembaca employee. Belum terbukti ada akses oleh role yang secara bisnis dilarang; batas row-level tampak diterapkan.
- **Bukti tambahan saat audit awal:** Dashboard SDA mengambil daftar employee tetapi hanya memakai total paginator; selector mengambil hingga 100 employee (`../lazizmu-frontend/src/pages/sda/Dashboard.jsx:19-26`, `../lazizmu-frontend/src/pages/sda/FormPenilaian.jsx:170-190`). Perubahan pengurangan payload untuk kedua penggunaan tersebut tercatat pada bagian 11. Field kontak/gender/catatan tetap dipakai pada halaman pengelolaan profil (`../lazizmu-frontend/src/pages/sda/DataKaryawan.jsx:24-44`).
- **Rekomendasi:** Tetapkan daftar field yang dibutuhkan tiap role dan tahap UI; setelah keputusan, gunakan resource/projection minimal per kebutuhan. Untuk dashboard, gunakan respons count-only; untuk selector asesmen, kirim hanya field pilihan yang diperlukan.
- **Memerlukan keputusan bisnis:** Ya — khususnya akses Kadiv/Manager ke kontak, gender, notes, dan riwayat status.

### F-02 — Detail asesmen berisi informasi sensitif tersedia pada semua role pembaca dalam scope record

- **Tingkat risiko:** MEDIUM
- **Confidence:** 9/10 untuk field dan akses endpoint; kebutuhan tiap role belum dikonfirmasi.
- **Lokasi:** `../lazismu-backend/app/Http/Resources/Api/AssessmentResource.php:55-209`; `../lazismu-backend/app/Http/Resources/Api/DivisionReportResource.php:17-78`; `../lazismu-backend/app/Http/Controllers/Api/AssessmentController.php:76-85,155-178`; `../lazismu-backend/routes/api.php:96-147`.
- **Kondisi:** Detail asesmen memuat jawaban snapshot, catatan skor, rincian kehadiran/catatan, narasi wawancara (`family_relations`, `self_description`, dan field terkait), hasil tes, histori pelaku, serta review/promosi. Endpoint baca untuk detail asesmen dan subresource mengizinkan SDA/Kadiv/Manager; scope Kadiv membatasi asesmen ke divisinya.
- **Dampak:** Bila beberapa data tersebut tidak dibutuhkan oleh reviewer tertentu, API tetap mengirimkannya selama role mempunyai hak baca record. Belum ada bukti bahwa role yang dilarang dapat mengakses record di luar scope.
- **Bukti:** `AssessmentController::detailRelations()` memuat `scores`, question snapshots beserta `answer`, `attendance`, `interview`, `tests`, dan `histories`; `DivisionReportResource` mengirim komentar/catatan review serta rekomendasi promosi.
- **Rekomendasi:** Putuskan field yang diperlukan SDA, Kadiv, dan Manager pada setiap status workflow. Pisahkan resource detail sesuai tahap/role atau lakukan field projection di backend, lalu tambahkan test yang memastikan field sensitif yang tidak disetujui tidak ikut respons.
- **Memerlukan keputusan bisnis:** Ya — termasuk hasil tes, data keluarga, jawaban teks, catatan kehadiran/skor, histori, komentar review, dan rekomendasi promosi.

### F-03 — Penanganan Kadiv tanpa divisi tidak seragam pada endpoint baca

- **Tingkat risiko:** LOW, kondisional pada konfigurasi/schema yang menyimpang.
- **Confidence:** 9/10 untuk perbedaan implementasi; tidak ada bukti kebocoran pada skema sumber yang diperiksa.
- **Lokasi:** Query scope di `../lazismu-backend/app/Http/Controllers/Api/EmployeeController.php:35-47,228-236`, `../lazismu-backend/app/Http/Controllers/Api/AssessmentController.php:141-149`, dan controller skor/attendance/interview/test masing-masing pada helper `visibleAssessments`; guard eksplisit ada di `../lazismu-backend/app/Http/Controllers/Api/ReportController.php:32-42` dan `../lazismu-backend/app/Services/Assessment/AssessmentServiceSupport.php:31-53`.
- **Kondisi:** Beberapa query baca memakai `where division_id = user.division_id` tanpa menolak `null` secara eksplisit; endpoint laporan dan workflow menolak Kadiv tanpa divisi dengan 403. Dengan nilai null, query baca tersebut menghasilkan hasil kosong/404 pada skema sekarang, bukan akses global.
- **Dampak:** Perbedaan status respons dapat menyamarkan akun Kadiv yang salah konfigurasi. Jika schema aktual berbeda dan mengizinkan employee tanpa divisi, query `whereNull` berpotensi mengembalikan record yang tidak terasosiasi. Ini belum terbukti terjadi.
- **Bukti pembatas:** SQL sumber menetapkan `employees.division_id NOT NULL` (`../lazismu-backend/lazismu_assessment_revised.sql:379`), schema feature test juga mewajibkannya (`../lazismu-backend/tests/Support/CreatesAssessmentSchema.php:54-57`). `users.division_id` nullable pada SQL sumber (`../lazismu-backend/lazismu_assessment_revised.sql:563`). Database aktual tidak diperiksa.
- **Rekomendasi:** Tambahkan guard eksplisit `division_id !== null` yang konsisten pada seluruh entry point Kadiv dan verifikasi constraint schema yang benar-benar dipakai pada lingkungan target.
- **Memerlukan keputusan bisnis:** Tidak untuk fail-closed; keputusan hanya diperlukan jika status 403 dibanding empty/404 perlu diseragamkan sesuai kontrak API.

## 7. Bukti otorisasi dan pengujian yang tersedia

Feature tests yang relevan ditemukan (sumber test diperiksa, tetapi tidak dieksekusi):

- Employee list/detail Kadiv hanya dalam divisinya dan filter divisi lain ditolak: `../lazismu-backend/tests/Feature/Api/EmployeeApiTest.php:203-237`.
- Manager dapat membaca asesmen lintas divisi, tetapi tidak dapat membuat asesmen: `../lazismu-backend/tests/Feature/Api/AssessmentApiTest.php:283-300`.
- Kadiv menerima 404 untuk asesmen divisi lain dan filter employee lain tidak mengembalikan record: `../lazismu-backend/tests/Feature/Api/AssessmentApiTest.php:267-281`.
- Akses skor/attendance lintas divisi Kadiv diuji dengan 404: `../lazismu-backend/tests/Feature/Api/AssessmentScoringApiTest.php:90` dan `../lazismu-backend/tests/Feature/Api/AssessmentAttendanceApiTest.php:84`.
- Review Kadiv dibatasi ke divisinya, dan Kadiv tidak dapat melakukan penolakan final: `../lazismu-backend/tests/Feature/Api/AssessmentWorkflowApiTest.php:94-149`.
- Report Kadiv tanpa divisi diuji fail-closed: `../lazismu-backend/tests/Feature/Api/DivisionsReportsDashboardApiTest.php:220`.

Test-test tersebut **hanya ditemukan melalui inspeksi source dan tidak dijalankan dalam audit ini**. Oleh sebab itu, hasilnya tidak dinyatakan PASS pada eksekusi saat ini.

## 8. Keputusan bisnis yang masih diperlukan pada audit awal

Pertanyaan 1-4 dan kebijakan metadata teknis sudah dijawab setelah audit awal; keputusan dicatat pada bagian 11. Pertanyaan 5-6 masih terbuka.

5. Apakah semua role boleh melihat daftar nama/kode seluruh divisi melalui `/api/divisions`?
6. Untuk Kadiv yang belum memiliki divisi, apakah seluruh endpoint harus selalu menolak dengan 403 (rekomendasi fail-closed) atau kontrak tertentu tetap mengembalikan empty/404? **Dijawab setelah audit awal: gunakan guard fail-closed 403 untuk endpoint baca terkait.**

## 9. Rekomendasi perbaikan berdasarkan prioritas

1. **P1 — Tetapkan kebijakan field-role** untuk data profil employee dan detail asesmen sebelum perubahan kode; belum ada dasar untuk memutuskan siapa yang harus kehilangan atau tetap memperoleh field tertentu.
2. **P1 — Minimalkan respons API** setelah kebijakan disetujui: resource berbasis kebutuhan per role/tahap, payload selector employee yang ramping, dan endpoint count-only untuk Dashboard.
3. **P2 — Seragamkan fail-closed Kadiv tanpa divisi** di seluruh controller/service, dan tambahkan test regresi untuk list/detail tiap keluarga endpoint.
4. **P2 — Tambahkan test field-level** yang mengunci field yang diizinkan/ditolak berdasarkan role setelah matriks bisnis disepakati.
5. **P3 — Uji integrasi pada test environment terisolasi** untuk memastikan hasil test source sesuai konfigurasi runtime. Jangan gunakan database utama atau akun produksi.

## 10. Bagian yang belum dapat diverifikasi

- Database utama dan database lingkungan lain tidak diakses; skema aktual, isi data, constraint runtime, serta akun Kadiv tanpa divisi tidak diverifikasi.
- Tidak ada request API langsung, browser smoke test, atau tes PHPUnit yang dijalankan.
- Tidak dapat dipastikan dari source apakah pihak operasional memang mengharuskan Kadiv/Manager membaca setiap field yang diekspos.
- Pencarian dokumentasi dilakukan pada `docs/`; tidak ditemukan kebijakan privasi atau matriks akses field-role terpisah pada hasil pencarian yang cocok, namun ini bukan bukti bahwa kebijakan tidak ada di luar dokumen yang diperiksa.
- Frontend menggunakan beberapa payload dari route/navigation state; tidak semua aliran data browser/runtime dapat dibuktikan hanya dari inspeksi statis.

**Batas audit awal:** pada tahap read-only, hanya laporan ini yang dibuat dan kode/configuration/database tidak diubah. Perubahan lanjutan setelah persetujuan eksplisit pengguna dicatat terpisah pada bagian 11; database, `.env`, dan konfigurasi production tetap tidak disentuh.

## 11. Tindak lanjut setelah persetujuan pengguna

Bagian ini adalah catatan historis dari keputusan pertama; kebijakan timestamp berikutnya tercatat pada §12.

Bagian ini mencatat perubahan setelah audit read-only awal. Pengguna memilih F-01 dan F-02 untuk ditindaklanjuti serta memberikan keputusan field-role berikut:

| Area | Keputusan |
|---|---|
| Employee fields untuk Kadiv dan Manager | Semua kategori yang ditawarkan diizinkan: core, kontak, profil, notes, dan riwayat status. SDA tetap mengelola profil employee. Batas akses record tetap: Kadiv hanya divisinya; Manager dan SDA lintas divisi. |
| Metadata teknis employee | Database `id` serta `created_at` dan `updated_at` boleh tetap dikirim kepada Kadiv/Manager dalam scope record masing-masing. |
| Detail asesmen untuk Kadiv | Semua kategori yang ditawarkan diizinkan, termasuk data hubungan keluarga, hasil tes, histori, dan review/promosi. |
| Detail asesmen untuk Manager | Skor, questionnaire/jawaban, attendance, dan interview diizinkan; `family_relations`, hasil tes, serta histori asesmen tidak diizinkan. Komentar review dan data promosi tetap diizinkan agar keputusan final tidak terganggu. |

### Perubahan yang diterapkan

- **F-01 — FIXED untuk overfetch frontend:** ditambahkan endpoint SDA-only `GET /api/employees/count`, yang hanya mengembalikan total, dan `GET /api/employees/options`, yang hanya memilih field yang dipakai oleh selector asesmen. Dashboard SDA sekarang memakai endpoint count; kedua form asesmen memakai endpoint options. Endpoint employee list/detail yang mengirim seluruh field tetap mempertahankan akses yang secara eksplisit diizinkan pengguna.
- **F-02 — Implementasi diterapkan, verifikasi PHPUnit BLOCKED:** response detail asesmen Manager tidak memuat `family_relations`, hasil tes, atau histories; endpoint khusus hasil tes kini hanya dapat dibaca SDA/Kadiv. Resource interview juga menghilangkan `family_relations` bagi Manager. Review dan promosi pada report tidak dibatasi.
- **F-03 — OPEN pada saat itu:** guard eksplisit untuk Kadiv tanpa divisi belum diseragamkan pada semua endpoint baca. Status berikutnya: FIXED, lihat §12.

### File yang diubah

- `../lazismu-backend/app/Http/Resources/Api/EmployeeOptionResource.php`
- `../lazismu-backend/app/Http/Controllers/Api/EmployeeController.php`
- `../lazismu-backend/routes/api.php`
- `../lazismu-backend/app/Http/Controllers/Api/AssessmentController.php`
- `../lazismu-backend/app/Http/Resources/Api/AssessmentResource.php`
- `../lazismu-backend/app/Http/Resources/Api/AssessmentInterviewResource.php`
- `../lazismu-backend/tests/Feature/Api/EmployeeApiTest.php`
- `../lazismu-backend/tests/Feature/Api/AssessmentApiTest.php`
- `../lazismu-backend/tests/Feature/Api/AssessmentInterviewApiTest.php`
- `../lazismu-backend/tests/Feature/Api/AssessmentTestApiTest.php`
- `../lazizmu-frontend/src/services/api.js`
- `../lazizmu-frontend/src/pages/sda/Dashboard.jsx`
- `../lazizmu-frontend/src/pages/sda/FormPenilaian.jsx`
- `../lazizmu-frontend/src/pages/sda/FormulirAsesmen.jsx`

### Verifikasi perubahan

| Pemeriksaan | Hasil |
|---|---|
| ESLint frontend | PASS — `npm run lint -- src/services/api.js src/pages/sda/Dashboard.jsx src/pages/sda/FormPenilaian.jsx src/pages/sda/FormulirAsesmen.jsx` (script juga memeriksa `.`). |
| Frontend production build | PASS — `npm run build` dengan environment sementara `VITE_API_BASE_URL=http://127.0.0.1:8000`. Ini placeholder lokal untuk build, bukan domain production; `.env` dan konfigurasi production tidak diubah. |
| PHPUnit API regression tests | BLOCKED — PHP CLI tidak tersedia pada PATH; Docker CLI ditemukan tetapi Docker daemon tidak berjalan. Tidak ada test yang dijalankan. `phpunit.xml` mengatur `DB_CONNECTION=sqlite` dan `DB_DATABASE=:memory:`, tetapi konfigurasi itu belum dapat dieksekusi. |
| Laravel Pint / PHP syntax check | BLOCKED — membutuhkan PHP CLI yang tidak tersedia. |
| API live / browser / database | NOT VERIFIED — tidak ada request live atau perubahan database. |

## 12. Addendum kebijakan dan verifikasi terkini

Instruksi sesudah bagian 11 menetapkan kebijakan employee yang berlaku sekarang:

| Field | SDA | Kadiv | Manager |
|---|---|---|---|
| `id` | Tampilkan | Tampilkan | Tampilkan |
| `created_at`, `updated_at` | Tampilkan | Sembunyikan | Sembunyikan |

Kebijakan ini menggantikan baris metadata pada tabel keputusan §11; fakta bahwa keputusan sebelumnya pernah mengizinkan timestamp tetap dicatat sebagai riwayat. Source saat ini menerapkan aturan tersebut pada resource employee, nested employee assessment/report, dan endpoint lain yang memakai resource. Endpoint employee options mengirim timestamp hanya melalui route SDA-only. Regression test mencakup employee list/detail dan nested report/assessment.

AUD-01 kini **FIXED**: `ensureKadivHasAssignedDivision()` menolak Kadiv tanpa divisi pada query baca terkait, termasuk report dan daftar divisi, dan tes fail-closed dipertahankan. Setelah keputusan pengguna bahwa Kadiv hanya boleh melihat divisinya sendiri, `GET /api/divisions` juga memfilter hasil Kadiv ke divisinya; SDA/Manager tetap melihat seluruh divisi aktif.

Verifikasi suite default terbaru: **PASS — 330 tests, 2.141 assertions** menggunakan konfigurasi `phpunit.xml` dan SQLite `:memory:`. Test terarah daftar divisi lulus 10/10; sebelum perbaikan, tes baru mereproduksi akses lintas-divisi dan respons 200 bagi Kadiv tanpa divisi. Hasil ini memverifikasi feature tests dalam lingkungan terisolasi, bukan koneksi atau perilaku MySQL/API live. Detail test terkini dan batas verifikasi ada pada [IMPLEMENTATION_PROGRESS_REPORT.md](../project/IMPLEMENTATION_PROGRESS_REPORT.md).

Database utama, `.env`, konfigurasi production, dependency, serta data tidak disentuh. Build menghasilkan output frontend lokal dengan placeholder API; output tersebut tidak boleh dipakai untuk deployment.
