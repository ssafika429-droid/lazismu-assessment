# Post-Implementation Security Regression Audit — Lazismu

## 1. Ringkasan eksekutif

Audit source-only pascaimplementasi BPAR-01/BPAR-02 tidak mengonfirmasi kebocoran data employee atau assessment pada jalur response yang ditinjau. Pembatasan timestamp employee untuk non-SDA dan pembatasan kategori assessment Manager tampak konsisten pada resource dan endpoint yang diperiksa.

Audit awal menemukan guard fail-closed yang tidak konsisten ketika akun Kadiv tidak memiliki `division_id`. Setelah persetujuan pengguna, guard bersama ditambahkan pada endpoint baca terkait dan regresi terarah lulus. SQL final mendefinisikan `employees.division_id` sebagai NOT NULL, sehingga record employee tanpa divisi tidak dapat dibuat pada skema tersebut; database utama tidak diperiksa dan kemungkinan schema drift tetap di luar verifikasi.

Tidak ada akses ke database utama, API live, atau browser. PHPUnit terarah dijalankan hanya dengan konfigurasi `phpunit.xml` yang memaksa SQLite `:memory:`. Hasil itu membuktikan regresi pada test environment terisolasi, bukan perilaku runtime terhadap MySQL produksi.

## 2. Ruang lingkup dan metode

Pemeriksaan read-only meliputi:

- Serialisasi employee langsung, employee option, nested employee pada assessment dan report.
- Endpoint assessment, skor, attendance, interview, test, dashboard, report, review, promotion, dan workflow.
- Role SDA, Kadiv, Manager, pembatasan divisi, serta alur perubahan status dan skor.
- Pemanggilan data oleh halaman frontend SDA, Kadiv, dan Manager yang diminta.

Pada audit awal—sebelum tindak lanjut AUD-01—tidak dilakukan akses ke database `lazismu_assessment`, operasi SQL, migration, seeder, PHPUnit, API live, atau browser/E2E. Setelah perbaikan AUD-01 disetujui, PHPUnit terisolasi dijalankan; hasilnya dicatat pada §10. Tidak ada API live atau browser/E2E. Audit tidak membandingkan diff Git karena workspace tidak memiliki repository Git.

## 3. Hasil audit per area

| Area | Status | Bukti / batasan |
|---|---|---|
| ID employee | PASS — source review | Resource employee dan nested resource tetap menyertakan `id`; tidak ditemukan perubahan yang menghilangkan ID untuk role tertentu. |
| Timestamp employee | PASS — source review | `EmployeeResource` dan nested employee pada assessment/report hanya menambahkan `created_at`/`updated_at` untuk SDA. Employee options mengirim timestamp tetapi endpoint options dibatasi ke SDA pada routing yang diperiksa. |
| Assessment Manager | PASS — source review | Detail Manager tidak eager-load `tests` dan `histories`; `family_relations` dikeluarkan dari serializer interview. Route hasil test tidak tersedia untuk Manager. Scores, questionnaire, attendance, interview non-family, review, dan promotion tetap tersedia melalui resource terkait. |
| Hak akses skor | PASS — source review | Penyimpanan/koreksi skor dibatasi ke SDA pada request/service; Kadiv dan Manager hanya membaca skor melalui jalur yang ditinjau. |
| Scope divisi Kadiv | PASS — source + isolated tests | Guard fail-closed kini digunakan oleh endpoint baca terkait; tes terarah mencakup employee, assessment, nested read, dan report. |
| Akses lintas divisi Manager dan SDA | PASS — source review | Query review/report tidak menerapkan scope divisi untuk Manager; akses lintas divisi SDA sesuai pola route/service yang diperiksa. Tidak ada uji runtime. |
| Workflow dan transaksi | PASS — source review | Perubahan status review/submit/close berjalan dalam transaksi, assessment dikunci sebelum transisi, aksi dan status dibatasi per role, dan create memeriksa duplikasi dalam transaksi yang menggunakan lock. Uji konkurensi MySQL/API tidak dijalankan. |
| Frontend | PASS — source review terbatas | Tidak ditemukan penggunaan Manager atas data keluarga, hasil tes, atau histori assessment yang disembunyikan. Tidak ada bukti browser/runtime pada audit ini. |

