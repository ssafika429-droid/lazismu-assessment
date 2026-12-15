# Progres: Restrukturisasi Kelola Asesmen & Penilaian SDA

Diperbarui: 10 Des 2026 (sesi 4: Penilaian SDA mengikuti mockup, integrasi Promosi Manager, daftar perubahan DB). Branch `workspace-sync`, HEAD `aac08d8`. Belum di-commit (sesuai instruksi).

## Status
Semua prioritas sudah diimplementasikan dan teruji:
- Frontend: tes 107/107 lulus, lint bersih, build sukses.
- Backend: PHPUnit 432/432 lulus.

1. Menu lama tetap utuh. Route `/indikator`, `/question-bank`, dan `/susun-soal` masih ada.
2. Sidebar:
   - KELOLA ASESMEN (4 objek) mengarah ke `/kelola-asesmen/<rekrutmen|karyawan-kontrak|promosi-kadiv|promosi-manager>`.
   - PENILAIAN SDA (4 objek) memakai route lama.
3. `/kelola-asesmen/:objek` (khusus SDA) punya 4 langkah lewat `?langkah=`:
   - Indikator Penilaian
   - Bank Soal (`bank`)
   - Susun Formulir (`susun`)
   - Periksa & Terbitkan (`terbit`)
4. Pemisahan data: indikator, versi formulir, dan snapshot terpisah per `assessment_type_id`. Diverifikasi lewat tes backend dan frontend.
5. Penilaian SDA:
   - `FormulirStatusBanner` hanya membaca formulir PUBLISHED milik objek yang sama.
   - Jika belum terbit, tampil "belum tersedia" dengan tautan ke Kelola objek itu.
   - Tombol Nilai/Edit kini mengirim jenis asesmen objeknya.

## Butuh tindakan manusia (database)
- Jalankan `php artisan migrate` (TIDAK dijalankan oleh Claude). Perintah ini menjalankan:
  - `2026_12_10_000001` (kesimpulan SDA, Bagian G)
  - `2026_12_10_000002` (baris assessment_type PROMOSI_MANAGER)
- Sebelum migrasi, halaman Promosi Manager menampilkan "belum terdaftar di database". Itu perilaku yang disengaja.

## Batas database (dilaporkan, tidak dipalsukan)
- Bank Soal (tabel `questions`) dipakai bersama oleh keempat objek. UI menampilkan peringatan dan daftar pemakaian per objek.
- Belum ada konsep kelompok soal uraian di database; soal uraian tetap satu daftar "Pertanyaan tambahan".

## File yang diubah (sesi ini)

Frontend:
- Baru:
  - src/pages/sda/KelolaAsesmen.jsx
  - src/pages/sda/PeriksaTerbitkan.jsx
  - src/components/FormulirStatusBanner.jsx
  - src/services/assessmentObjects.js
  - src/pages/kelolaAsesmenObjek.test.jsx
- Diubah:
  - App.jsx, layouts/SidebarDinamis.jsx
  - IndikatorPenilaian.jsx, QuestionBankManagement.jsx, SusunSoalAsesmen.jsx (prop embedded, dikunci ke satu objek)
  - FormPenilaian.jsx, PromosiManager.jsx (dibangun dari PromosiKadiv), PromosiKadiv.jsx, KaryawanKontrak.jsx, PesertaRekrutmen.jsx
  - components/PublishedQuestionBankPreview.jsx, styles/question-bank.css, pages/kelolaAsesmen.test.jsx, package.json (skrip tes)

Backend:
- Kode aplikasi:
  - AssessmentType::CODES ditambah PROMOSI_MANAGER
  - AssessmentParticipantScope.php
  - UpdateIndicatorRequest dan IndicatorController (display_order)
  - QuestionBankQuestionService dan QuestionBankQuestionResource (field `usage`)
- Migrasi baru `2026_12_10_000002_add_promosi_manager_assessment_type.php` (belum dijalankan)
- Tes:
  - Diubah: AssessmentApiTest, IndicatorApiTest, AssessmentParticipantScopeApiTest
  - Baru: AssessmentObjectSeparationApiTest

