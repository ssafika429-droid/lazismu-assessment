# Day 3 — Migration Approval Checklist

Checklist ini harus diisi sebelum perubahan baseline, pembuatan migration core, atau proses adopsi schema dimulai. Checklist ini bukan izin menjalankan migration atau mengubah database.

> **Keputusan acuan schema — 2026-12-06:** proyek telah menetapkan
> `docs/DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql` sebagai referensi full schema
> 32 tabel (19 Core, 7 Laravel Support, 6 Question Bank), SHA256
> `E9BD9ADCEDC8DB718BA5ADF8AB6D942F84436B044B4B3B41D7DBE3E3E0000C7D`.
> `docs/DAY3_CORE_DDL_CANDIDATE_MYSQL84.sql` tetap referensi kelompok Core
> saja, 19 tabel, SHA256
> `AA83CB9A7BF286764AFE91D9EEF16A8AAEC3BFA616459BA8FA586A242BE7C2B3`.
> Manifest full schema berada di
> `lazismu-backend/database/schema/lazismu-core-v1.json`. Pemilihan referensi
> sudah ditetapkan dan tidak perlu diminta ulang. Ini bukan persetujuan untuk
> menjalankan migration atau mengubah database; riwayat migration tiap
> environment tetap **NOT VERIFIED**.

**Aturan privasi:** jangan menyertakan password, token, isi `.env`, kredensial, host/username database, atau data aplikasi. Lampirkan hanya bukti yang sudah disanitasi.

## Keputusan 1 — Status penggunaan baseline migration

Migration yang perlu dilacak:

`lazismu-backend/database/migrations/2026_10_05_000000_baseline_lazismu_schema.php`

### Lingkungan yang harus dikonfirmasi

| Lingkungan | Pernah menjalankan baseline? | Status dari `migrate:status` | Bukti/lokasi catatan tersanitasi | Dikonfirmasi oleh / tanggal |
|---|---|---|---|---|
| Development bersama | ☐ Ya ☐ Tidak ☐ Belum diketahui |  |  |  |
| Staging bersama | ☐ Ya ☐ Tidak ☐ Belum diketahui |  |  |  |
| Production | ☐ Ya ☐ Tidak ☐ Belum diketahui |  |  |  |
| Lingkungan lain: __________ | ☐ Ya ☐ Tidak ☐ Belum diketahui |  |  |  |

### Bukti yang diminta

- Minta pemilik/operator setiap lingkungan memberikan output `php artisan migrate:status` yang telah disanitasi.
- Output harus cukup menunjukkan apakah migration baseline berstatus **Ran** atau **Pending**. Catat waktu pengambilan dan label lingkungan.
- Hapus nama database, host, path lokal, username, dan informasi internal lain yang tidak diperlukan sebelum membagikan output.
- Jangan meminta atau mengirim password, token, file `.env`, isi tabel aplikasi, atau dump database.
- Jika bukti tidak tersedia atau statusnya tidak dapat dipastikan, pilih **BELUM DIKETAHUI**. Jangan menyimpulkan bahwa migration belum pernah dijalankan hanya karena riwayat Git tidak menunjukkan deployment.

### Keputusan

Pilih satu:

- ☐ **DISETUJUI** — status seluruh lingkungan bersama sudah dikonfirmasi dan keputusan penanganan baseline di bawah disetujui.
- ☐ **DITOLAK** — jangan mengubah baseline atau menjalankan implementasi yang bergantung pada keputusan ini.
- ☐ **PERLU REVISI** — jelaskan lingkungan/bukti yang masih harus diperiksa: ______________________________
- ☐ **BELUM DIKETAHUI** — bukti belum cukup; hentikan perubahan baseline.

Jika baseline belum pernah dijalankan di seluruh lingkungan bersama, perubahan baseline dapat dipertimbangkan sebelum rilis pertama. Jika pernah dijalankan atau statusnya belum diketahui, perlakukan migration itu sebagai historis dan jangan mengubah isinya; gunakan rencana validator forward-only pada blueprint setelah ditinjau.

