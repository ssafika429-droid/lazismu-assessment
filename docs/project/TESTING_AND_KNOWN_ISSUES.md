# TESTING_AND_KNOWN_ISSUES

Hasil di bawah adalah hasil terakhir yang masih relevan; **tidak dijalankan ulang** dalam finalisasi ini.

## Hasil terbaru (container)
| Jenis | Hasil | Lingkungan |
|---|---|---|
| PHPUnit (backend) | 532/532 PASS | SQLite `:memory:` (tes khusus MySQL: `phpunit.mysql.xml`, `phpunit.question-bank.mysql.xml`) |
| Vitest (frontend) | 21 berkas / 237 tes PASS (+`alertPolish.test.jsx` 15) | jsdom |
| node:test (frontend) | 78 PASS | Node |
| ESLint | bersih | frontend |
| `editRevisi.test.jsx` | 52/52 | jsdom |
| UI end-to-end `t14.py` (hapus draft, Detail, anti-duplikat) | 61/61 PASS | Playwright + MySQL 8.0.46 sekali pakai (`lz_uat`) |
| UI `t13.py` (aktivasi formulir) | 14/15; 1 FAIL salah ekspektasi skrip | idem |
| UI `t15.py` (aktivasi Versi 3 tepat) | PASS | idem |
| UI `t17/t17b` Edit→Simpan→Submit 4 jenis | PASS, ID tetap, tanpa baris ganda | idem |
| UI `t18a/t18b` Alert polish 4 jenis (tautan, fokus, aria-invalid, pertanyaan wajib) | 25/25 + 7/7 PASS | idem |
| Performa `t16.py` | lihat `PROJECT_STATUS.md` | MySQL 8.0.46, `lz_perf` |
Skrip UI hanya ada di container (`/tmp/ui3`) dan tidak ada di repo. Jika perlu diulang, tulis ulang berdasar deskripsi di sini.

## Belum diuji
- Backend dan UI pada **MySQL 8.4.3 laptop** (tidak terjangkau dari lingkungan pengembangan).
- Performa pada laptop/produksi.
- Deployment server nyata, SMTP/lupa password dengan email asli, HTTPS/domain induk bersama.
- Bug E pada DB QA pengguna.
- Build produksi (guard menolak URL loopback).

## Masalah/risiko yang tidak boleh dianggap selesai
1. Pesan 422 asli dari server belum diuji (hanya respons tiruan); dua alert muncul bersamaan saat pertanyaan wajib kosong (lama, tidak berbahaya).
2. Import Excel tidak berfungsi (belum ada backend); tombol hanya menampilkan peringatan.
3. Migration baseline tidak membuat tabel inti: database baru butuh DDL/DB hasil dump (blocker deployment).
4. 226 perubahan belum di-commit: risiko kehilangan jika disk rusak; backup ada di `D:\lazismu-backups` dan `database-backups`.
5. Folder lama di `D:\lazismu-assessment\` (backend/frontend/docs) membingungkan dan memuat `.env`.
6. Aset sensitif (`.env`, `.codex\config.toml`, `.mcp.json`, dump SQL) ada di disk; jangan di-commit/upload. Rencana rotasi kredensial uji: `docs\security\TESTING_CREDENTIAL_ROTATION_PLAN.md`.
7. Asesmen uji id 23–26 tersisa di `lz_uat` (container) karena asesmen terkirim tidak dapat dihapus lewat aplikasi.
