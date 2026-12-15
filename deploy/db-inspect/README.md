# Pemeriksaan database (baca-saja)

Tujuan: membandingkan database asli dengan skema acuan (DDL inti 19 tabel + semua migrasi) tanpa mengubah apa pun.

1. Di PowerShell: `.\inspect-db.ps1 -User <akun_aplikasi> -Database lazismu_assessment` (bukan root; password diketik saat diminta).
   Alternatif: `-EnvFile ..\..\lazismu-backend\.env` memakai akun aplikasi dari `.env` tanpa menampilkan passwordnya
   (hanya DB_HOST/DB_PORT/DB_USERNAME/DB_PASSWORD yang dibaca; nama database selalu lewat `-Database`, jadi pastikan benar).
   Jika akun itu tidak punya hak pada database tujuan, skrip berhenti dengan galat akses; tidak ada hak yang diubah.
   Skrip hanya menjalankan SELECT dalam sesi READ ONLY dan menyimpan struktur serta jumlah/ringkasan ke folder `hasil\`.
2. `node compare-schema.mjs .\hasil` menampilkan KURANG / BERBEDA / EXTRA dibanding acuan.
3. Berkas `hasil\data_*.tsv` berisi ringkasan jumlah (akun per peran, asesmen per jenis dan status, dst.) untuk menilai kelengkapan data.
4. Folder `hasil\` bukan untuk di-commit dan dapat dihapus setelah dibaca.

`reference\` dibuat dari MySQL 8.0 sekali pakai: DDL inti + 15 migrasi. `queries.json` adalah sumber tunggal kueri.
Skrip PowerShell belum dijalankan di Windows oleh penulisnya (tidak ada PowerShell di lingkungan pengembangan); `compare-schema.mjs` sudah diuji.

Catatan CHECK: `compare-schema.mjs` mencatat (NOTE) introducer selain `utf8mb4` pada tiga CHECK Question Bank bila charset-nya kompatibel-ASCII
(mis. `_cp850` dari `mysql.exe` di konsol Windows); itu diterima migrasi `2026_11_22_000001` versi terbaru. Charset di luar daftar
dilaporkan sebagai BERBEDA. Untuk memastikan lewat PDO Laravel (bukan `mysql.exe`): `php artisan question-bank:inspect-checks`.
