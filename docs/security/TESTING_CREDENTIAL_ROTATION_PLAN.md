# Rencana Rotasi Kredensial Testing

Status dokumen: rencana saja. Tidak ada kredensial, konfigurasi, database, atau proses worker yang diubah dalam audit ini.

## Status

- **READY** — prosedur dan dependensi telah diidentifikasi.
- **WARNING** — dampak atau keadaan memerlukan perhatian sebelum rotasi.
- **BLOCKED** — perlu persetujuan terpisah atau tindakan DBA/pemilik data.
- **NOT VERIFIED** — tidak dapat dipastikan tanpa akses yang dilarang pada tahap audit.

## A. Inventaris penggunaan

### File dan variabel

| File | Referensi yang relevan |
|---|---|
| `lazismu-backend/.env.testing` | `APP_KEY`, `DB_CONNECTION`, `MYSQL_TESTING_HOST`, `MYSQL_TESTING_PORT`, `MYSQL_TESTING_DATABASE`, `MYSQL_TESTING_USERNAME`, `MYSQL_TESTING_PASSWORD` |
| `lazismu-backend/.env` | `APP_KEY`, `DB_CONNECTION`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` |
| `lazismu-backend/config/database.php` | koneksi `mysql_testing` dan `mysql_question_bank_testing`; keduanya membaca `MYSQL_TESTING_HOST`, `MYSQL_TESTING_PORT`, `MYSQL_TESTING_USERNAME`, dan `MYSQL_TESTING_PASSWORD` |
| `lazismu-backend/config/app.php` | `APP_KEY` dan `APP_PREVIOUS_KEYS` |
| `lazismu-backend/phpunit.mysql.xml` | suite memilih koneksi testing asesmen; password koneksi tidak didefinisikan di file ini |
| `lazismu-backend/phpunit.question-bank.mysql.xml` | suite memilih koneksi Question Bank; password koneksi tidak didefinisikan di file ini |
| `lazismu-backend/phpunit.xml` | suite default memakai SQLite `:memory:` dan tidak memilih koneksi MySQL |
| `lazismu-backend/tests/bootstrap.php` | membuat `APP_CONFIG_CACHE` unik untuk proses dan menghapus file cache sementara saat shutdown |
| `lazismu-backend/tests/Feature/MySqlPasswordResetConcurrencyTest.php` | meneruskan `APP_KEY` dan `MYSQL_TESTING_PASSWORD` dari konfigurasi runtime ke worker; worker memakai bootstrap test dan melakukan guard environment |
| `lazismu-backend/tests/Unit/MySqlTestHarnessIsolationTest.php` | memeriksa environment suite dan isolasi worker/cache |
| `lazismu-backend/README.md` | mengingatkan agar `APP_KEY` tidak dibuat ulang otomatis dan target database diperiksa |
| `docs/project/IMPLEMENTATION_PROGRESS_REPORT.md`, `docs/project/NEXT_IMPLEMENTATION_GAP_ANALYSIS.md`, `docs/project/POST_IMPLEMENTATION_VERIFICATION.md`, `docs/security/SECURITY-REVIEW.md` | dokumentasi status kredensial, keamanan, dan prasyarat testing |

Nilai dari `.env` dan `.env.testing` tidak dicantumkan dalam inventaris ini.

### Pemetaan koneksi

- **READY** — `mysql_testing` diarahkan ke database testing asesmen, `lazismu_assessment_testing`.
- **READY** — `mysql_question_bank_testing` diarahkan ke database Question Bank testing, `lazismu_question_bank_testing`.
- **WARNING** — kedua koneksi membaca variabel username dan password yang sama, yaitu `MYSQL_TESTING_USERNAME` dan `MYSQL_TESTING_PASSWORD`. Berdasarkan konfigurasi aplikasi, keduanya memakai satu akun yang dikonfigurasi untuk kedua koneksi.
- **NOT VERIFIED** — akun MySQL yang benar-benar ada, host autentikasi akun, hak akses aktual, dan pemetaan grants tidak diperiksa karena audit ini tidak menghubungkan MySQL.
- **WARNING** — `MYSQL_TESTING_DATABASE` ada pada konfigurasi testing/worker, tetapi `config/database.php` menetapkan database masing-masing koneksi secara langsung. Jangan menganggap perubahan variabel itu sendiri akan mengubah target koneksi.
- **WARNING** — suite PHPUnit menetapkan sebagian variabel koneksi secara eksplisit; password untuk koneksi khusus tetap berasal dari konfigurasi testing lokal. Perubahan password perlu disinkronkan dengan konfigurasi lokal yang benar, bukan dengan `.env` produksi.

### APP_KEY dan worker

- **READY** — `config/app.php` membaca `APP_KEY` sebagai kunci runtime Laravel.
- **READY** — konfigurasi PHPUnit untuk suite MySQL menetapkan environment testing, sedangkan worker concurrency meneruskan `APP_KEY` dari konfigurasi runtime.
- **READY** — worker menerima kredensial koneksi testing dalam environment proses anak; diagnostik worker memiliki penyaringan nilai sensitif.
- **WARNING** — setelah perubahan kunci atau password, semua worker dan proses PHP yang masih berjalan harus dihentikan dan dimulai ulang agar tidak memakai konfigurasi lama.
- **READY** — `tests/bootstrap.php` memberi setiap proses cache konfigurasi sementara yang unik dan membersihkannya saat shutdown. Pada pemeriksaan ini `bootstrap/cache/config.php` tidak ada dan tidak ditemukan file cache sementara dengan pola harness.
- **NOT VERIFIED** — apakah ada worker atau proses PHP aktif saat rotasi kelak; hal ini harus diperiksa saat persiapan rotasi.

## B. Dampak rotasi password MySQL

- **WARNING** — akun yang perlu dirotasi adalah akun testing yang ditunjuk oleh `MYSQL_TESTING_USERNAME`; password-nya dibaca dari `MYSQL_TESTING_PASSWORD`.
- **READY** — perubahan password akun tersebut memengaruhi kedua suite/koneksi testing yang memakai variabel bersama: `mysql_testing` untuk `lazismu_assessment_testing` dan `mysql_question_bank_testing` untuk `lazismu_question_bank_testing`.
- **WARNING** — suite MySQL dan worker concurrency akan gagal tersambung sampai `.env.testing` diperbarui dengan password baru dan proses lama dihentikan.
- **WARNING** — mengganti password mencegah autentikasi baru dengan password lama, tetapi tidak membuktikan bahwa sesi MySQL yang sudah terbuka telah berakhir. Worker dan koneksi lama perlu ditutup; DBA harus memeriksa sesi aktif akun testing dan hanya menghentikan sesi yang teridentifikasi aman sebagai milik proses testing.
- **NOT VERIFIED** — grants akun pada kedua database, apakah akun yang sama digunakan di luar konfigurasi proyek, dan apakah ada pemakaian oleh aplikasi atau job lain. DBA harus mengonfirmasi cakupan pemakaian sebelum mengganti password.
- **READY** — untuk memastikan password lama tidak dipakai untuk koneksi baru, setelah persetujuan terpisah: rotasi melalui mekanisme DBA/secret management, perbarui hanya konfigurasi testing lokal, mulai ulang worker, lalu verifikasi koneksi baru ke target testing yang telah dikonfirmasi. DBA juga perlu memastikan sesi lama telah ditutup. Jangan menguji password lama atau menaruhnya kembali dalam konfigurasi.

## C. Dampak rotasi APP_KEY testing

- **READY** — test dan worker menggunakan kunci runtime dari `APP_KEY`; worker concurrency meneruskan kunci tersebut secara eksplisit.
- **WARNING** — mengganti kunci membuat cookie/session terenkripsi dengan kunci lama tidak dapat didekripsi. Suite menggunakan `SESSION_DRIVER=array`, sehingga session suite bersifat sementara; proses worker yang masih hidup tetap perlu dimulai ulang.
- **NOT VERIFIED** — apakah database testing berisi data terenkripsi yang perlu dipertahankan. Pemeriksaan statis tidak menemukan penggunaan field terenkripsi/`Crypt` pada source, migration, atau test yang diperiksa, tetapi database tidak diakses dan data tersimpan tidak dapat dipastikan.
- **BLOCKED** — jangan mengganti `APP_KEY` testing sampai pemilik data memastikan bahwa tidak ada data terenkripsi yang harus dipertahankan, atau menyetujui rencana migrasi/re-enkripsi yang terpisah.
- **WARNING** — jangan menyalin kunci testing ke `APP_PREVIOUS_KEYS` sebagai langkah otomatis. Itu dapat mempertahankan kemampuan dekripsi dengan kunci yang terekspos; gunakan hanya bila retensi data disetujui dan ada rencana penghapusan kunci lama.
- **READY** — target yang diizinkan hanya `APP_KEY` di `.env.testing`. Jangan mengubah `.env` aktif; khususnya `APP_KEY` produksi tidak boleh diubah.

## D. Prosedur manual yang disarankan

### 1. Persiapan dan backup konfigurasi

**Status: BLOCKED — menunggu persetujuan rotasi terpisah dan konfirmasi pemilik/DBA.**

1. Konfirmasi scope hanya akun testing pada `MYSQL_TESTING_USERNAME`, kedua database testing di atas, dan `APP_KEY` testing.
2. Minta DBA mengonfirmasi identitas akun, grants, host autentikasi, serta pemakai lain akun tersebut. Jangan menyimpulkan grants hanya dari konfigurasi aplikasi.
3. DBA harus memastikan akun dan rencana rotasi hanya memengaruhi akses testing. Jika grants akun mencakup database utama `lazismu_assessment`, pemakaian akun oleh aplikasi lain belum diketahui, atau pemisahan target tidak dapat dibuktikan, hentikan proses dan tandai **BLOCKED**. Jangan mengubah akun atau database utama.
4. Hentikan suite MySQL dan seluruh worker/proses backend testing yang mungkin masih berjalan.
5. Buat salinan aman `.env.testing` di lokasi terlindungi di luar repository dengan akses terbatas. Jangan menyalin file itu ke log, tiket, chat, dokumentasi, atau output terminal.
6. Catat backup sebagai material rahasia dengan retensi terbatas. Jangan gunakan backup untuk memulihkan password atau `APP_KEY` yang telah terekspos.

### 2. Rotasi password akun testing

**Status: BLOCKED — memerlukan tindakan DBA dan persetujuan terpisah.**

1. Setelah identitas dan scope akun dipastikan, administrator MySQL mengganti password melalui antarmuka administratif/secret manager yang disetujui atau input interaktif yang tidak menampilkan nilai. Gunakan placeholder `<NEW_MYSQL_TESTING_PASSWORD>` pada instruksi, bukan nilai nyata.
2. Jangan memasukkan password ke command line, skrip SQL, shell history, log, dokumentasi, chat, atau output terminal. Administrator mengonfirmasi keberhasilan tanpa membagikan nilainya.
3. Pertahankan grants yang telah disetujui; perubahan grants bukan bagian dari prosedur ini.
4. Setelah administrator mengonfirmasi perubahan server, perbarui `MYSQL_TESTING_PASSWORD` hanya di `lazismu-backend/.env.testing` menggunakan editor/secret manager yang aman. Jangan mengubah `.env`, file PHPUnit, atau konfigurasi produksi.
5. Hentikan dan mulai ulang worker testing agar proses baru tidak mewarisi konfigurasi lama.

### 3. Rotasi APP_KEY testing

**Status: BLOCKED — menunggu keputusan retensi data terenkripsi dan persetujuan terpisah.**

1. Pastikan terlebih dahulu apakah data terenkripsi di database testing perlu dipertahankan.
2. Jika tidak ada data yang harus dipertahankan, hasilkan kunci baru dengan sumber acak kriptografis yang disetujui dan simpan hanya sebagai `<NEW_TESTING_APP_KEY>` pada `APP_KEY` di `.env.testing`.
3. Jika data terenkripsi harus dipertahankan, jangan mengganti kunci sampai ada prosedur re-enkripsi/rotasi data yang disetujui. Jangan mengubah `APP_KEY` produksi.
4. Jangan menjalankan `key:generate` tanpa memastikan targetnya hanya `.env.testing`; perintah yang salah target dapat mengubah key environment lain.

### 4. Cache konfigurasi dan worker

**Status: READY sebagai prosedur; jalankan setelah langkah rotasi disetujui.**

1. Pastikan semua worker dan proses PHP lama telah berhenti.
2. Bootstrap test menggunakan `APP_CONFIG_CACHE` unik per proses dan menghapus file yang dibuat saat shutdown. Setelah proses berhenti, periksa hanya path cache testing yang diketahui.
3. Jika cache konfigurasi test tertentu tertinggal, pastikan path dan kepemilikannya sebelum menghapus file tersebut. Jangan menghapus cache secara rekursif atau membersihkan cache environment lain.
4. Mulai worker baru hanya setelah konfigurasi testing diperbarui. Cache produksi dan `.env` produksi tidak boleh disentuh.

### 5. Verifikasi koneksi

**Status: BLOCKED — memerlukan persetujuan terpisah setelah rotasi dan konfirmasi target disposable.**

1. DBA dan pemilik proyek memastikan target yang dipilih hanya database testing dan bukan database utama `lazismu_assessment`. Jika identitas target atau scope grants tidak jelas, jangan lanjutkan.
2. Setelah persetujuan eksplisit, lakukan probe read-only terhadap koneksi yang dipilih untuk memastikan database dan identitas akun yang terhubung sesuai target.
3. Administrator memastikan tidak ada sesi lama milik worker testing yang masih berjalan. Jangan menghentikan sesi yang tidak dapat diatribusikan dengan aman.
4. Jalankan suite MySQL hanya setelah pemilik menyetujui bahwa database testing aman untuk operasi test. Suite dapat melakukan operasi database; probe koneksi saja tidak membuktikan suite aman.
5. Jangan menjalankan verifikasi koneksi, suite MySQL, migration, atau SQL pada tahap audit ini.

### 6. Penanganan kegagalan dan rollback

**Status: READY sebagai panduan; tindakannya bergantung pada persetujuan dan DBA.**

1. Jika koneksi gagal setelah rotasi password, hentikan suite/worker. Periksa nama variabel, file testing, host, port, dan target tanpa menampilkan nilai sensitif.
2. Minta administrator memastikan perubahan akun berhasil, targetnya hanya testing, dan grants yang telah disetujui tetap tersedia.
3. Jangan mengembalikan password lama yang terekspos. Jika password baru gagal, administrator menerbitkan password baru lain dan hanya konfigurasi testing diperbarui setelah nilai baru dikonfirmasi.
4. Jika sesi lama masih ada, administrator mengidentifikasi pemiliknya dan menghentikan hanya sesi testing yang telah dipastikan aman untuk dihentikan.
5. Jika rotasi `APP_KEY` menyebabkan data yang perlu dipertahankan tidak dapat dibaca, hentikan penggunaan database tersebut dan jalankan rencana pemulihan/re-enkripsi yang disetujui. Jangan mengembalikan key yang terekspos, mengubah key produksi, atau menyimpan key lama secara permanen sebagai jalan pintas.
6. Setelah sukses, hapus backup konfigurasi rahasia sesuai kebijakan retensi dan pastikan tidak ada salinan di repository, log, atau output.

## Batas audit dan paparan

- **READY** — tidak ada koneksi MySQL, SQL, Artisan, migration, seeder, atau test yang dijalankan dalam audit ini.
- **READY** — tidak ada file konfigurasi atau database yang sengaja diubah.
- **WARNING** — sebuah pencarian yang keliru sempat mengeluarkan baris sensitif dari `.env.testing` pada output tool. Nilainya tidak dimasukkan ke dokumen ini atau diulang di sini. Perlakukan `MYSQL_TESTING_PASSWORD` dan `APP_KEY` testing sebagai terekspos dan jangan gunakan kembali setelah rotasi yang disetujui.
- **BLOCKED** — rotasi password dan `APP_KEY` belum dilakukan; verifikasi database, grants, dan data terenkripsi tetap belum dilakukan.