**Pemberi persetujuan / peran:** ______________________________  
**Tanggal:** ____________________  
**Catatan atau referensi bukti tersanitasi:** ______________________________________________

## Keputusan 2 — Persetujuan sumber DDL core (arsip sebelum keputusan 2026-12-06)

> Bagian ini merekam snapshot checklist sebelum pemilik proyek memilih file
> COMPLETE. Pertanyaan pilihan di bawah dipertahankan sebagai riwayat dan
> **tidak boleh digunakan untuk meminta pemilihan ulang**. Untuk status saat
> ini, lihat keputusan acuan schema di bagian atas. Konfirmasi pemilik/provenance
> eksternal atau izin eksekusi migration tetap terpisah dari pemilihan tersebut.

### Identitas dan provenance

| Item | Nilai / konfirmasi |
|---|---|
| Pemilik DDL yang berwenang menyetujui |  |
| Peran/tim pemilik |  |
| Nama dan versi schema yang disetujui |  |
| Tanggal/revisi sumber |  |
| Versi MySQL target yang disetujui |  |
| Referensi persetujuan/perubahan |  |

### File yang dimintakan persetujuan

**Sumber SQL yang diklaim**

- Nama: `lazismu_assessment_revised.sql`
- Lokasi yang ditemukan: `D:\lazismu-assessment\lazismu-backend\lazismu_assessment_revised.sql` (di luar checkout Git)
- SHA256 teramati: `5399AE38881A3C6742432BD376BC42F6D7CFC925194AD7F51B10C10222CBB558`
- Pemeriksaan aman yang tercatat: 19 `CREATE TABLE`, 1 `ALTER TABLE`, dan 19 `INSERT INTO`; isi data tidak ditampilkan dalam checklist ini.
- Catatan versi sumber sebelumnya menyebut MySQL 8.4.3 / HeidiSQL 12.8; pemilik tetap harus mengonfirmasi versi, provenance, dan persetujuan tersebut.

**Kandidat schema-only**

- File: `docs/DAY3_CORE_DDL_CANDIDATE_MYSQL84.sql`
- Status: kandidat 19 tabel, belum disetujui dan belum terlacak Git pada checkout saat checklist dibuat.
- SHA256 teramati: `AA83CB9A7BF286764AFE91D9EEF16A8AAEC3BFA616459BA8FA586A242BE7C2B3`
- Versi kandidat: draft yang diperiksa pada 2026-12-05; versi schema yang disetujui harus diisi oleh pemilik.
- Hash hanya mengidentifikasi byte file pada saat pemeriksaan. Jika file berubah, hitung ulang hash dan periksa ulang kandidat sebelum menyetujui.

### Konfirmasi pemilik

Jawab masing-masing:

- Apakah `lazismu_assessment_revised.sql` merupakan schema yang disetujui untuk versi aplikasi yang dituju?  
  ☐ Ya ☐ Tidak ☐ Belum diketahui  
  Catatan: ______________________________________________________________

- Apakah pemilik menyetujui kandidat `DAY3_CORE_DDL_CANDIDATE_MYSQL84.sql` sebagai representasi schema-only yang tepat dari sumber tersebut, termasuk perubahan final `assessment_scores` dan pemisahan `business_trip_days` ke migration yang ada?  
  ☐ Ya ☐ Tidak ☐ Perlu revisi ☐ Belum diketahui  
  Catatan/perubahan wajib: __________________________________________________

- Apakah kandidat schema-only tersebut boleh menjadi sumber migration Laravel untuk instalasi baru?  
  ☐ Ya ☐ Tidak ☐ Perlu revisi ☐ Belum diketahui  
  Versi yang disetujui: ____________________  
  SHA256 yang disetujui: ___________________________________________________

### Keputusan