## 4. Matriks kebijakan yang diperiksa

### Employee

| Field/kategori | SDA | Kadiv | Manager | Status source review |
|---|---|---|---|---|
| `id` | Tersedia | Tersedia | Tersedia | PASS |
| `created_at`, `updated_at` employee | Tersedia | Tidak diserialisasi pada resource employee/nested | Tidak diserialisasi pada resource employee/nested | PASS |
| Data employee lain yang digunakan resource | Tersedia sesuai endpoint | Tersedia sesuai endpoint dan scope divisi | Tersedia sesuai endpoint | Tidak ada kebocoran baru yang terkonfirmasi pada jalur yang ditinjau; kebijakan per-field di luar timestamp tetap mengikuti keputusan sebelumnya. |

### Assessment

| Kategori | SDA | Kadiv | Manager | Status source review |
|---|---|---|---|---|
| Scores, questionnaire, attendance | Tersedia | Tersedia dalam scope divisi | Tersedia | PASS |
| Interview non-family | Tersedia | Tersedia dalam scope divisi | Tersedia | PASS |
| `family_relations` | Tersedia sesuai kewenangan | Tersedia sesuai kewenangan | Tidak diserialisasi | PASS |
| `test_results` | Tersedia sesuai kewenangan | Tersedia sesuai kewenangan dan route | Tidak tersedia melalui route Manager; tidak dimuat pada detail Manager | PASS |
| `history` | Tersedia sesuai kewenangan | Tersedia sesuai kewenangan dan scope | Tidak dimuat pada detail Manager | PASS |
| Manager review dan promotion | Sesuai endpoint | Sesuai endpoint dan scope | Tersedia | PASS |

Matriks ini merekam implementasi yang terlihat pada source, bukan persetujuan kebijakan tambahan atau hasil request API live.

## 5. Temuan

### AUD-01 — Query baca Kadiv tidak fail-closed saat divisi kosong

- **Severity:** MEDIUM
- **Confidence:** 8/10
- **Status audit awal:** WARNING — kondisi data produksi belum diverifikasi
- **Status setelah tindak lanjut:** FIXED — guard source dan tes SQLite terisolasi tersedia
- **Kategori:** Risiko akses lintas divisi / broken access control
- **Keputusan saat ini:** guard fail-closed untuk Kadiv tanpa `division_id` telah disetujui dan diterapkan; endpoint terkait mengembalikan 403. Pada audit awal keputusan tersebut masih menunggu konfirmasi.

**Lokasi bukti**

