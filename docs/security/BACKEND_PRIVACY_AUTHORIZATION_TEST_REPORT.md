# Backend Privacy & Role Authorization Verification Report

Tanggal pemeriksaan: 2026-12-01  
Backend: `D:\lazismu-assessment\lazismu-backend`

> **Pembaruan implementasi:** bagian 1–10 mencatat baseline sebelum perbaikan. Hasil dan status terbaru ada pada bagian 11 dan menggantikan status awal untuk BPAR-01/BPAR-02.

## 1. Ringkasan eksekutif

Pemeriksaan dilakukan read-only. Tidak ada source, konfigurasi, `.env`, migration, seeder, atau database yang diubah. Isi `.env` utama tidak dibaca. PHPUnit hanya dijalankan setelah preflight membuktikan konfigurasi `phpunit.xml` memaksa SQLite `:memory:` dan test terkait secara eksplisit menyiapkan schema SQLite.

Hasil utama:

- **FAIL — privasi field employee:** `EmployeeResource` selalu mengirim `created_at` dan `updated_at`. Route employee list/detail mengizinkan SDA, Kadiv, dan Manager, sehingga timestamp saat ini juga dikirim kepada Kadiv dan Manager, bertentangan dengan kebijakan yang diberikan.
- **FAIL — regresi detail asesmen:** `AssessmentController::detailRelations()` memberi string `'tests'` sebagai constraint eager-load. Tiga test di `AssessmentApiTest.php` gagal dengan `Call to undefined function tests()`. Kegagalan mencakup detail SDA, detail Kadiv, dan pembuatan asesmen SDA.
- Seluruh **164 file PHP** pada direktori backend yang diperiksa lulus `php -l`.
- Pint `--test` melaporkan dua ketidaksesuaian format; file tidak diformat atau diubah.
- Tiga dari empat test terarah lulus. Karena `AssessmentApiTest.php` gagal, PHPUnit suite penuh **tidak dijalankan**.

## 2. Keamanan konfigurasi pengujian

### Pemeriksaan dan bukti

| Pemeriksaan | Hasil |
|---|---|
| `.env` utama | Tidak dibaca. Tidak diubah. |
| `.env.testing` | Hanya nilai koneksi relevan yang diperiksa, tanpa mencetak credential. Menyatakan `APP_ENV=testing` dan `DB_CONNECTION=mysql_testing`. |
| `phpunit.xml` | Env PHPUnit `force="true"` menetapkan `DB_CONNECTION=sqlite`, `DB_DATABASE=:memory:`, `DB_URL` kosong, dan host/port MySQL pengaman `192.0.2.1:1`. |
| `tests/bootstrap.php` | Hanya mengatur path cache konfigurasi acak di temp dan memuat autoloader; tidak mengalihkan koneksi database. |
| Test base dan trait target | Keempat file test memakai `Tests\TestCase` dan trait `CreatesAssessmentSchema`; trait memanggil `config(['database.default' => 'sqlite'])`, `DB::setDefaultConnection('sqlite')`, `DB::purge('sqlite')`, kemudian membuat schema lewat `Schema::connection('sqlite')`. |
| PHP Laragon | PHP 8.3.26 tersedia; extension `pdo_sqlite` dan `pdo_mysql` tersedia. |
| Konfigurasi MySQL lain | `config/database.php` menetapkan koneksi `mysql_testing` ke database terpisah bernama `lazismu_assessment_testing`. Konfigurasi `phpunit.mysql.xml` memang memilih koneksi ini, tetapi **tidak digunakan** dalam test yang dijalankan. |

### Keputusan gerbang keamanan

**PASS untuk test terarah yang dijalankan dengan `--configuration phpunit.xml`.** Kombinasi nilai paksa PHPUnit dan trait test mengunci koneksi target ke SQLite in-memory; nilai `mysql_testing` dari `.env.testing` tidak menjadi koneksi default test ini. Nama environment `testing` sendiri tidak dipakai sebagai bukti isolasi.

