# Kontrak API Fase 2–4 — Lazismu Assessment

Dokumen ini mencatat **perilaku source saat ini**, bukan kontrak desain yang belum diterapkan. Semua endpoint memakai prefix `/api` dan JSON. Lokasi kode ditautkan per kelompok; daftar route kanonis ada di [routes/api.php](../../lazismu-backend/routes/api.php#L23).

## 1. Dasar autentikasi dan format umum

- Endpoint privat memakai Laravel Sanctum (`auth:sanctum`). Client dapat memakai bearer token atau sesi cookie stateful sesuai mekanisme login yang dipakai. Untuk bearer token, kirim `Authorization: Bearer <token>` dan `Accept: application/json`.
- Middleware `active` menolak akun nonaktif dengan `403`; middleware `role` juga memeriksa akun aktif dan role. Role yang dipakai: `sda`, `kadiv`, `manager`.
- Response validasi Laravel berbentuk `422` dengan `message` dan `errors` per field. Umumnya:

  ```json
  {
    "message": "The given data was invalid.",
    "errors": { "field": ["Pesan validasi"] }
  }
  ```

- `401` berarti belum terautentikasi; `403` berarti role/akun tidak berwenang; `404` mencakup resource tak ditemukan dan resource di luar lingkup Kadiv; `409` dipakai untuk konflik state tertentu. Pesan dapat berbeda menurut endpoint. Jangan mengandalkan teks selain kode error yang memang dinyatakan di bawah.
- Koleksi paginated memakai envelope Laravel Resource: `message` (jika endpoint menambahkannya), `data` (array halaman), `links`, dan `meta`. Bentuk ringkas:

  ```json
  {
    "message": "Daftar asesmen berhasil diambil.",
    "data": [],
    "links": { "first": "...", "last": "...", "prev": null, "next": "..." },
    "meta": {
      "current_page": 1,
      "from": 1,
      "last_page": 4,
      "per_page": 15,
      "to": 15,
      "total": 47,
      "links": [],
      "path": "..."
    }
  }
  ```

  Frontend harus membaca item dari `data` dan navigasi dari `links`/`meta`, bukan menganggap response sebagai array di root. `page` memilih halaman; `per_page` yang divalidasi pada endpoint terkait default `15`, rentang `1–100`.

## 2. Autentikasi dan pemulihan password

Referensi: [AuthController](../../lazismu-backend/app/Http/Controllers/Api/AuthController.php#L16), [ForgotPasswordController](../../lazismu-backend/app/Http/Controllers/Api/ForgotPasswordController.php#L22), [ResetPasswordController](../../lazismu-backend/app/Http/Controllers/Api/ResetPasswordController.php#L17), middleware di [bootstrap/app.php](../../lazismu-backend/bootstrap/app.php#L22). Test: [ApiAuthenticationTest](../../lazismu-backend/tests/Feature/ApiAuthenticationTest.php#L84), [PasswordResetApiTest](../../lazismu-backend/tests/Feature/PasswordResetApiTest.php#L65).

| Method dan endpoint | Akses, request, hasil aktual |
|---|---|
| `POST /api/login` | Publik; throttle 5/menit. Body: `login` atau `email` (salah satu wajib, string max 255), `password` (wajib string). Mencari username/email; role dari database, bukan payload. `200`: `{message,user,token}` untuk bearer-token flow; flow stateful mengembalikan `{message,user}` dan cookie sesi. Kredensial salah `401`; user nonaktif/tanpa role `403`; validasi `422`. |
| `GET /api/me` | Sanctum + akun aktif. Mengembalikan `{user:{id,username,name,email,is_active,role:{name,display_name},division:{id,code,name}}}`; tidak mengeluarkan password/token. Alias `GET /api/user` memberi hasil sama. `401` jika belum login; `403` jika akun tidak aktif. |
| `POST /api/logout` | Sanctum. Menghapus current personal access token atau mengakhiri sesi stateful. `200 {message:"Logout berhasil"}`; token yang dicabut tidak dapat dipakai lagi. Jika tidak ada token/sesi yang dikenali, controller memberi `401`. |
| `POST /api/forgot-password` | Publik; throttle 3/menit. Body `email` wajib, format email, max 150. `200` selalu memakai pesan generik `Jika alamat email terdaftar, instruksi pemulihan akan dikirim.` sehingga tidak membocorkan apakah email ada. Token/link tidak dikembalikan. Mailer log/tidak tersedia juga memberi response generik tanpa membuat token. Validasi `422`; batas laju `429`. |
| `POST /api/reset-password` | Publik; throttle 5/menit. Body `email`, `token`, `password`, `password_confirmation`; email valid max 150, token string max 255, password wajib, terkonfirmasi dan mengikuti `Password::defaults()`. `200 {message:"Password berhasil diperbarui."}`; token invalid/expired/email tak cocok `422`; validasi `422`; throttle `429`. Reset menghapus token reset dan seluruh personal access token user. Konfigurasi broker yang tidak dapat berbagi koneksi/transaksi user menghasilkan `500`. |

Contoh login (untuk token bearer):

```http
POST /api/login
Content-Type: application/json
Accept: application/json
```

```json
{ "email": "sda@example.test", "password": "contoh-password" }
```

## 3. Employee, division, indikator, dan data pendukung

Referensi: [EmployeeController](../../lazismu-backend/app/Http/Controllers/Api/EmployeeController.php#L22), [StoreEmployeeRequest](../../lazismu-backend/app/Http/Requests/Api/StoreEmployeeRequest.php#L19), [UpdateEmployeeRequest](../../lazismu-backend/app/Http/Requests/Api/UpdateEmployeeRequest.php#L20), [EmployeeResource](../../lazismu-backend/app/Http/Resources/Api/EmployeeResource.php#L10); [IndicatorController](../../lazismu-backend/app/Http/Controllers/Api/IndicatorController.php#L23), [QuestionBankIndicatorService](../../lazismu-backend/app/Services/QuestionBank/QuestionBankIndicatorService.php#L29); [DivisionController](../../lazismu-backend/app/Http/Controllers/Api/DivisionController.php#L12). Test: [EmployeeApiTest](../../lazismu-backend/tests/Feature/Api/EmployeeApiTest.php#L25), [IndicatorApiTest](../../lazismu-backend/tests/Feature/Api/IndicatorApiTest.php#L20), [DivisionsReportsDashboardApiTest](../../lazismu-backend/tests/Feature/Api/DivisionsReportsDashboardApiTest.php#L38).

### Employee

| Method dan endpoint | Akses dan kontrak |
|---|---|
| `GET /api/employees` | SDA, Kadiv, Manager. Query opsional: `search` max 100; `division_id` integer dan harus ada; `status` string max 50; `per_page` 1–100 (default 15); `page`. Filter nama/kode/posisi/email/pendidikan. Kadiv selalu dibatasi ke divisinya; meminta `division_id` lain memberi `404`. Paginated, urut ID naik. |
| `GET /api/employees/{employee}` | SDA, Kadiv, Manager. Resource berisi employee dan division; `status_histories` hanya dikirim kepada SDA dan Kadiv. `created_at`/`updated_at` hanya dikirim kepada SDA. Kadiv hanya dapat membaca divisinya; di luar scope `404`. |
| `POST /api/employees` | SDA. Wajib: `employee_code` unik max 30, `name` dan `position` max 150, `division_id` yang ada, `status` max 50. Opsional: `start_date` date, `phone` max 30, `email` valid max 150, `education` max 255, `gender` `Laki-laki`/`Perempuan`, `notes`. `201`; membuat riwayat status awal dalam transaksi. |
| `PUT` atau `PATCH /api/employees/{employee}` | SDA. Partial update; field yang dikirim harus valid seperti create. Perubahan `status` memerlukan `status_change_reason` tidak kosong. `200`; perubahan status dan riwayat tersimpan bersama. |
| `DELETE /api/employees/{employee}` | Route tersedia, tetapi penghapusan selalu ditolak `409` untuk menjaga histori. Gunakan update status. |

Contoh body create:

```json
{
  "employee_code": "KRY-2026-9000",
  "name": "Nama Karyawan",
  "position": "Staff",
  "division_id": 3,
  "status": "Calon Karyawan",
  "start_date": "2026-02-01",
  "gender": "Laki-laki"
}
```

### Division dan indicator

| Method dan endpoint | Akses dan kontrak |
|---|---|
| `GET /api/divisions` | SDA, Kadiv, Manager; hanya division aktif, urut nama; response Resource `{data:[{id,code,name}]}` tanpa pagination. |
| `GET /api/assessment-types` | SDA saja; mengembalikan jenis aktif yang didukung backend, terurut ID, sebagai `{data:[{id,code,name}]}` tanpa pagination. Frontend memakai `id` dari response ini, bukan ID tetap. |
| `GET /api/indicators` | SDA saja. Query opsional `assessment_type` harus berupa kode assessment yang didukung. Mengembalikan indikator aktif saja, terurut jenis, `display_order`, lalu ID; tidak paginated. |
| `POST /api/indicators` | SDA saja. Wajib `indicator_code` unik max 30, `assessment_type` kode jenis aktif, `name` max 200, `weight` numeric 0–100 max 2 desimal. Skala opsional, default minimum 1 dan maksimum 10; minimum >= 0, maksimum > 0 dan lebih besar dari minimum. `description` nullable; `display_order` integer >=1. `201`. |
| `PUT /api/indicators/{indicator}` | SDA saja. Body memerlukan `name`, `description` hadir (boleh null), `weight`; `scale_min` dan `scale_max` dapat disertakan bersama. Skala harus valid. `200`. Perubahan yang membuat konfigurasi PUBLISHED tidak valid ditolak `409`. |
| `DELETE /api/indicators/{indicator}` | SDA saja. Menonaktifkan, tidak menghapus historis. `200`; jika menonaktifkan akan menginvalidasi konfigurasi PUBLISHED, `409`. |

Perubahan indikator dan pembuatan indikator memakai transaksi serta lock jenis assessment yang sama dengan publish Question Bank. Item/konfigurasi PUBLISHED tidak diubah otomatis.

## 4. Question Bank — authoring dan publikasi (SDA)

Semua endpoint bagian ini memerlukan Sanctum, akun aktif, dan role SDA. Referensi route dan urutan route statis: [routes/api.php](../../lazismu-backend/routes/api.php#L46); khusus `/published` didaftarkan sebelum route konfigurasi dinamis di [routes/api.php](../../lazismu-backend/routes/api.php#L57). Implementasi: [QuestionBankQuestionController](../../lazismu-backend/app/Http/Controllers/Api/QuestionBankQuestionController.php#L22), [QuestionBankConfigurationController](../../lazismu-backend/app/Http/Controllers/Api/QuestionBankConfigurationController.php#L20), [QuestionBankConfigurationItemController](../../lazismu-backend/app/Http/Controllers/Api/QuestionBankConfigurationItemController.php#L22), [QuestionBankConfigurationService](../../lazismu-backend/app/Services/QuestionBank/QuestionBankConfigurationService.php#L28), [QuestionBankPublicationValidator](../../lazismu-backend/app/Services/QuestionBank/QuestionBankPublicationValidator.php#L15). Test terkait: [QuestionBankQuestionApiTest](../../lazismu-backend/tests/Feature/Api/QuestionBankQuestionApiTest.php#L78), [QuestionBankConfigurationPublishApiTest](../../lazismu-backend/tests/Feature/Api/QuestionBankConfigurationPublishApiTest.php#L20).

### Pertanyaan dan versi

| Method dan endpoint | Request, validasi, dampak |
|---|---|
| `GET /api/question-bank/questions` | Query: `search` string, `response_type=SCORE|TEXT`, `archived=exclude|include`, `page`, `per_page` 1–100 (default 15). Default mengecualikan arsip. Search mencocokkan prompt versi terbaru. Paginated, urut ID. |
| `POST /api/question-bank/questions` | Body `prompt` string wajib; `response_type` SCORE/TEXT wajib. SCORE wajib `scale_min` (0–999.99) dan `scale_max` (>0, >min, paling banyak 2 desimal). Untuk TEXT, field skala dilarang. ID, nomor versi, aktor, dan timestamp dikendalikan server. `201`; membuat identitas, versi 1, dan audit secara atomik. |
| `GET /api/question-bank/questions/{question}` | Detail identitas dan `latest_version`. `404` jika ID tidak ada. |
| `GET /api/question-bank/questions/{question}/versions` | Query `page`, `per_page` 1–100 (default 15); versi diurut nomor naik. |
| `POST /api/question-bank/questions/{question}/versions` | Body sama dengan pembuatan pertanyaan. `201`; membuat nomor versi berikutnya, versi lama tidak diubah. Pertanyaan arsip tidak dapat diberi versi baru (`409`). Benturan nomor versi terdeteksi sebagai `409`. |
| `POST /api/question-bank/questions/{question}/archive` | Mengarsipkan identitas; versi, konfigurasi terbit, dan snapshot assessment tidak dihapus. `200`; archive berulang tidak membuat transisi baru. |
| `POST /api/question-bank/questions/{question}/restore` | Menghapus status arsip; tidak mengubah konfigurasi terbit/snapshot lama. `200`. |

Contoh create SCORE:

```json
{
  "prompt": "Berikan contoh perilaku yang menunjukkan inisiatif.",
  "response_type": "SCORE",
  "scale_min": "1.00",
  "scale_max": "10.00"
}
```

`QuestionVersionResource` mengembalikan `id`, `version_number`, `prompt`, `response_type`, `scale_min`, `scale_max`, `created_at`. Versi tidak memiliki endpoint update/delete.

### Konfigurasi dan item

| Method dan endpoint | Request, validasi, hasil |
|---|---|
| `GET /api/question-bank/configurations?assessment_type_id={id}` | `assessment_type_id` wajib integer dan harus ada; `per_page` 1–100 (default 15), `page` dipakai paginator. Semua status konfigurasi untuk jenis itu, urut versi terbaru lebih dulu. |
| `GET /api/question-bank/configurations/published?assessment_type_id={id}` | Query `assessment_type_id` wajib integer dan harus ada. Mengembalikan hanya konfigurasi dengan status PUBLISHED untuk jenis persis tersebut, berikut item dan relasi yang dimuat. `404` bila jenis atau konfigurasi tidak ditemukan; validasi query `422`. Route statis mendahului `/{configuration}`. |
| `POST /api/question-bank/configurations` | Body: `assessment_type_id` wajib; `copy_from_configuration_id` opsional nullable integer positif. `status` dan `version_number` dilarang dari client. Selalu membuat DRAFT dengan nomor versi baru; sumber salinan harus dari jenis sama, status yang dapat disalin, dan item yang masih valid. `201`; operasi dan audit atomik. Jenis lintas konfigurasi `422`; sumber tidak ditemukan `404`; konflik race `409`. |
| `GET /api/question-bank/configurations/{configuration}` | Detail konfigurasi beserta item; `404` jika tidak ada. |
| `POST /api/question-bank/configurations/{configuration}/items` | Body: `question_version_id` wajib; `indicator_id` wajib hadir tetapi nullable; `is_required` boolean wajib; `display_order` integer >=1 wajib. Client tidak boleh mengirim `question_id`/`configuration_id`; backend mengambil identitas pertanyaan dari versi. Pertanyaan logis duplikat/relasi atau skala tidak valid `422`; konfigurasi bukan DRAFT `409`. `201`. |
| `PATCH /api/question-bank/configurations/{configuration}/items/{item}` | Partial: `question_version_id`, `indicator_id`, `is_required`; minimal satu harus ada. ID parent tidak boleh dikirim. Bila versi berubah, `indicator_id` wajib dikirim eksplisit (termasuk `null`). DRAFT saja; `200`, validasi `422`, state immutable `409`. |
| `DELETE /api/question-bank/configurations/{configuration}/items/{item}` | Menghapus item saja, bukan pertanyaan/versi. DRAFT saja; `200 {message}`. Item tidak cocok/konfigurasi bukan DRAFT ditolak. |
| `PUT /api/question-bank/configurations/{configuration}/items/order` | Body `{ "item_ids": [<id>, ...] }`. Array harus unik dan memuat setiap ID item konfigurasi tepat satu kali. DRAFT saja; urutan diperbarui atomik; `200` dengan Resource konfigurasi; invalid `422`, konflik state `409`. |
| `POST /api/question-bank/configurations/{configuration}/publish` | Tidak membutuhkan body. Hanya DRAFT versi terbaru. Memvalidasi item/pertanyaan aktif, skor wajib per indikator aktif, kesesuaian skala question-indicator, jenis assessment, total bobot indikator SCORE unik tepat 100%, dan relasi item. `200`; konfigurasi terbit lama menjadi SUPERSEDED dan draft menjadi PUBLISHED dalam transaksi yang sama. Invalid `422`; status/versi/publish race `409`. |

Contoh body buat DRAFT salinan dan tambah item:

```json
{ "assessment_type_id": 2, "copy_from_configuration_id": 14 }
```

```json
{
  "question_version_id": 108,
  "indicator_id": 17,
  "is_required": true,
  "display_order": 1
}
```

Untuk TEXT tanpa indikator, kirim `indicator_id: null`. Publish dan mutasi konfigurasi mengunci jenis assessment dan resource terkait; semua penulisan/audit dalam transaksi. PUBLISHED tidak dapat diedit; buat DRAFT baru.

### Response Question Bank representatif

Koleksi questions/configurations/versions mengikuti paginator. Detail konfigurasi berisi `id`, `assessment_type_id`, `assessment_type` (jika dimuat), `version_number`, `status`, `published_at`, `items`, `created_at`, `updated_at`. Setiap item dapat memuat `question_id`, `question_version_id`, `question`, `question_version`, `indicator_id`, `indicator`, `is_required`, `display_order`. Response sukses tunggal dibungkus `message` dan `data`.

Contoh bentuk konfigurasi PUBLISHED (nilai hanya ilustrasi format):

```json
{
  "message": "Konfigurasi PUBLISHED berhasil diambil.",
  "data": {
    "id": 14,
    "assessment_type_id": 2,
    "version_number": 3,
    "status": "PUBLISHED",
    "published_at": "2026-11-20T08:30:00.000000Z",
    "items": [
      {
        "id": 91,
        "question_id": 108,
        "question_version_id": 108,
        "indicator_id": 17,
        "is_required": true,
        "display_order": 1
      }
    ]
  }
}
```

## 5. Assessment dan questionnaire

Referensi: [AssessmentController](../../lazismu-backend/app/Http/Controllers/Api/AssessmentController.php#L22), [StoreAssessmentRequest](../../lazismu-backend/app/Http/Requests/Api/StoreAssessmentRequest.php#L19), [IndexAssessmentRequest](../../lazismu-backend/app/Http/Requests/Api/IndexAssessmentRequest.php#L19), [AssessmentResource](../../lazismu-backend/app/Http/Resources/Api/AssessmentResource.php#L10), [AssessmentService](../../lazismu-backend/app/Services/Assessment/AssessmentService.php#L34), [AssessmentServiceSupport](../../lazismu-backend/app/Services/Assessment/AssessmentServiceSupport.php#L45). Test: [AssessmentApiTest](../../lazismu-backend/tests/Feature/Api/AssessmentApiTest.php#L42), [AssessmentQuestionBankAggregationApiTest](../../lazismu-backend/tests/Feature/Api/AssessmentQuestionBankAggregationApiTest.php#L28).

| Method dan endpoint | Akses dan kontrak |
|---|---|
| `GET /api/assessments` | SDA, Kadiv, Manager. Filter opsional `employee_id`, `assessment_type_id`, `assessment_type` (kode yang didukung), `assessment_period_id` nullable, `status` (enum status di bawah), `search` max 100 untuk kode asesmen, nama/kode karyawan, posisi, atau nama divisi, `per_page` 1–100 default 15, `page`. Urut ID turun; relasi employee/division/type/period disertakan. Kadiv dibatasi divisinya. |
| `GET /api/assessments/{assessment}` | SDA, Kadiv, Manager; Kadiv hanya assessment karyawan divisinya, jika di luar scope `404`. Resource memuat detail employee, tipe/periode, scores, questionnaire, attendance, interview, tests, histories sesuai relasi yang ada. |
| `GET /api/assessments/{assessment}/questionnaire` | Akses baca dan scope sama. Mengembalikan Assessment Resource dengan `questionnaire`, termasuk jawaban snapshot. `404` jika tak ada/di luar scope. |
| `POST /api/assessments` | SDA saja. Wajib `employee_id`, `assessment_type_id`; `assessment_period_id` opsional nullable. `assessment_code`, `status`, score/relasi, timestamps dan field sistem dilarang. `201`; code dibuat server (`ASM-YYYY-NNNN`), status awal DRAFT. Jenis/periode nonaktif atau duplikasi kombinasi karyawan-jenis-periode `422`. Tanpa konfigurasi PUBLISHED menghasilkan `409` dengan `code: QUESTION_CONFIGURATION_NOT_PUBLISHED`. |
| `PATCH /api/assessments/{assessment}/question-answers` | SDA saja; Question Bank mode dan status DRAFT/PERLU_REVISI saja. Body dijelaskan di bagian berikut. `200`; jawaban, audit, agregasi skor dan summary satu transaksi. |
| `DELETE /api/assessments/{assessment}` | Route tersedia tetapi selalu `409`; assessment dan histori tidak dihapus. Tidak ada endpoint PUT/PATCH umum untuk mengubah assessment. |

Contoh create:

```json
{
  "employee_id": 842,
  "assessment_type_id": 2,
  "assessment_period_id": 9
}
```

Response `201` berisi `{message,data}`. `data` memiliki `id`, `assessment_code`, `status`, employee, assessment_type, assessment_period, nilai summary, timestamps, `scores`, `questionnaire`, `attendance`, `interview`, `tests`, dan `histories` sesuai relasi yang dimuat.

### Questionnaire dan jawaban Question Bank

`PATCH /api/assessments/{id}/question-answers` menerima:

```json
{
  "answers": [
    { "snapshot_id": 901, "score": "8.50" },
    { "snapshot_id": 902, "text": "Saya membantu menyelesaikan kendala koordinasi tim." },
    { "snapshot_id": 903, "text": null }
  ],
  "revision_reason": "Menindaklanjuti catatan reviewer."
}
```

- `answers` wajib array minimal 1; tiap item hanya boleh berisi `snapshot_id`, `score`, `text`. ID wajib, integer positif, unik di request, dan harus milik assessment pada URL.
- Tiap jawaban harus memiliki tepat satu dari `score` atau `text`, sesuai tipe snapshot. SCORE nonnegatif, maksimum dua desimal, dan dalam rentang snapshot. TEXT string max 65.535 byte.
- `null` menghapus jawaban opsional; jawaban wajib tidak dapat di-clear. Jawaban fleksibel yang tidak dikirim tetap tidak berubah (partial upsert).
- Pada `PERLU_REVISI`, `revision_reason` wajib dan tidak boleh kosong/whitespace; pada DRAFT opsional.
- Field client-controlled lain ditolak. Assessment legacy tanpa snapshot tidak menerima jawaban endpoint ini (`422`).
- Submit selanjutnya memvalidasi jawaban wajib; TEXT wajib tidak boleh kosong/whitespace. Jawaban SCORE menghasilkan agregat per indikator dari rata-rata jawaban SCORE, memakai metadata snapshot. Rumus weighted score tetap `(score / scale_max) * weight`; bobot/skala dari snapshot, bukan indikator terkini.

Response questionnaire aktual berbentuk bagian dari `data.questionnaire`:

```json
{
  "mode": "QUESTION_BANK",
  "assessment_id": 8421,
  "configuration_id": 14,
  "questions": [
    {
      "snapshot_id": 901,
      "prompt": "Contoh pertanyaan",
      "response_type": "SCORE",
      "required": true,
      "order": 1,
      "scale": { "min": "1.00", "max": "10.00" },
      "indicator": {
        "id": 17, "code": "IND-017", "name": "Inisiatif",
        "scale_min": "1.00", "scale_max": "10.00", "weight": "25.00"
      },
      "answer": { "score": "8.50" }
    }
  ],
  "items": [
    {
      "snapshot_id": 901,
      "prompt": "Contoh pertanyaan",
      "response_type": "SCORE",
      "is_required": true,
      "display_order": 1,
      "indicator": {
        "id": 17, "code": "IND-017", "name": "Inisiatif",
        "scale_min": "1.00", "scale_max": "10.00", "weight": "25.00"
      },
      "question_scale_min": "1.00",
      "question_scale_max": "10.00",
      "answer": { "score": "8.50" }
    }
  ]
}
```

`items` pada implementation juga berisi snapshot dalam bentuk flat: `snapshot_id`, `prompt`, `response_type`, `is_required`, `display_order`, `indicator`, `question_scale_min`, `question_scale_max`, `answer`. Untuk legacy, resource tetap mengembalikan object `questionnaire` dengan `mode: "LEGACY"`, `configuration_id: null`, `questions: []`, dan `items: []`.

## 6. Skor

Referensi: [AssessmentScoreController](../../lazismu-backend/app/Http/Controllers/Api/AssessmentScoreController.php#L25), [StoreAssessmentScoreRequest](../../lazismu-backend/app/Http/Requests/Api/StoreAssessmentScoreRequest.php#L18), [CorrectAssessmentScoreRequest](../../lazismu-backend/app/Http/Requests/Api/CorrectAssessmentScoreRequest.php#L18), [AssessmentScoringService](../../lazismu-backend/app/Services/Assessment/AssessmentScoringService.php#L14). Test: [AssessmentScoringApiTest](../../lazismu-backend/tests/Feature/Api/AssessmentScoringApiTest.php#L25), [AssessmentQuestionBankAggregationApiTest](../../lazismu-backend/tests/Feature/Api/AssessmentQuestionBankAggregationApiTest.php#L28).

| Method dan endpoint | Akses dan kontrak |
|---|---|
| `GET /api/assessments/{assessment}/scores` | SDA, Kadiv (scope divisi), Manager. `200`, membaca skor legacy maupun agregat assessment Question Bank. Response `{message,data:{assessment:{id,assessment_code,status,summary},indicators:[...]}}`. Indicator pada Question Bank berasal dari snapshot; indikator tanpa jawaban masih dapat muncul dengan nilai score null. |
| `POST /api/assessments/{assessment}/scores` | SDA; **hanya jalur legacy**. Body: `indicator_id` wajib, `score` numeric >=0, `notes` opsional nullable. Service menerima format skor dengan maksimal 3 digit integer dan 2 desimal, lalu memeriksa rentang snapshot indikator. Field assessment/weighted/snapshot/actor dikendalikan server; assessment harus DRAFT/PERLU_REVISI. `201`; satu skor per indikator; duplikat `422`. Untuk Question Bank, gunakan PATCH answers, bukan endpoint ini (`422`). |
| `PATCH /api/assessments/{assessment}/scores/{score}` | SDA; **koreksi legacy saat PERLU_REVISI**. Body `score` wajib numeric >=0 (service membatasi format maksimal 3 digit integer dan 2 desimal), `notes` opsional nullable; ID/indikator/snapshot/actor dilarang. Score harus milik assessment URL, jika tidak `404`. `200`; Question Bank tidak dapat dikoreksi melalui endpoint legacy (`422`). |

Body client tidak menentukan weighted score atau metadata skala/bobot. Summary response: `total_score`, `average_score`, `score_percentage`.

## 7. Attendance, interview, dan tes legacy

Ketiga kelompok memakai `GET` untuk baca; SDA saja boleh menulis pada assessment DRAFT/PERLU_REVISI. Kadiv dapat membaca assessment dalam divisinya; Manager dapat membaca lintas divisi. Data tulis, audit, dan upsert berada dalam transaksi. Referensi: [AssessmentAttendanceController](../../lazismu-backend/app/Http/Controllers/Api/AssessmentAttendanceController.php#L17), [AssessmentAttendanceService](../../lazismu-backend/app/Services/Assessment/AssessmentAttendanceService.php#L17), [StoreAssessmentAttendanceRequest](../../lazismu-backend/app/Http/Requests/Api/StoreAssessmentAttendanceRequest.php#L21); [AssessmentInterviewController](../../lazismu-backend/app/Http/Controllers/Api/AssessmentInterviewController.php#L17), [StoreAssessmentInterviewRequest](../../lazismu-backend/app/Http/Requests/Api/StoreAssessmentInterviewRequest.php#L11); [AssessmentTestController](../../lazismu-backend/app/Http/Controllers/Api/AssessmentTestController.php#L17), [StoreAssessmentTestRequest](../../lazismu-backend/app/Http/Requests/Api/StoreAssessmentTestRequest.php#L11).

| Method dan endpoint | Request dan dampak |
|---|---|
| `GET /api/assessments/{assessment}/attendance` | Mengembalikan `{message,data}`; `data: null` jika belum ada. Resource memakai field `work_days`, `present_days`, `permit_days`, `sick_days`, `business_trip_days`, `attendance_percentage`, `period_name`, `leave_days`, `alpha`, `late`, `notes`, timestamps. |
| `PUT` atau `PATCH /api/assessments/{assessment}/attendance` | Body input: `work_days`, `present_days`, `permit_days`, `sick_days`, `business_trip_days`; `period_name`, `leave_days`, `alpha`, `late`, `notes` opsional. `work_days >=1`; nilai hari integer nonnegatif. Saat membuat record atau PUT, field dasar wajib; PATCH pada record yang sudah ada boleh parsial tetapi minimal satu field harus dikirim. `attendance_percentage` dan field penyimpanan internal dilarang. Persentase dihitung server dari `(present + permit + sick + business_trip_days) / work_days * 100`; hasil >100 ditolak `422`. `200`. |
| `GET /api/assessments/{assessment}/interview` | `{message,data}`; `data:null` bila belum ada. Jika ada, field: `commitment`, `self_description`, `achievements`, `problem_solving`, `family_relations`, `teamwork`, `positive_traits`, `negative_traits`, `work_initiative`, `aik_knowledge`, `zakat_institutions`, `philanthropy_knowledge`, `lazismu_knowledge`, timestamps. |
| `PUT /api/assessments/{assessment}/interview` | SDA; semua 13 field interview harus hadir, masing-masing string atau null. |
| `PATCH /api/assessments/{assessment}/interview` | SDA; partial update, minimal satu field interview, string atau null. Untuk PUT/PATCH, field sistem dilarang; `200`. |
| `GET /api/assessments/{assessment}/test` | `{message,data}`; `data:null` bila belum ada. |
| `PUT /api/assessments/{assessment}/test` | SDA; semua field harus hadir, string atau null: `disc_result`, `kreaplin_result`, `aik_result`, `cognitive_result`. |
| `PATCH /api/assessments/{assessment}/test` | SDA; partial update, minimal satu field tes, string atau null. Field sistem dilarang; `200`. |

Untuk ketiga jenis update, akun tanpa role tulis menerima `403`; assessment di luar scope Kadiv `404`; status selain DRAFT/PERLU_REVISI menghasilkan `422`. Interview statis tetap legacy; jawaban TEXT questionnaire tidak otomatis mengisi kolom interview tersebut.

Contoh PATCH attendance:

```json
{ "present_days": 18, "permit_days": 1, "notes": "Rekap periode berjalan." }
```

## 8. Workflow review dan status assessment

Referensi: [AssessmentWorkflowController](../../lazismu-backend/app/Http/Controllers/Api/AssessmentWorkflowController.php#L17), [ReviewAssessmentRequest](../../lazismu-backend/app/Http/Requests/Api/ReviewAssessmentRequest.php#L19), [StoreAssessmentReviewDetailsRequest](../../lazismu-backend/app/Http/Requests/Api/StoreAssessmentReviewDetailsRequest.php#L18), [AssessmentWorkflowService](../../lazismu-backend/app/Services/Assessment/AssessmentWorkflowService.php#L17). Test: [AssessmentWorkflowApiTest](../../lazismu-backend/tests/Feature/Api/AssessmentWorkflowApiTest.php#L37).

Status yang dipakai daftar assessment: `DRAFT`, `DIAJUKAN`, `REVIEW_KADIV`, `REVIEW_MANAGER`, `PERLU_REVISI`, `DISETUJUI`, `DITOLAK`, `SELESAI`.

| Method dan endpoint | Role, request, transisi |
|---|---|
| `POST /api/assessments/{assessment}/submit` | SDA; tanpa body. Memeriksa assessment dapat diedit. Legacy wajib memiliki skor semua indikator sesuai snapshot bobot; Question Bank wajib menjawab item wajib dan jawaban harus valid. `200`; transisi atomik DRAFT/PERLU_REVISI → DIAJUKAN → REVIEW_KADIV, membuat history/audit dan `submitted_at`. |
| `POST /api/assessments/{assessment}/kadiv-review` | Kadiv dengan scope divisi, hanya saat `REVIEW_KADIV`. Body `action=APPROVE|REVISION`, `comments` wajib non-whitespace untuk REVISION, `notes` opsional nullable. Approve → REVIEW_MANAGER; revision → PERLU_REVISI. `200`. |
| `POST /api/assessments/{assessment}/manager-review` | Manager, hanya saat `REVIEW_MANAGER`. Body sama; action dapat APPROVE, REVISION, atau REJECT. Approve → DISETUJUI; revision → PERLU_REVISI; reject → DITOLAK. `200`. |
| `POST /api/assessments/{assessment}/approve` | Kadiv atau Manager; action server-set APPROVE, body hanya `comments`/`notes` opsional nullable. Tetap harus berada di tahap review yang sesuai role. Transisi sama dengan approve di atas; `200`. |
| `POST /api/assessments/{assessment}/request-revision` | Kadiv atau Manager, hanya di tahap review role tersebut. Body `comments` wajib non-whitespace; `notes` opsional. Status menjadi PERLU_REVISI; `200`. |
| `POST /api/assessments/{assessment}/reject` | Manager saja, hanya di tahap review Manager. Body `comments`/`notes` opsional nullable. Status menjadi DITOLAK; `200`. |
| `POST /api/assessments/{assessment}/complete` | Manager saja; tanpa body; hanya untuk DISETUJUI. Status menjadi SELESAI, mengisi `completed_at`; `200`. |

Endpoint review menolak field status/aktor/role/timestamp yang dikendalikan server. Role salah `403`, assessment Kadiv di luar divisi `403` pada aksi review, field invalid atau transisi status tidak cocok `422`, ID tidak ada `404`. Response sukses `{message,data}` dengan representasi Assessment Resource.

Contoh review:

```json
{ "action": "APPROVE", "comments": "Layak diteruskan.", "notes": "Catatan reviewer." }
```

## 9. Laporan, dashboard, notifikasi

Referensi: [ReportController](../../lazismu-backend/app/Http/Controllers/Api/ReportController.php#L17), [DivisionReportResource](../../lazismu-backend/app/Http/Resources/Api/DivisionReportResource.php#L10), [ManagerDashboardController](../../lazismu-backend/app/Http/Controllers/Api/ManagerDashboardController.php#L11), [NotificationController](../../lazismu-backend/app/Http/Controllers/Api/NotificationController.php#L11). Test: [DivisionsReportsDashboardApiTest](../../lazismu-backend/tests/Feature/Api/DivisionsReportsDashboardApiTest.php#L57), [NotificationApiTest](../../lazismu-backend/tests/Feature/Api/NotificationApiTest.php#L20).

| Method dan endpoint | Role, query, response |
|---|---|
| `GET /api/reports` | SDA, Kadiv, Manager. Query `per_page` integer 1–100 (default 15), `page`, `search` max 100 (kode asesmen, nama/kode karyawan, posisi, nama divisi, atau data posisi/divisi promosi), `assessment_type_code` harus ada pada `assessment_types`, dan `status` salah satu status asesmen. Filter dan pagination diterapkan di database; urut ID turun. Kadiv wajib punya `division_id` (jika tidak `403`) dan hanya memperoleh assessment karyawan divisinya. SDA/Manager memperoleh lintas divisi. |
| `GET /api/manager/dashboard-summary` | Manager saja. Tanpa query. `200 {data:{total_assessments,waiting_manager_approval,promotion_assessments,completed_decisions}}`; nilai dihitung seluruh assessment, status REVIEW_MANAGER, tipe PROMOSI_KADIV, dan status DISETUJUI/DITOLAK/SELESAI. Tidak paginated. |
| `GET /api/notifications` | Semua user terautentikasi dan aktif; tanpa pagination/filter. Hanya notifikasi milik user, urut terbaru; tidak menandai sebagai dibaca. `200 {data:[{id,assessment_id,type,title,message,is_read,read_at,created_at}]}`. |
| `PATCH /api/notifications/{notification}/read` | User aktif; hanya pemilik notifikasi. Menetapkan `is_read=true` dan `read_at` ke waktu saat ini; pemanggilan berulang mempertahankan waktu baca pertama. `200` dengan `{message,data}`; ID yang bukan milik user memberikan `404`. |

`DivisionReportResource` per row mencakup `id`, `assessment_code`, `status`, employee/division, assessment_type, average/percentage score, attendance percentage, final result, latest `kadiv_review` dan `manager_review`, `promotion_detail`, serta created/submitted/completed timestamps. `assessment` pada response report tidak memuat semua detail/snapshot; gunakan endpoint assessment detail/questionnaire bila perlu.

Contoh response laporan (field nilai disederhanakan, envelope paginator tetap):

```json
{
  "message": "Laporan asesmen berhasil diambil.",
  "data": [
    {
      "id": 8421,
      "assessment_code": "ASM-2026-0001",
      "status": "SELESAI",
      "employee": {
        "id": 842, "employee_code": "KRY-2026-0001", "name": "Nama",
        "position": "Staff", "division": { "id": 3, "code": "OPS", "name": "Operasional" }
      },
      "assessment_type": { "code": "REKRUTMEN", "name": "Rekrutmen" },
      "average_score": "8.00",
      "score_percentage": "80.00",
      "attendance_percentage": "95.00",
      "final_result": null,
      "kadiv_review": null,
      "manager_review": null,
      "promotion_detail": null
    }
  ],
  "links": { "first": "...", "last": "...", "prev": null, "next": null },
  "meta": { "current_page": 1, "per_page": 15, "total": 1 }
}
```

## 10. Ketentuan transaksi, locking, dan cutover

- Create assessment baru tidak memiliki fallback legacy. Dalam transaksi, service mengunci row `assessment_types` untuk jenis tersebut, memilih tepat satu PUBLISHED, memvalidasi indikator/items, membuat assessment, snapshot pertanyaan/indikator, history, dan audit. Jika tidak ada PUBLISHED, gagal `409` tanpa membuat assessment.
- Publish konfigurasi dan perubahan indikator menggunakan lock row jenis assessment yang sama. Publish mengganti status konfigurasi lama dan baru secara atomik. Mutasi yang menginvalidasi konfigurasi PUBLISHED ditolak, bukan diterapkan parsial.
- PATCH jawaban mengunci assessment dan snapshot/answer terkait; perubahan jawaban, audit, agregat skor, dan summary terjadi dalam satu transaksi. Submit memakai lock assessment yang sama sehingga tidak membaca jawaban yang sedang ditulis.
- Question Bank memakai snapshot sebagai sumber historis. Mengubah/menonaktifkan bank atau indikator tidak boleh mengubah questionnaire/scoring assessment yang sudah dibuat.
- Assessment lama tanpa snapshot tetap LEGACY; tidak ada backfill. GET scores kompatibel dengan dua mode; POST/PATCH scores hanya untuk mode legacy.

## 11. Temuan kontrak dan perhatian Tahap 8

1. **Bentuk questionnaire memuat dua representasi.** Source mengembalikan `questionnaire.questions` (field `required`, `order`, `scale`) dan `questionnaire.items` (field `is_required`, `display_order`, `question_scale_min`, `question_scale_max`) sekaligus. Spesifikasi final lebih mencontohkan bentuk `items`; sepakati satu bentuk yang dipakai UI sebelum integrasi agar tidak ada dua mapper berbeda.
2. **Questionnaire legacy selalu berupa object.** Source mengembalikan `mode: LEGACY` dengan array kosong dan `configuration_id: null`; spesifikasi final juga membolehkan `questionnaire: null`. Frontend sebaiknya memeriksa `mode`, bukan mengasumsikan null.
3. **GET published dan create assessment punya hasil “belum terbit” berbeda.** GET `/question-bank/configurations/published` mengembalikan `404` jika tidak ada; POST assessment mengembalikan `409` dengan `code: QUESTION_CONFIGURATION_NOT_PUBLISHED`. Frontend harus membedakan keduanya.
4. **Ekspor laporan mengambil semua halaman secara bertahap.** Tabel tetap memakai pagination server-side; ekspor mengirim request per halaman dengan `per_page=100` dan mempertahankan filter yang dipilih. Ekspor bisa memerlukan beberapa request untuk histori yang besar.
5. **Route probe role masih ada.** `/api/test/sda`, `/api/test/kadiv`, dan `/api/test/manager` terdaftar di route aplikasi. Route ini bukan bagian kontrak bisnis Fase 2–4 dan sebaiknya tidak dipakai UI; penanganan produksi perlu diputuskan terpisah.
6. **Endpoint interview/test/attendance adalah jalur legacy.** Jangan memetakan jawaban dynamic Question Bank ke endpoint interview statis; jawaban dinamis disimpan lewat `question-answers`, sementara tes dan attendance tetap endpoint tersendiri.

## 12. Cakupan dokumen dan test acuan

Dokumen mencakup 61 endpoint fungsional/pendukung yang terdaftar: autentikasi/password reset, employee/division, indikator/Question Bank, assessment/questionnaire/answers/scoring/workflow, reports/dashboard, dan notifikasi. Tiga route probe role dicatat terpisah sebagai temuan di atas.

Test acuan dibaca secara statis, tidak dijalankan pada tahap dokumentasi:

- Question Bank: [QuestionBankQuestionApiTest](../../lazismu-backend/tests/Feature/Api/QuestionBankQuestionApiTest.php), [QuestionBankConfigurationPublishApiTest](../../lazismu-backend/tests/Feature/Api/QuestionBankConfigurationPublishApiTest.php), [IndicatorApiTest](../../lazismu-backend/tests/Feature/Api/IndicatorApiTest.php).
- Assessment dan pengerjaan: [AssessmentApiTest](../../lazismu-backend/tests/Feature/Api/AssessmentApiTest.php), [AssessmentAnswerApiTest](../../lazismu-backend/tests/Feature/Api/AssessmentAnswerApiTest.php), [AssessmentQuestionBankAggregationApiTest](../../lazismu-backend/tests/Feature/Api/AssessmentQuestionBankAggregationApiTest.php).
- Skor dan workflow: [AssessmentScoringApiTest](../../lazismu-backend/tests/Feature/Api/AssessmentScoringApiTest.php), [AssessmentWorkflowApiTest](../../lazismu-backend/tests/Feature/Api/AssessmentWorkflowApiTest.php).
- Data terkait, dashboard, dan auth: [EmployeeApiTest](../../lazismu-backend/tests/Feature/Api/EmployeeApiTest.php), [DivisionsReportsDashboardApiTest](../../lazismu-backend/tests/Feature/Api/DivisionsReportsDashboardApiTest.php), [NotificationApiTest](../../lazismu-backend/tests/Feature/Api/NotificationApiTest.php), [ApiAuthenticationTest](../../lazismu-backend/tests/Feature/ApiAuthenticationTest.php), [PasswordResetApiTest](../../lazismu-backend/tests/Feature/PasswordResetApiTest.php).

**Ringkasan:** kontrak aktual menyediakan seluruh alur Question Bank → snapshot assessment → jawaban → agregasi skor → submit/review → laporan, dengan role dan scope divisi pada backend. Sebelum Tahap 8, frontend perlu mengikuti paginator Laravel, menangani perbedaan `404`/`409`, memilih representasi questionnaire, dan tidak mengandalkan endpoint probe.