## Langkah berikutnya
1. Setelah migrasi dijalankan, uji di browser (`localhost:5173`):
   - Kelola Promosi Manager: indikator 100%, susun, terbitkan.
   - Penilaian Promosi Manager: mulai asesmen.
2. Keputusan bisnis:
   - Posisi Psikotes.
   - Siapa yang mereview tahap Kadiv untuk kandidat Promosi Manager.
3. Di luar cakupan, belum diubah:
   - Data Karyawan masih memblokir tombol mulai untuk Promosi Manager (`participantScope.js`: `assessmentAvailable: false`).
   - Dashboard Manager, Laporan, dan PengajuanPromosiManager masih hanya membaca PROMOSI_KADIV.

## Sesi 3 — Kelola Asesmen mengikuti mockup (`docs/mockup-kelola-asesmen/index.html`)
`/kelola-asesmen/:objek` dibangun ulang (tidak lagi membungkus halaman lama). Isinya:
- **Kepala halaman:** badge objek, judul, chip status terbit/draf, dan tab 4 langkah dengan tanda ✓/•.
- **Indikator:**
  - baris nama, keterangan, bobot (slider + angka);
  - naik/turun, hapus dengan konfirmasi, tambah poin, bagi rata;
  - bilah total dan stack warna;
  - semua tersimpan langsung lewat API.
- **Bank Soal:**
  - filter cari, jenis, kelompok, pemakaian;
  - daftar berkelompok;
  - panel editor (berskala/uraian, poin, skala + pratinjau, wajib, masuk draf);
  - ubah = revisi baru; arsipkan dengan konfirmasi.
- **Susun Formulir:**
  - bagian tetap A, B, E, F;
  - kartu poin C (urut, wajib/opsional, keluarkan, pemilih + pertanyaan baru);
  - bagian D satu kelompok;
  - panel kesiapan (cincin, checklist, stack);
  - pratinjau formulir final A–F.
- **Periksa & Terbitkan:** ringkasan, riwayat versi, kesiapan, tombol terbit (diblokir jika belum siap).

Penilaian SDA (4 objek) memakai banner gaya mockup: catatan "Memakai Formulir … versi N" atau kartu "Formulir Asesmen … belum tersedia".

File sesi 3:
- Baru:
  - `src/styles/kelola-asesmen.css` (gaya mockup, dibatasi `.ka`)
  - `src/pages/sda/kelola/{shared.jsx, kelolaUtils.js, IndikatorStep.jsx, BankStep.jsx, SusunStep.jsx, TerbitStep.jsx}`
- Diubah:
  - `src/pages/sda/KelolaAsesmen.jsx`
  - `src/components/FormulirStatusBanner.jsx`
  - tes `kelolaAsesmenObjek.test.jsx` dan `kelolaAsesmen.test.jsx`
- Tidak dipakai lagi oleh Kelola (dibiarkan, tidak dihapus): `PeriksaTerbitkan.jsx`; mode `embedded` di IndikatorPenilaian/QuestionBankManagement/SusunSoalAsesmen.

Selisih dengan mockup karena batas backend/database (perlu perubahan DB, belum dikerjakan):
- Bank Soal per objek: tabel `questions` dipakai bersama. Ditampilkan peringatan dan label "Dipakai juga di …".
- Kelompok uraian (judul, banyak kelompok, urutan kelompok): belum ada di database. Hanya satu kelompok "Pertanyaan tambahan".
- Centang "poin tidak dipakai": backend mewajibkan semua poin aktif, sehingga centang dikunci.
- Label ujung skala ("1 = Sangat kurang"), catatan versi saat terbit, dan kolom "Isi" di riwayat versi: tidak ada field/endpoint.
- Tombol "Simpan draf": draf sudah tersimpan otomatis di server setiap perubahan.

Belum dikerjakan (di luar API yang ada / berisiko):
- Halaman Penilaian SDA versi mockup (satu halaman formulir A–F dengan pilihan peserta). Aplikasi tetap memakai daftar peserta dan `FormPenilaian` yang sudah berjalan, ditambah banner status formulir.
- Keputusan bisnis: Hasil Psikotes, dan reviewer tahap Kadiv untuk Promosi Manager.