Tidak ada koneksi atau query ke `lazismu_assessment`. Tidak ada operasi database manual. PHPUnit menjalankan fixture/schema dan operasi yang merupakan bagian test hanya di SQLite in-memory. Pengujian MySQL tidak dijalankan.

## 3. Verifikasi kebijakan field employee

### Hasil source review

| Field | SDA | Kadiv | Manager | Temuan |
|---|---|---|---|---|
| `id` | Tersedia | Tersedia pada endpoint employee read | Tersedia pada endpoint employee read | **PASS secara source:** `EmployeeResource` mengirim ID tanpa membedakan role. |
| `created_at` | Tersedia | Tersedia saat ini | Tersedia saat ini | **FAIL:** `EmployeeResource` mengirim field ini tanpa filter role, meskipun kebijakan melarangnya untuk Kadiv/Manager. |
| `updated_at` | Tersedia | Tersedia saat ini | Tersedia saat ini | **FAIL:** sama seperti `created_at`. |

Route `GET /api/employees` dan `GET /api/employees/{employee}` mengizinkan ketiga role, dan keduanya menggunakan `EmployeeResource`; timestamp karena itu terekspos pada list dan detail Kadiv/Manager. Create/update juga memakai resource tersebut, tetapi route write hanya SDA.

`EmployeeOptionResource` tidak menyertakan timestamp dan endpoint options/count dibatasi SDA. `AssessmentResource` serta `DivisionReportResource` menampilkan nested employee ID, tetapi tidak menampilkan timestamp employee. Tidak ditemukan kebocoran timestamp employee melalui endpoint dashboard, selector, report, atau nested assessment lain yang diperiksa.

### Cakupan test untuk kebijakan field

Test employee options memeriksa `created_at` tidak ada dalam payload options. Test yang dijalankan tidak memverifikasi bahwa timestamp ada untuk SDA dan tidak ada untuk Kadiv/Manager pada employee list/detail. Karena itu, hasil PHPUnit yang lulus pada `EmployeeApiTest.php` tidak membuktikan kebijakan role-specific timestamp terpenuhi.

## 4. Verifikasi data assessment dan otorisasi

### Manager

Source menunjukkan:

- Detail assessment tidak eager-load `tests` dan `histories` untuk Manager. `AssessmentResource` hanya menyerialisasi relasi yang telah dimuat.
- `family_relations` dihilangkan dari nested interview pada `AssessmentResource` dan dari endpoint wawancara langsung.
- Route GET hasil tes hanya mengizinkan SDA/Kadiv, bukan Manager.
- Scores, questionnaire, attendance, serta field interview non-family tersedia pada resource detail untuk Manager.
- Report resource menyediakan `manager_review` dan `promotion_detail`; controller laporan mengizinkan Manager lintas divisi.
- Workflow review mengembalikan model assessment tanpa eager-load tes/histori secara global; model `Assessment` tidak memiliki `$with` global.

**Hasil:** pembatasan keluarga/tes/histori dan field Manager yang diizinkan sesuai secara source. Feature test Manager pada detail assessment dan endpoint interview/test termasuk di suite terarah; assertions yang relevan lulus. Tidak dilakukan browser atau API live test. Keberadaan resource dan route tidak membuktikan setiap skenario bisnis selain yang diuji.

### Kadiv dan scope divisi

- Employee list memfilter `division_id` ke divisi Kadiv; parameter divisi yang berbeda ditolak. Detail employee memakai query yang sama untuk visibility.
- Assessment list/detail/questionnaire, scores, attendance, interview, test, dan report menerapkan scope employee division untuk Kadiv.
- Manager tidak diberi scope divisi pada query baca tersebut, selaras dengan kebijakan akses lintas-divisi Manager.
- Test employee lintas-divisi lulus. Test assessment detail Kadiv gagal sebelum assertion akses detail selesai karena error eager-load di bagian berikut; source filter terlihat, tetapi hasil runtime untuk detail Kadiv **tidak terverifikasi**.

## 5. Pemeriksaan sintaks PHP

