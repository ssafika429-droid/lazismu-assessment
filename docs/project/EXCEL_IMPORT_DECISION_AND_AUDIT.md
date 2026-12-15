# Import Jawaban Asesmen via Excel — keputusan dan audit (2026-12-15)

## Keputusan pemilik
Fitur Excel **dipertahankan** sebagai alternatif input massal jawaban asesmen oleh admin SDA (form web manual tetap ada). Implementasi **DITUNDA** sampai pemilik menyetujui rencana dan dampaknya. **Jangan mengimplementasikan atau menghapus tombol Excel tanpa persetujuan.**

## Alur target (dari pemilik)
Pilih objek → unduh template otomatis dari **versi formulir aktif** objek itu → isi banyak peserta dalam satu file → unggah → validasi seluruh data + pratinjau (jumlah peserta, valid, bermasalah, kesalahan per baris/kolom, potensi duplikat) → admin konfirmasi → simpan lewat mekanisme asesmen yang berlaku.

## Ketentuan wajib
Template mengikuti objek + versi formulir aktif dan memuat identitas versi; template lama tidak diterima untuk asesmen baru tanpa mekanisme jelas; Excel tidak dapat mengubah pertanyaan/konfigurasi; skor/bobot/hitung tetap oleh sistem; tidak boleh mengubah keputusan Manager atau melewati SDA → Kadiv → Manager; data yang sudah dikirim/beriwayat tidak boleh ditimpa; cegah import ganda file yang sama; semua kesalahan terlihat sebelum simpan; aman bila sebagian baris gagal.

## Audit read-only kondisi saat ini
| Kebutuhan | Status | Bukti |
|---|---|---|
| Tombol unduh/impor ada | PASS | "Upload Excel" dan "↓ Template" + modal 2 langkah (unggah, "Konfirmasi Import Excel") di `KaryawanKontrak.jsx`, `PromosiKadiv.jsx`, `PromosiManager.jsx`; "Upload Excel" juga di `PesertaRekrutmen.jsx` (input `.xlsx,.xls`) |
| Endpoint & service backend | FAIL | Tidak ada rute/controller/service impor di `routes/api.php` dan `app/`; satu-satunya "file" di backend adalah lampiran dokumen (`AssessmentFileService`) |
| Format template | FAIL | Tombol hanya menampilkan "Unduh template belum tersedia karena endpoint backend belum tersedia" (peringatan) |
| Satu file banyak peserta | NOT VERIFIED | UI modal menyiratkan banyak kandidat, tetapi tidak ada parser/server; belum diperiksa apakah pratinjau memakai data contoh |
| Terhubung ke snapshot pertanyaan | FAIL | Tidak ada kode impor; snapshot dibuat hanya oleh `AssessmentService::create` |
| Validasi & anti-duplikat impor | FAIL | Tidak ada. Anti-duplikat asesmen (karyawan+jenis) sudah ada di jalur form manual dan dapat dipakai ulang |
| Aman untuk asesmen terkirim | FAIL | Tidak ada impor; aturan lindung (hanya DRAFT dapat diubah) ada di service manual |
| Tidak ada data terkirim saat konfirmasi | PASS | `handleFinalSaveFromPreview` menampilkan "File tidak dikirim dan tidak ada data yang diubah" |
Paket `xlsx` sudah ada di frontend (dipakai `reportExport.js` untuk ekspor laporan), bukan untuk impor.

## Pekerjaan lanjutan (setelah persetujuan) — rencana awal
1. Endpoint backend terpisah: `GET template` (per objek, versi aktif, sheet "Petunjuk" + kolom identitas + satu kolom per pertanyaan snapshot + sel identitas versi `configuration_id`/`version_number`) dan `POST import/preview` (validasi tanpa menyimpan) + `POST import/commit` (token preview, hash file untuk cegah impor ganda).
2. Commit memakai `AssessmentService::create` + `AssessmentAnswerService` per baris dalam transaksi per baris; baris gagal dilaporkan, baris lain tetap; hanya membuat/mengisi DRAFT, tidak pernah mengirim, memutuskan, atau menimpa asesmen berstatus selain DRAFT.
3. Tolak template dengan versi formulir ≠ aktif (pesan jelas), kecuali ada keputusan eksplisit.
4. Tabel hash impor kemungkinan butuh **migration baru → wajib persetujuan pemilik** (alternatif tanpa skema: simpan hash di audit log).
5. UI: ganti pesan "belum tersedia" dengan alur nyata; pratinjau per baris/kolom memakai komponen `Alert` + daftar.
6. Tes: unit service, feature API, UI 4 jenis, file ganda, baris gagal, template versi lama, asesmen non-DRAFT.
Dampak: backend baru (controller/service/request), kemungkinan migration, perubahan 4 halaman SDA.
