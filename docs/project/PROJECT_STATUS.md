# PROJECT_STATUS

Per 2026-12-13. Lingkungan: **C** = container (MySQL 8.0.46 sekali pakai / SQLite :memory:), **L** = laptop (MySQL 8.4.3 asli), **P** = produksi. Tidak ada pengujian L untuk backend/DB dan tidak ada P sama sekali.

| Area | Status | Bukti | Catatan |
|---|---|---|---|
| Backend | PASS (C) / NOT VERIFIED (L,P) | phpunit 532/532 (SQLite :memory:); alur UI lewat API pada MySQL 8.0 | Berkas fitur backend laptop = container; 5 berkas beda hanya kosmetik (docblock, import tak terpakai, baris kosong) |
| Frontend | PASS (C) | vitest 20 berkas/222 tes + node:test 78 PASS; ESLint bersih; md5 54 berkas Alert laptop = container | Build produksi sengaja tidak dibuat (guard `VITE_API_BASE_URL`) |
| Database | PARTIAL | Migration diuji pada DDL inti + `migrate` (MySQL 8.0, C) | MySQL 8.4 laptop tidak terjangkau dari lingkungan pengembangan; DB utama/QA tidak disentuh; migrasi baseline tidak membuat 19 tabel inti |
| Bank pertanyaan | PASS (C) | hapus pertanyaan terpakai → 409 + alasan; hapus yang tak terpakai berhasil; arsip tidak mengubah formulir lama | |
| Versi formulir | PASS (C) | `activate` Versi 3: hanya 1 PUBLISHED, audit CONFIGURATION_ACTIVATE/SUPERSEDE, snapshot tak berubah (`t15.py`) | `t13.py` 14/15: 1 FAIL = salah ekspektasi skrip (klik tombol Versi 5), bukan bug |
| Pengelolaan asesmen | PASS (C) | `t14.py` 61/61: hapus DRAFT 4 jenis, POST ganda tanpa duplikat, terkirim tak bisa dihapus (409); Edit→Simpan→Submit 4 jenis ID tetap, 1 baris CREATE (`t17/t17b`, id 23–26) | Asesmen uji 23–26 ada di DB uji (REVIEW_KADIV) |
| Detail asesmen | PASS (C) | Tanpa tombol Hapus/Tambah; hanya pertanyaan snapshot | |
| Alert dan Warning | PASS (C) | Penyempurnaan 2026-12-15: banner/Note/`FormPenilaian` memakai `Alert`; tautan + penanda field; 422 terstruktur; vitest 237, node 78, ESLint bersih; e2e browser 25/25 (4 jenis) | 422 asli server NOT VERIFIED (respons tiruan). Tiga halaman Excel hanya peringatan karena belum ada backend impor |
| Import Excel | FAIL / DITUNDA | Hanya kerangka UI; tanpa endpoint, template, parser | Keputusan: dipertahankan, implementasi menunggu persetujuan (`EXCEL_IMPORT_DECISION_AND_AUDIT.md`) |
| Performa | PASS (C) / NOT VERIFIED (L) | Lanjutkan Draft, median tampil, 5 ulangan/jenis, DB `lz_perf`: Rekrutmen 390→184 ms; Karyawan Kontrak 399→173; Promosi Kadiv 857→157; Promosi Manager 393→163. Request 15→7, duplikat 4→0 | **Angka dari container, bukan MySQL laptop pengguna.** Sebelum Promosi Kadiv memiliki rentang 357–872 ms |
| Testing | PASS (C) | lihat `TESTING_AND_KNOWN_ISSUES.md` | Tidak ada tes di laptop/produksi |
| Deployment | BLOCKED / NOT VERIFIED | `deploy/DEPLOYMENT.md`, contoh env/nginx, smoke test ada | Perlu keputusan jalur DB (A/B), domain induk sama + HTTPS, SMTP; belum pernah dijalankan di server |
| Git | PARTIAL | branch `workspace-sync`, HEAD `aac08d8`, 226 perubahan belum di-commit | Tidak ada commit/push atas instruksi pengguna |
| QA DB (`lazismu_ui_testing_20261209`) Bug E | NOT VERIFIED | — | Tidak disentuh; harus diverifikasi pengguna |

Proyek **belum** boleh disebut 100% selesai: deployment dan verifikasi di lingkungan pengguna belum dilakukan.