**PASS.** `php -l` dijalankan pada 164 file PHP dalam `app`, `bootstrap`, `config`, `database`, `routes`, dan `tests`.

- File diperiksa: 164
- Lulus: 164
- Gagal: 0

## 6. Hasil Laravel Pint

Pint dijalankan hanya dengan `--test` dari root backend pada 12 file relevan; tidak ada file yang diubah.

**FAIL — pemeriksaan format menemukan:**

- `app/Http/Resources/Api/EmployeeOptionResource.php`: fixer `line_ending`.
- `routes/api.php`: fixer `ordered_imports`.

Percobaan awal dari direktori kerja yang salah tidak dapat membaca path relatif. Pemeriksaan kemudian diulang dari root backend; hasil di atas adalah hasil run yang benar.

## 7. Hasil test terarah

Setiap file dijalankan terpisah melalui PHP Laragon dengan konfigurasi eksplisit `phpunit.xml`.

| File test | Hasil | Ringkasan | Exit code |
|---|---|---:|---:|
| `tests/Feature/Api/EmployeeApiTest.php` | PASS | 16 test, 16 lulus, 65 assertions | 0 |
| `tests/Feature/Api/AssessmentApiTest.php` | FAIL | 24 test; 20 lulus, 3 gagal; 112 assertions | 2 |
| `tests/Feature/Api/AssessmentInterviewApiTest.php` | PASS | 10 test, 10 lulus, 49 assertions | 0 |
| `tests/Feature/Api/AssessmentTestApiTest.php` | PASS | 10 test, 10 lulus, 46 assertions | 0 |

### Analisis kegagalan `AssessmentApiTest.php`

Tiga kegagalan memiliki akar yang sama: `AssessmentController::detailRelations()` mengisi `$relations['tests'] = 'tests'`, lalu meneruskan array itu ke eager-load. Laravel memperlakukan nilai string tersebut sebagai constraint yang harus dipanggil dan menghasilkan:

```text
Error: Call to undefined function tests()
```

Test yang gagal:

1. `test_sda_can_view_assessment_details_and_available_relations`
2. `test_kadiv_can_list_and_view_assessments_within_their_division`
3. `test_sda_can_create_assessment_with_automatically_generated_code`

Kegagalan ketiga terjadi setelah `AssessmentService::create()` mengembalikan hasil transaksi dan controller memanggil `load(detailRelations(...))`. Dengan demikian, request create dapat berakhir HTTP 500 setelah proses create berhasil; pemanggil tidak boleh menganggap 500 berarti asesmen tidak tersimpan, dan retry dapat berisiko membuat duplikasi. Dampak persistensi pada run tidak diuji terpisah.

Ini adalah **temuan implementasi yang terbukti oleh output PHPUnit**, bukan sekadar kekurangan test. Source tidak diubah sesuai batas izin.

## 8. Regression test penuh

**BLOCKED / tidak dijalankan.** Sesuai instruksi, test terarah yang gagal harus dianalisis sebelum regression suite penuh. Akar kegagalan ditemukan pada eager-load relasi `tests`; tidak ada perubahan source atau konfigurasi yang dilakukan, sehingga kondisi belum diperbaiki.

## 9. Temuan dan risiko tersisa

| ID | Status | Area | Lokasi | Dampak / tindakan yang disarankan |
|---|---|---|---|---|
| BPAR-01 | FAIL | Privacy / Employee | `EmployeeResource.php:45-46`; route `api.php:83,86` | `created_at` dan `updated_at` diberikan ke Kadiv/Manager. Sesuaikan serialization berdasarkan role setelah perubahan kode diizinkan, dan tambah regression test untuk SDA vs Kadiv/Manager. |
| BPAR-02 | FAIL | Assessment / API | `AssessmentController.php:155-172`, khususnya baris 171; `AssessmentController.php:126` | String constraint eager-load menyebabkan 500 pada detail SDA/Kadiv dan create SDA. Perbaiki bentuk eager-load saat izin diberikan, lalu verifikasi transaksi/persistensi create dan jalankan ulang test terkait. |
| BPAR-03 | WARNING | QA / Authorization | `EmployeeApiTest.php` dan `AssessmentApiTest.php` | Belum ada assertion role-specific untuk timestamp employee; akses runtime detail Kadiv belum lolos karena BPAR-02. Tambahkan test setelah perubahan diizinkan. |
| BPAR-04 | WARNING | QA / Style | `EmployeeOptionResource.php`, `routes/api.php` | Pint `--test` menemukan line ending dan urutan import; belum diformat karena mode read-only. |
| BPAR-05 | NOT VERIFIED | Integration | Tidak dilakukan | Tidak ada browser smoke test, API live test, atau verifikasi koneksi MySQL. Bukan bukti kegagalan koneksi; pengujian tersebut di luar cakupan aman ini. |