Pilih satu:

- ☐ **DISETUJUI** — pemilik, versi, sumber, kandidat 19 tabel, dan penggunaan sebagai sumber migration sudah dikonfirmasi.
- ☐ **DITOLAK** — jangan gunakan sumber/kandidat ini untuk migration; gunakan sumber lain yang ditentukan pemilik.
- ☐ **PERLU REVISI** — daftar koreksi/provenance yang dibutuhkan: __________________________________
- ☐ **BELUM DIKETAHUI** — pemilik atau status persetujuan belum terkonfirmasi; hentikan pembuatan migration core.

**Pemberi persetujuan / peran:** ______________________________  
**Tanggal:** ____________________  
**Referensi versi/hash final:** ______________________________________________________

## File dan migration yang tidak boleh diubah sebelum izin implementasi

Pemilihan DDL sudah ditetapkan, tetapi belum mengizinkan perubahan atau
eksekusi migration. Sampai riwayat baseline di seluruh environment yang
relevan diketahui dan pemilik memberi izin implementasi/eksekusi secara
terpisah, jangan mengubah atau menjalankan:

- `lazismu-backend/database/migrations/2026_10_05_000000_baseline_lazismu_schema.php`
- Migration support Laravel:
  - `lazismu-backend/database/migrations/0001_01_01_000000_create_auth_support_tables.php`
  - `lazismu-backend/database/migrations/0001_01_01_000001_create_cache_table.php`
  - `lazismu-backend/database/migrations/0001_01_01_000002_create_jobs_table.php`
- Migration tambahan dan Question Bank:
  - `lazismu-backend/database/migrations/2026_10_05_060840_create_personal_access_tokens_table.php`
  - `lazismu-backend/database/migrations/2026_10_05_130000_add_business_trip_days_to_assessment_attendance.php`
  - `lazismu-backend/database/migrations/2026_11_19_000001_create_questions_table.php`
  - `lazismu-backend/database/migrations/2026_11_19_000002_create_question_versions_table.php`
  - `lazismu-backend/database/migrations/2026_11_19_000003_create_question_bank_configurations_table.php`
  - `lazismu-backend/database/migrations/2026_11_19_000004_create_question_bank_configuration_items_table.php`
  - `lazismu-backend/database/migrations/2026_11_19_000005_create_assessment_question_snapshots_table.php`
  - `lazismu-backend/database/migrations/2026_11_19_000006_create_assessment_answers_table.php`
  - `lazismu-backend/database/migrations/2026_11_22_000001_correct_question_bank_check_constraints.php`
- DDL sumber dan kedua kandidat SQL; keduanya adalah referensi statis dan tidak boleh diubah untuk pekerjaan implementasi ini.
- Migration pembentuk 19 tabel core yang diusulkan dalam blueprint; file-file tersebut belum dibuat dan tidak boleh dibuat sebelum sumber schema disetujui.

## Langkah konkret sebelum implementasi

1. Minta operator masing-masing lingkungan bersama mengisi baris status dan menyerahkan output `migrate:status` yang disanitasi; jangan meminta akses atau kredensial.
2. Catat bila pemilik database memiliki persyaratan provenance atau review tambahan untuk deployment. Jangan jadikan ini permintaan untuk memilih ulang DDL.
3. Minta izin terpisah untuk perubahan migration dan/atau pengujian pada target disposable yang disebutkan secara eksplisit.
4. Lengkapi pemberi konfirmasi, tanggal, dan bukti tersanitasi pada bagian riwayat environment.
5. Lanjutkan hanya setelah riwayat baseline dipahami dan izin implementasi/target diberikan. Jika statusnya **DITOLAK**, **PERLU REVISI**, atau **BELUM DIKETAHUI**, jangan ubah baseline atau buat migration core.

Checklist ini tidak meminta `.env`, password, token, database dump, ataupun akses database dan tidak mengizinkan operasi migration atau deployment.