## Sesi 4 — Penilaian SDA mengikuti mockup + Promosi Manager

### Penilaian SDA (`/penilaian`, `FormPenilaian.jsx`)
Tampilan disusun ulang ke struktur mockup:
- kepala halaman: badge objek dan judul "Penilaian SDA <objek>";
- catatan kunci: versi formulir terbit, atau snapshot asesmen;
- kartu A–F dan panel samping (daftar isi, tombol aksi).

Logika TIDAK diubah:
- penyimpanan dan validasi: persistAssessment, saveAnswers, absensi, wawancara, psikotes, skor legacy, kesimpulan, submit;
- status dan alur persetujuan tetap sama.

Bagian C dan D:
- Dari snapshot asesmen: `AssessmentQuestionnairePanel` dengan prop `layout="mockup"` (tombol skala, rata-rata per poin, uraian). Halaman lain tetap memakai tampilan lama.
- Sebelum draft dibuat: pratinjau dari formulir PUBLISHED milik objek yang sama (`usePublishedQuestionBank`).
- Belum ada formulir terbit: kartu "Formulir Asesmen <objek> belum tersedia" dengan tautan ke Kelola. Draft lama tetap bisa dilanjutkan.

Lain-lain:
- Jenis asesmen dikunci bila halaman dibuka dari objek (state `assessmentType`).
- Psikotes dan catatan wawancara umum tetap ada dan tersimpan seperti sebelumnya, dengan catatan "Perlu keputusan".
- Halaman daftar 4 objek: badge objek dan judul "Penilaian SDA <objek>". Tombol Input/Nilai/Edit Rekrutmen kini mengirim jenis REKRUTMEN.

### Promosi Manager
- **Data Karyawan:** tombol mulai asesmen terbuka otomatis bila API mendaftarkan PROMOSI_MANAGER, dan membuka /penilaian dengan PROMOSI_MANAGER.
- **Laporan Assessment:** filter "Promosi Manager" ditambahkan. Sebelum migrasi, API menolak kode ini (422).
- **Riwayat Penilaian:** jenis asesmen dibaca dari nama di API. Tidak ada pemetaan yang salah.
- **Dashboard Manager:** `promotion_assessments` hanya menghitung PROMOSI_KADIV. Halaman Pengajuan Promosi Manager juga hanya PROMOSI_KADIV. TIDAK diubah; butuh keputusan bisnis apakah Promosi Manager ikut dihitung.
- **Review Kadiv:** submit mengirim ke REVIEW_KADIV untuk Kadiv divisi kandidat. Kandidat Promosi Manager sendiri biasanya Kadiv, sehingga bisa mereview dirinya. Butuh keputusan bisnis (lewati Kadiv / reviewer lain); TIDAK diubah.

### Backend aman tanpa skema
`GET /question-bank/configurations` kini menambah `items_count`, `score_items_count`, `text_items_count`, `indicators_count` (withCount). Kolom "Isi" di riwayat penerbitan langkah 4 memakainya.

### Perubahan database yang dibutuhkan (BELUM dikerjakan; butuh persetujuan + migrasi)

1. **Bank Soal per objek**
   - Perubahan: kolom `questions.assessment_type_id` (nullable FK ke assessment_types, index). NULL = soal bersama lama.
   - Backend: filter `assessment_type_id` di daftar soal; create mengisi kolom itu.
   - Alasan: mockup memisahkan soal per objek.
   - Dampak: data lama tetap (NULL), snapshot tidak berubah. Perlu kebijakan untuk soal yang sudah dipakai >1 objek: salin per objek atau biarkan bersama.

2. **Kelompok uraian**
   - Perubahan:
     - tabel baru `question_bank_configuration_groups` (id, configuration_id FK, title varchar(150), display_order, timestamps);
     - kolom `question_bank_configuration_items.group_id` (nullable FK, hanya TEXT);
     - kolom snapshot `assessment_question_snapshots.group_title_snapshot`, `group_order_snapshot`.
   - Backend:
     - endpoint CRUD + urutkan kelompok;
     - salin kelompok saat draft disalin;
     - validator terbit: kelompok berjudul dan tidak kosong.
   - Alasan: mockup punya banyak kelompok bernama dan berurutan.
   - Dampak: item TEXT lama tanpa grup ditampilkan sebagai "Pertanyaan tambahan". Snapshot lama tetap.