## 10. Batasan dan perubahan yang dilakukan

- Hanya laporan ini yang dibuat.
- Tidak ada source code, `.env`, `.env.testing`, `phpunit.xml`, konfigurasi, dependency, migration, seeder, atau frontend yang diubah.
- Database utama `lazismu_assessment` tidak dihubungi. Kondisi database di luar proses ini tidak diperiksa.
- Tidak ada test suite penuh karena satu test terarah gagal.
- Tidak ada pengujian browser, autentikasi ke backend hidup, atau integrasi MySQL.

## 11. Implementasi dan verifikasi tindak lanjut

### Akar penyebab dan perubahan

| Temuan | Akar penyebab | Perbaikan |
|---|---|---|
| BPAR-01 | `AssessmentController::detailRelations()` menyimpan relasi biasa `tests` sebagai pasangan key/value `['tests' => 'tests']`. Eloquent memperlakukan nilai sebagai callable constraint dan mencoba memanggil fungsi PHP `tests()`. Kegagalan muncul pada GET detail dan POST create saat controller eager-load response setelah service menyelesaikan transaksi. | Ubah relasi menjadi anggota list eager-load (`$relations[] = 'tests'`), mempertahankan relasi tes untuk SDA/Kadiv dan tetap tidak memuatnya bagi Manager. Guard duplikasi asesmen yang sudah ada tetap menolak kombinasi employee/jenis/periode yang sama; test duplikasi tetap lulus. |
| BPAR-02 | Serializer employee penuh menampilkan timestamp tanpa mengecek role. Serializer nested employee pada assessment/report mempunyai array terpisah dan tidak menerapkan kebijakan timestamp. | `EmployeeResource` menampilkan timestamp hanya bagi SDA, sambil mempertahankan `id` untuk semua role. `EmployeeOptionResource` (endpoint SDA-only), nested assessment, dan nested report menyertakan timestamp untuk SDA. Kolom timestamp diikutkan pada select yang relevan; Kadiv/Manager tidak menerima field tersebut. Role dimuat sekali secara lazy dan digunakan ulang agar serialization collection tidak menjalankan query role berulang per record. |

### File yang diubah

**Backend source**

- `app/Http/Controllers/Api/AssessmentController.php`
- `app/Http/Resources/Api/EmployeeResource.php`
- `app/Http/Resources/Api/EmployeeOptionResource.php`
- `app/Http/Controllers/Api/EmployeeController.php`
- `app/Http/Resources/Api/AssessmentResource.php`
- `app/Http/Controllers/Api/ReportController.php`
- `app/Http/Resources/Api/DivisionReportResource.php`

**Regression tests**

- `tests/Feature/Api/EmployeeApiTest.php`
- `tests/Feature/Api/AssessmentApiTest.php`
- `tests/Feature/Api/DivisionsReportsDashboardApiTest.php`

Laporan ini juga diperbarui. Tidak ada perubahan pada `.env`, `.env.testing`, `phpunit.xml`, `config/database.php`, migration, seeder, frontend, atau skema/database.

### Regression test yang ditambahkan/disesuaikan

