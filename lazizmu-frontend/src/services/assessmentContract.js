
const assessmentTypeCodeByLabel = {
  "Rekrutmen Calon Karyawan": "REKRUTMEN",
  "Evaluasi Masa Studi": "STUDI_KONTRAK",
  "Promosi Kadiv": "PROMOSI_KADIV",
  "Promosi Manager": "PROMOSI_MANAGER",
  "Promosi Menuju Kepala Divisi (Kadiv)": "PROMOSI_KADIV",
  "Studi Menuju Kontrak": "STUDI_KONTRAK",
  "Rekrutmen Calon Amil": "REKRUTMEN",
};

export function getAssessmentTypeCode(label) {
  const code = assessmentTypeCodeByLabel[label] || (
    ["REKRUTMEN", "STUDI_KONTRAK", "PROMOSI_KADIV", "PROMOSI_MANAGER"].includes(label)
      ? label
      : null
  );

  if (!code) {
    throw new Error(
      `Jenis asesmen "${label}" tidak memiliki kode yang dikenal.`,
    );
  }

  return code;
}

export function validateAssessmentForm({
  employeeId,
  period,
  attendance,
  scores,
  requireDatabaseId = true,
  requireScores = true,
  attendanceRequired = true,
}) {
  const numericEmployeeId = Number(employeeId);

  if (
    (requireDatabaseId &&
      (!Number.isInteger(numericEmployeeId) || numericEmployeeId <= 0)) ||
    (!requireDatabaseId && !String(employeeId || "").trim())
  ) {
    return "Pilih karyawan dengan ID database numerik yang valid.";
  }

  if (!period || !String(period).trim()) {
    return "Periode penilaian wajib diisi.";
  }

  const attendanceCounts = [
    attendance.workDays,
    attendance.present,
    attendance.permission,
    attendance.sick,
    attendance.leave,
    attendance.absent,
  ];

  // Rekrutmen: absensi tidak wajib. Bila tidak ada yang diisi, bagian ini dilewati;
  // bila sebagian diisi, aturan absensi tetap berlaku agar data tidak setengah-setengah.
  const attendanceUntouched = attendanceCounts.every(
    (value) => value === "" || value == null,
  );

  const skipAttendance = !attendanceRequired && attendanceUntouched;

  if (
    !skipAttendance &&
    attendanceCounts.some(
      (value) =>
        value === "" ||
        value == null ||
        !Number.isInteger(Number(value)) ||
        Number(value) < 0,
    )
  ) {
    return "Data absensi harus berupa bilangan bulat nol atau lebih.";
  }

  if (!skipAttendance && Number(attendance.workDays) === 0) {
    return "Jumlah hari kerja harus lebih dari nol.";
  }

  if (
    !skipAttendance &&
    attendanceCounts
      .slice(1)
      .reduce((sum, value) => sum + Number(value), 0) >
    Number(attendance.workDays)
  ) {
    return "Total hadir, izin, sakit, cuti, dan alpa tidak boleh melebihi hari kerja.";
  }

  const enteredScores = Object.values(scores || {}).filter(
    (score) => score !== undefined,
  );
  if (
    (requireScores && enteredScores.length === 0) ||
    (requireScores && enteredScores.length !== Object.keys(scores || {}).length) ||
    enteredScores.some(
      (score) =>
        !Number.isInteger(Number(score)) ||
        Number(score) < 1 ||
        Number(score) > 10,
    )
  ) {
    return "Nilai setiap indikator harus berada pada rentang 1 sampai 10.";
  }

  return "";
}

// Payload khusus POST /api/assessments
export function buildAssessmentPayload({
  employeeId,
  assessmentTypeId,
  assessmentPeriodId = null,
}) {
  const numericEmployeeId = Number(employeeId);

  if (
    !Number.isInteger(numericEmployeeId) ||
    numericEmployeeId <= 0
  ) {
    throw new Error("ID karyawan tidak valid.");
  }

  const numericPeriodId =
    assessmentPeriodId == null || assessmentPeriodId === ""
      ? null
      : Number(assessmentPeriodId);

  if (
    numericPeriodId !== null &&
    (!Number.isInteger(numericPeriodId) || numericPeriodId <= 0)
  ) {
    throw new Error("ID periode asesmen tidak valid.");
  }

  const numericAssessmentTypeId = Number(assessmentTypeId);
  if (!Number.isInteger(numericAssessmentTypeId) || numericAssessmentTypeId <= 0) {
    throw new Error("ID jenis asesmen dari server tidak valid.");
  }

  return {
    employee_id: numericEmployeeId,
    assessment_type_id: numericAssessmentTypeId,
    assessment_period_id: numericPeriodId,
  };
}
