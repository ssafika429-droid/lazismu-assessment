# PROJECT_PRD — Sistem Asesmen Karyawan Lazismu

Status dokumen: final handover, 2026-12-13. Sumber: kode di `lazismu-assessment-github`, dokumen lama di `docs/`, dan hasil pengujian sesi pengembangan. Hal yang tidak terbukti ditandai `NOT VERIFIED`.

## 1. Tujuan dan ruang lingkup
Aplikasi web untuk mengelola asesmen karyawan Lazismu: penyusunan formulir, pengisian penilaian, peninjauan berjenjang, persetujuan, dan pelaporan. Di luar ruang lingkup saat ini: deployment produksi, integrasi sistem HR eksternal.

## 2. Pengguna dan peran
| Peran | Fungsi utama |
|---|---|
| SDA (`sda`) | Membuat dan mengisi asesmen, mengelola karyawan, akun, indikator, bank pertanyaan, versi formulir, laporan |
| Kepala Divisi (`kadiv`) | Meninjau asesmen divisinya, meminta revisi atau meneruskan ke Manager |
| Manager (`manager`) | Keputusan akhir (setujui/tolak), laporan eksekutif, arsip |

Otorisasi ditegakkan di backend (middleware `role:`, `active`, `password.changed`); frontend hanya menyembunyikan menu.

## 3. Empat jenis asesmen
Rekrutmen (type id 2), Karyawan Kontrak (3), Promosi Kepala Divisi (4), Promosi Manager (5). Kode: `REKRUTMEN`, `STUDI_KONTRAK`, `PROMOSI_KADIV`, `PROMOSI_MANAGER`.

## 4. Alur bisnis
SDA → Kepala Divisi → Manager → keputusan akhir.
Status: `DRAFT` → `REVIEW_KADIV` → `REVIEW_MANAGER` → `DISETUJUI` / `DITOLAK` → `SELESAI`. Revisi mengembalikan ke SDA (`PERLU_REVISI`); pengiriman ulang kembali ke `REVIEW_KADIV`. Alur, aturan skor, dan aturan role **tidak boleh diubah** tanpa persetujuan pemilik.
Promosi mewajibkan jabatan tujuan (`promotion_details.proposed_position`) sebelum kirim.

## 5. Bank pertanyaan
- Pertanyaan dapat dibuat, diedit (versi baru), diarsipkan, dipulihkan, dan dipakai di formulir.
- Hapus permanen hanya untuk pertanyaan yang tidak dipakai formulir terbit/snapshot dan tanpa relasi terlindungi; jika dipakai, API menjawab 409 beserta alasan.
- Pengarsipan tidak mengubah formulir atau asesmen lama.
- Teks yang sama tidak berarti identitas data yang sama (identitas = id pertanyaan/versi).

## 6. Versi formulir
- Setiap objek asesmen punya konfigurasi sendiri; hanya satu versi `PUBLISHED` per objek.
- Admin menerbitkan versi baru dan dapat mengaktifkan kembali versi lama (`SUPERSEDED` → `PUBLISHED`); versi aktif sebelumnya menjadi `SUPERSEDED`.
- Formulir aktif hanya berlaku untuk asesmen baru. Draft dan asesmen lama tidak berubah. Aktivasi satu objek tidak memengaruhi objek lain.

## 7. Snapshot
Saat asesmen dibuat, pertanyaan formulir aktif disalin ke `assessment_question_snapshots`. Jawaban (`assessment_answers`) mengacu ke snapshot. Detail dan pengisian selalu memakai snapshot, bukan bank pertanyaan terbaru.

## 8. Pengelolaan draft
- SDA memilih jenis asesmen; sistem memakai formulir aktif objek itu.
- Satu karyawan + jenis tidak boleh punya draft ganda: membuat ulang mengembalikan draft yang ada (Lanjutkan Draft), bukan asesmen baru.
- Hapus hanya untuk `DRAFT` yang belum dikirim, hanya dari halaman daftar (komponen `DeleteDraftAction`), dengan dialog konfirmasi dan audit `assessment.draft_deleted`. Asesmen terkirim/ditinjau/diputuskan/beriwayat proses dilindungi (API 409).
- Halaman Detail bersifat baca-saja: tanpa tombol Hapus/Tambah.

## 9. Detail asesmen
Menampilkan pertanyaan dan jawaban sesuai snapshot. Bagian yang tidak ada di snapshot/data (mis. DISC, Kraepelin, AIK, Cognitive Test) tidak ditampilkan. Data lama tetap terbaca.

## 10. Penilaian dan keputusan
Skor per indikator, kehadiran, wawancara, tes, berkas pendukung, kesimpulan SDA; review Kadiv; review/persetujuan Manager; notifikasi; laporan.

## 10b. Import jawaban via Excel (opsional, ditunda)
Dipertahankan sebagai alternatif input massal oleh SDA; template dari formulir aktif, validasi + pratinjau sebelum simpan, aman bila sebagian baris gagal, tidak menimpa asesmen terkirim, tidak melewati SDA → Kadiv → Manager. Belum diimplementasi. Rincian: `EXCEL_IMPORT_DECISION_AND_AUDIT.md`.

## 11. Kebutuhan performa
Lanjutkan Draft: kurangi request dan hapus duplikasi. Hasil terukur ada di `PROJECT_STATUS.md` (container saja).

## 12. Kebutuhan keamanan
Sanctum cookie-session SPA; throttle login 5/menit; ganti password wajib; akun nonaktif ditolak; role di backend; unggah berkas divalidasi tipe/ukuran; build produksi menolak `VITE_API_BASE_URL` loopback; `.env` tidak masuk Git.

## 13. Acceptance criteria (ringkas)
1. Empat jenis asesmen dapat dibuat → diisi → dikirim → ditinjau → diputuskan.
2. Tidak ada asesmen ganda pada Edit/Simpan/Submit.
3. Hapus permanen pertanyaan terpakai ditolak (409); hapus draft hanya DRAFT.
4. Aktivasi versi formulir tidak mengubah draft/asesmen lama atau objek lain.
5. Detail hanya menampilkan isi snapshot.
6. Semua pesan error/peringatan memakai komponen `Alert` seragam.

## 14. Status fitur
Selesai dan teruji (container): semua poin 1–6 di atas. Belum: deployment, verifikasi di MySQL laptop, penyeragaman Alert pada beberapa elemen sisa. Rinci di `PROJECT_STATUS.md` dan `NEXT_STEPS.md`.