- Employee list, detail, create, dan options menguji `id` serta timestamp SDA.
- Employee list/detail menguji `id` tetap ada dan kedua timestamp tidak ada untuk Kadiv/Manager.
- Nested assessment menguji timestamp SDA serta penghilangan timestamp Kadiv/Manager; test manager tetap memverifikasi `family_relations`, tes, dan histori tidak dikirim.
- Nested report menguji timestamp hanya untuk SDA dan memastikan Kadiv tetap dibatasi pada divisinya.
- Test pembuatan asesmen menguji response sukses; test kombinasi asesmen duplikat yang telah ada memverifikasi retry kombinasi yang sama ditolak dengan 422.

### Pemeriksaan final

Konfigurasi PHPUnit diperiksa ulang sebelum eksekusi: `DB_CONNECTION=sqlite`, `DB_DATABASE=:memory:`, `DB_URL` kosong, dan nilai PHPUnit dipaksa. Semua perintah PHPUnit menggunakan `--configuration phpunit.xml`; `phpunit.mysql.xml` tidak digunakan.

| Pemeriksaan | Hasil | Exit code |
|---|---|---:|
| `php -l` pada seluruh 10 file PHP yang diubah | PASS, 10/10 | 0 |
| Laravel Pint `--test` pada 10 file yang diubah | WARNING/FAIL format: `EmployeeOptionResource.php` masih memiliki fixer `line_ending`. Tidak dilakukan auto-format. | 1 |
| `EmployeeApiTest.php` | PASS, 16 test, 89 assertions | 0 |
| `AssessmentApiTest.php` | PASS, 24 test, 158 assertions | 0 |
| `AssessmentInterviewApiTest.php` | PASS, 10 test, 49 assertions | 0 |
| `AssessmentTestApiTest.php` | PASS, 10 test, 46 assertions | 0 |
| `DivisionsReportsDashboardApiTest.php` (tambahan karena nested report berubah) | PASS, 7 test, 61 assertions | 0 |
| PHPUnit suite default dengan `phpunit.xml` | PASS, 325 test, 2.119 assertions | 0 |

Pengujian akhir tidak menjalankan dua suite MySQL yang secara eksplisit dikecualikan oleh `phpunit.xml`. Tidak ada API/browser live test atau pengujian koneksi MySQL.

### Status terbaru

| Temuan | Status | Bukti |
|---|---|---|
| BPAR-01 — eager-load `tests` menyebabkan error | FIXED | `AssessmentApiTest.php` lulus 24/24; suite penuh lulus 325/325. Detail SDA/Kadiv dan create SDA berhasil. Test duplikasi asesmen tetap lulus. |
| BPAR-02 — timestamp employee bocor ke Kadiv/Manager | FIXED | `EmployeeApiTest.php`, `AssessmentApiTest.php`, dan `DivisionsReportsDashboardApiTest.php` lulus; assertions memverifikasi ID tetap ada dan timestamp role-filtered pada employee list/detail/options serta nested assessment/report. |

### Risiko dan batasan tersisa

- Pint `--test` masih melaporkan line ending pada `EmployeeOptionResource.php`; tidak diformat otomatis sesuai instruksi.
- Pengujian MySQL, API/browser live, dan integrasi frontend tidak dilakukan.
- Database utama `lazismu_assessment` tidak dihubungi dan tidak diubah; kondisi eksternal database tidak diperiksa.

## 12. Verifikasi regresi berikutnya

Hasil §11 adalah hasil implementasi saat itu. Pada verifikasi proyek berikutnya, suite default dijalankan ulang menggunakan `phpunit.xml` secara eksplisit: **PASS — 330 tests, 2.141 assertions, exit code 0**. Konfigurasi tetap memaksa SQLite `:memory:` dan mengecualikan suite MySQL; hasil ini tidak membuktikan koneksi atau kompatibilitas MySQL. Test tambahan memastikan scope direktori divisi Kadiv dan akses SDA/Manager tidak berubah. Tidak ada perubahan pada database utama. Rincian lint, syntax, Pint, dan blocker integrasi saat ini tercatat pada [IMPLEMENTATION_PROGRESS_REPORT.md](../project/IMPLEMENTATION_PROGRESS_REPORT.md).