3. **Label skala**
   - Perubahan: kolom `question_versions.scale_min_label`, `scale_max_label` (nullable varchar(60)) dan kolom snapshot padanannya.
   - Alasan: legenda "1 = Sangat kurang" di mockup.
   - Dampak: hanya tambahan; versi lama tanpa label.

4. **Catatan versi**
   - Perubahan: kolom `question_bank_configurations.publication_note` (nullable varchar(255)); endpoint publish menerima `note`.
   - Alasan: kolom catatan di riwayat penerbitan mockup.
   - Dampak: hanya tambahan.

5. **Riwayat penerbitan "diterbitkan oleh"**
   - Perubahan: kolom `published_by` (nullable FK users), atau baca dari audit log yang sudah ada (tanpa skema; belum dikerjakan).

### File sesi 4
- Frontend baru: `src/components/PenilaianSections.jsx`.
- Frontend diubah:
  - `src/pages/sda/FormPenilaian.jsx`
  - `src/components/AssessmentQuestionnairePanel.jsx` (prop layout)
  - `src/components/AssessmentFilesPanel.jsx` (prop title)
  - `PesertaRekrutmen.jsx`, `KaryawanKontrak.jsx`, `PromosiKadiv.jsx`, `PromosiManager.jsx`, `DataKaryawan.jsx`, `LaporanAsesmen.jsx`
  - `src/services/participantScope.js`
  - `src/styles/kelola-asesmen.css`
  - `src/pages/sda/kelola/TerbitStep.jsx`
  - tes: `employeeStatusOptions.test.jsx`, `kelolaAsesmenObjek.test.jsx`
- Backend diubah:
  - `app/Services/QuestionBank/QuestionBankConfigurationService.php`
  - `app/Http/Resources/Api/QuestionBankConfigurationResource.php`
  - `tests/Feature/Api/AssessmentObjectSeparationApiTest.php`

### Hasil uji sesi 4
- Frontend: 110 vitest + 64 node --test lulus, lint bersih, build sukses.
- Backend: PHPUnit 433/433, Pint lulus.
- Visual: headless dengan API tiruan di peramban (bukan data asli). Formulir Rekrutmen (terbit), Promosi Kadiv (belum terbit), dan halaman Promosi Manager sesuai mockup.

### Langkah berikutnya
1. Jalankan migrasi yang sudah ada (oleh admin), lalu uji di `localhost:5173` dengan data asli: Kelola → terbit → Penilaian → submit → Review Kadiv → Manager untuk keempat objek.
2. Putuskan:
   - Hasil Psikotes;
   - reviewer Kadiv untuk Promosi Manager;
   - apakah Dashboard Manager/Pengajuan Promosi ikut menghitung Promosi Manager;
   - perlu tidaknya perubahan DB 1–5.
3. Bila disetujui: buat migrasi dan endpoint untuk perubahan DB 1–4, lalu aktifkan fitur mockup yang masih dinonaktifkan:
   - kelompok uraian;
   - label skala;
   - catatan versi;
   - pemisahan bank.


## Sesi 5: kesiapan deployment
- Folder `deploy/` (panduan, templat env, Nginx, smoke-test, backup).
- `DatabaseSeeder` menolak berjalan di production (+ tes).
- Blocker: skema inti DB tidak dibuat oleh migrasi (butuh keputusan jalur A/B di deploy/DEPLOYMENT.md bagian 0).

- Sesi 6: deploy/db-inspect (pemeriksaan DB baca-saja), uji jalur B pada MySQL sekali pakai (DDL inti + migrasi OK; DDL lengkap + migrasi GAGAL), rute /api/test/* nonaktif di production, Nginx/backup/smoke-test diperkuat, 2 skrip lokal dimasukkan ke .gitignore.
