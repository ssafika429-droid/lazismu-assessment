// Bagian B. Data Absensi & Kedisiplinan.
//
// Persentase kehadiran mengikuti rumus backend yang sudah berlaku
// (lazismu-backend/app/Services/Assessment/AssessmentService.php, recordAttendance):
//   (Hadir + Izin + Sakit + Dinas Luar) / Hari Kerja x 100, dibulatkan 2 desimal.
// Nilai yang disimpan tetap dihitung backend. Fungsi di sini hanya untuk pratinjau
// di formulir, agar angka di layar sama dengan Detail Asesmen dan laporan.

// Aturan absensi per jenis asesmen (dipakai bersama oleh kedua formulir).
// Rekrutmen: absensi tidak wajib. Jenis lain mengikuti ketentuan yang berlaku (wajib).
// Backend tidak mewajibkan baris absensi untuk jenis mana pun saat pengiriman,
// tetapi tetap menolak data absensi yang diisi sebagian/tidak valid (work_days >= 1, maks 100%).
export const ATTENDANCE_OPTIONAL_TYPES = ["REKRUTMEN"];

export const isAttendanceRequired = (assessmentTypeCode) =>
  !ATTENDANCE_OPTIONAL_TYPES.includes(assessmentTypeCode);

// True bila absensi boleh dilewati sepenuhnya: jenis tidak mewajibkan dan tidak ada isian.
export const shouldSkipAttendance = (assessmentTypeCode, values) =>
  !isAttendanceRequired(assessmentTypeCode) &&
  values.every((value) => value === "" || value == null || String(value).trim() === "");

export const ATTENDANCE_OVER_LIMIT_MESSAGE =
  "Jumlah hari hadir tidak boleh melebihi jumlah hari kerja.";

const isBlank = (value) => value === "" || value == null;

function toCount(value) {
  if (isBlank(value)) return 0;
  const number = Number(value);
  return Number.isFinite(number) ? number : Number.NaN;
}

export function calculateAttendancePercentage({
  workDays,
  present,
  permit,
  sick,
  businessTrip = 0,
}) {
  if (isBlank(workDays)) return null;
  const days = Number(workDays);
  if (!Number.isFinite(days) || days <= 0) return null;

  const counted = [present, permit, sick, businessTrip].map(toCount);
  if (counted.some(Number.isNaN)) return null;

  const attended = counted.reduce((sum, value) => sum + value, 0);
  const percentage = (attended / days) * 100;
  return Math.round((percentage + Number.EPSILON) * 100) / 100;
}

// Pesan yang sama dengan penolakan backend, ditampilkan sebelum menyimpan.
export function validateAttendancePercentage(input) {
  const percentage = calculateAttendancePercentage(input);
  if (percentage !== null && percentage > 100) {
    return `${ATTENDANCE_OVER_LIMIT_MESSAGE} Hadir, izin, sakit, dan dinas luar dihitung masuk.`;
  }
  return "";
}

export function formatAttendancePercentage(percentage) {
  if (percentage === null || percentage === undefined) return "—";
  return `${percentage.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
}

// Membaca respons GET /api/assessments/{id}/attendance.
// Backend mengirim { data: null } jika asesmen belum punya data absensi.
export function readSavedAttendance(responseBody) {
  const data = responseBody?.data;
  if (!data) return null;
  const businessTripDays = Number(data.business_trip_days);
  return {
    businessTripDays:
      Number.isInteger(businessTripDays) && businessTripDays >= 0
        ? businessTripDays
        : null,
  };
}

// Payload PUT /api/assessments/{id}/attendance.
// - period_name diambil dari periode penilaian bagian A.
// - Dinas Luar tidak punya isian di formulir: nilai yang sudah tersimpan dikirim kembali
//   apa adanya agar tidak tertimpa 0. Untuk absensi baru nilainya 0 seperti sebelumnya.
// - Field yang tidak diisi formulir (late, notes) tidak dikirim, sehingga backend
//   mempertahankan nilai yang sudah tersimpan.
export function buildAttendancePayload({
  workDays,
  present,
  permit,
  sick,
  leave,
  absent,
  periodName,
  saved,
}) {
  const count = (value) => (isBlank(value) ? 0 : Number(value));
  const payload = {
    work_days: Number(workDays),
    present_days: count(present),
    permit_days: count(permit),
    sick_days: count(sick),
    leave_days: count(leave),
    alpha: count(absent),
    period_name: String(periodName ?? "").trim(),
  };

  if (!saved) {
    payload.business_trip_days = 0;
  } else if (saved.businessTripDays !== null) {
    payload.business_trip_days = saved.businessTripDays;
  } else {
    throw new Error(
      "Nilai dinas luar yang tersimpan tidak terbaca. Penyimpanan absensi dibatalkan agar data tidak tertimpa.",
    );
  }

  return payload;
}