- [EmployeeController.php](../../lazismu-backend/app/Http/Controllers/Api/EmployeeController.php#L35): filter daftar employee memakai nilai `division_id` user; [EmployeeController.php](../../lazismu-backend/app/Http/Controllers/Api/EmployeeController.php#L238) menerapkan pola serupa untuk detail.
- [AssessmentController.php](../../lazismu-backend/app/Http/Controllers/Api/AssessmentController.php#L141): scope detail/list assessment untuk Kadiv.
- [AssessmentScoreController.php](../../lazismu-backend/app/Http/Controllers/Api/AssessmentScoreController.php#L196), [AssessmentAttendanceController.php](../../lazismu-backend/app/Http/Controllers/Api/AssessmentAttendanceController.php#L48), [AssessmentInterviewController.php](../../lazismu-backend/app/Http/Controllers/Api/AssessmentInterviewController.php#L48), dan [AssessmentTestController.php](../../lazismu-backend/app/Http/Controllers/Api/AssessmentTestController.php#L48): query baca terkait assessment menerapkan filter divisi dengan pola sama.
- [ReportController.php](../../lazismu-backend/app/Http/Controllers/Api/ReportController.php#L42): pembanding; endpoint laporan secara eksplisit menolak Kadiv tanpa divisi.

**Kondisi saat audit awal:** Query-query tersebut membatasi `employee.division_id` dengan `$user->division_id`, tetapi tidak menolak Kadiv ketika nilai tersebut `null`. Jika ada employee dengan `division_id = null`, query dapat mengembalikan employee/assessment yang tidak terikat ke divisi. ReportController sudah memiliki guard khusus saat itu. File SQL final mendefinisikan `employees.division_id` NOT NULL; kondisi employee tanpa divisi karenanya tidak berlaku pada skema final yang diperiksa, tetapi database utama dan kemungkinan schema drift tidak diverifikasi.

**Dampak:** Kemungkinan disclosure employee dan data assessment yang tidak memiliki divisi kepada Kadiv tanpa penugasan divisi. Ini bukan bukti bahwa ada data tanpa divisi atau bahwa kebocoran pernah terjadi.

**Tindak lanjut:** Guard fail-closed kini diterapkan konsisten pada endpoint baca Kadiv ketika `division_id` kosong. Pengujian terisolasi memverifikasi list/detail employee, list/detail/questionnaire assessment, scores, attendance, interview, test, serta report. Tidak ada record tanpa divisi yang dibuat; skema SQL final melarangnya.

## 6. Workflow, transaksi, dan retry

Source menunjukkan workflow mengunci assessment sebelum transisi dan menggunakan validasi role/status untuk review, revisi, penolakan final, serta penutupan. Kadiv hanya memiliki aksi review yang sesuai tahapnya; final reject dan close berada pada jalur Manager. Create assessment melakukan pemeriksaan duplikasi kombinasi employee/jenis/periode di dalam transaksi yang juga memperoleh lock.

Tidak ditemukan bukti source bahwa retry request create dapat membuat dua assessment untuk kombinasi yang sama pada jalur normal. Namun, perilaku konkurensi MySQL dan kegagalan response setelah commit tidak diuji selama audit ini. Karena itu, ketahanan runtime terhadap race/retry berstatus **NOT VERIFIED**.

## 7. Regresi frontend

Source review pada halaman dashboard, formulir assessment, persetujuan, pengajuan promosi, dan report tidak menemukan referensi Manager terhadap `family_relations`, `test_results`, atau `history` yang sengaja disembunyikan. Data review dan promotion tetap tersedia pada resource report yang digunakan halaman Manager.

Tidak ada API/browser/E2E yang dijalankan, sehingga tampilan, perilaku pagination, dan kebutuhan data aktual di runtime berstatus **NOT VERIFIED**. Tidak ada klaim bahwa integrasi frontend telah diuji langsung.

## 8. Prioritas tindak lanjut

1. **P2 — AUD-01:** Selesai pada source; pertahankan guard dan tes fail-closed untuk Kadiv tanpa `division_id`.
2. Jalankan API integration test tambahan dalam database pengujian terisolasi untuk IDOR lintas divisi, hak skor, dan kategori response Manager.
3. Jalankan browser/E2E setelah API integration test lulus; verifikasi halaman report, persetujuan, promosi, dan dashboard menggunakan response aktual.
4. Uji konkurensi create/retry terhadap MySQL pengujian terisolasi; jangan arahkan pengujian ke database utama.

## 9. Kesiapan integrasi

Backend **layak memasuki tahap API/browser integration testing dalam lingkungan terisolasi**. Audit ini **tidak** menyatakan kesiapan produksi atau membuktikan perilaku runtime di MySQL/browser.

## 10. Tindak lanjut setelah persetujuan perbaikan

Perbaikan AUD-01 dilakukan setelah pengguna memilih temuan tersebut untuk ditangani:

- Menambahkan `ensureKadivHasAssignedDivision()` pada [Controller.php](../../lazismu-backend/app/Http/Controllers/Controller.php#L10).
- Menggunakan guard pada employee list/detail, assessment list/detail/questionnaire, scores, attendance, interview, test, dan reports. Request ditolak dengan HTTP 403 sebelum query scope/resource dijalankan; implicit route binding dapat tetap melakukan lookup model berdasarkan ID, tetapi respons tidak mengembalikan datanya.
- Menambahkan regression test pada [EmployeeApiTest.php](../../lazismu-backend/tests/Feature/Api/EmployeeApiTest.php) dan [AssessmentApiTest.php](../../lazismu-backend/tests/Feature/Api/AssessmentApiTest.php). Tes report yang sudah ada tetap diverifikasi.
- Test RED sebelum perbaikan: employee list dan assessment list masing-masing mengembalikan 200, bukan 403.

**Verifikasi setelah perbaikan:**

| Pemeriksaan | Hasil |
|---|---|
| PHPUnit `EmployeeApiTest.php` | PASS — 17 tests, 91 assertions |
| PHPUnit `AssessmentApiTest.php` | PASS — 25 tests, 165 assertions |
| PHPUnit `AssessmentScoringApiTest.php` | PASS — 23 tests, 104 assertions |
| PHPUnit `AssessmentAttendanceApiTest.php` | PASS — 19 tests, 75 assertions |
| PHPUnit `AssessmentInterviewApiTest.php` | PASS — 10 tests, 49 assertions |
| PHPUnit `AssessmentTestApiTest.php` | PASS — 10 tests, 46 assertions |
| PHPUnit `DivisionsReportsDashboardApiTest.php` | PASS — 7 tests, 61 assertions |
| PHP syntax check | PASS — 10 file PHP yang berubah |
| Laravel Pint `--test` | PASS — 10 file PHP yang berubah |

Semua PHPUnit dijalankan terpisah memakai `phpunit.xml` secara eksplisit; konfigurasi tersebut memaksa `DB_CONNECTION=sqlite`, `DB_DATABASE=:memory:`, dan `DB_URL` kosong. Tidak membaca `.env`, tidak menggunakan `phpunit.mysql.xml`, tidak menjalankan migration/seeder terhadap database utama, dan tidak mengakses database utama. Suite PHPUnit penuh, tes MySQL, API server langsung, dan browser/E2E tidak dijalankan.

File yang diubah pada tindak lanjut: [Controller.php](../../lazismu-backend/app/Http/Controllers/Controller.php), [EmployeeController.php](../../lazismu-backend/app/Http/Controllers/Api/EmployeeController.php), [AssessmentController.php](../../lazismu-backend/app/Http/Controllers/Api/AssessmentController.php), [AssessmentScoreController.php](../../lazismu-backend/app/Http/Controllers/Api/AssessmentScoreController.php), [AssessmentAttendanceController.php](../../lazismu-backend/app/Http/Controllers/Api/AssessmentAttendanceController.php), [AssessmentInterviewController.php](../../lazismu-backend/app/Http/Controllers/Api/AssessmentInterviewController.php), [AssessmentTestController.php](../../lazismu-backend/app/Http/Controllers/Api/AssessmentTestController.php), [ReportController.php](../../lazismu-backend/app/Http/Controllers/Api/ReportController.php), [EmployeeApiTest.php](../../lazismu-backend/tests/Feature/Api/EmployeeApiTest.php), dan [AssessmentApiTest.php](../../lazismu-backend/tests/Feature/Api/AssessmentApiTest.php). Tidak ada perubahan pada frontend, konfigurasi, migration, seeder, atau database.

## 11. Rekonsiliasi kronologi dan verifikasi terbaru

Bagian 2 mencatat batas audit source-only awal; bagian 10 mencatat test yang baru dijalankan setelah AUD-01 diperbaiki. Kedua catatan berlaku pada tahap yang berbeda, bukan hasil yang saling bertentangan.

Verifikasi berikutnya pada 1 Desember 2026 menjalankan ulang suite default dengan `phpunit.xml`: **PASS — 330 tests, 2.141 assertions, exit code 0**. Suite tetap memakai SQLite `:memory:` dan mengecualikan dua suite MySQL. PHP syntax check lulus pada 164 file. Pint `--test` pada dua file PHP yang berubah untuk scope direktori divisi lulus; pemeriksaan Pint lebih luas tetap melaporkan ketidaksesuaian format pada file-file lain tanpa mengubahnya. Regression test kini juga memastikan Kadiv hanya melihat divisinya, Kadiv tanpa divisi ditolak, dan SDA/Manager tetap melihat seluruh divisi aktif. Rincian terbaru dicatat pada [IMPLEMENTATION_PROGRESS_REPORT.md](../project/IMPLEMENTATION_PROGRESS_REPORT.md). Database utama tetap tidak diakses.

