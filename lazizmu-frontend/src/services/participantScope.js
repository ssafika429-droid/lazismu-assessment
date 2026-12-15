// Aturan cakupan peserta penilaian. Harus sama dengan
// lazismu-backend/app/Support/AssessmentParticipantScope.php.
// Backend tetap menjadi penentu akhir; aturan di sini hanya untuk tampilan.

export const PARTICIPANT_SCOPES = Object.freeze([
  Object.freeze({
    code: "REKRUTMEN",
    label: "Rekrutmen",
    statuses: Object.freeze(["Calon Karyawan"]),
    path: "/rekrutmen",
    menu: "rekrutmen",
    assessmentAvailable: true,
  }),
  Object.freeze({
    code: "STUDI_KONTRAK",
    label: "Studi Kontrak",
    statuses: Object.freeze(["Karyawan Studi", "Karyawan Kontrak"]),
    path: "/karyawan-kontrak",
    menu: "studi",
    assessmentAvailable: true,
  }),
  Object.freeze({
    code: "PROMOSI_KADIV",
    label: "Promosi Kadiv",
    statuses: Object.freeze(["Kandidat Promosi Kadiv"]),
    path: "/promosi-kadiv",
    menu: "promosi",
    assessmentAvailable: true,
  }),
  // Kandidat Promosi Manager: jenis asesmen PROMOSI_MANAGER baru tersedia setelah barisnya
  // ada di database (migrasi 2026_12_10_000002). Sampai itu, aturan statis ini menutup tombol
  // mulai; halaman yang membaca daftar jenis asesmen dari API dapat membukanya (lihat canStartAssessment).
  Object.freeze({
    code: "PROMOSI_MANAGER",
    label: "Promosi Manager",
    statuses: Object.freeze(["Kandidat Promosi Manager"]),
    path: "/promosi-manager",
    menu: "promosiManager",
    assessmentAvailable: false,
  }),
]);

export const PARTICIPANT_STATES = Object.freeze({
  not_started: "Belum dinilai",
  in_progress: "Sedang berjalan",
  finished: "Selesai",
});

export function getParticipantScope(typeCode) {
  return PARTICIPANT_SCOPES.find((scope) => scope.code === typeCode) ?? null;
}

export function getScopeForEmployeeStatus(status) {
  const normalized = String(status ?? "").trim();
  return PARTICIPANT_SCOPES.find((scope) => scope.statuses.includes(normalized)) ?? null;
}

// registeredCodes: kode jenis asesmen yang benar-benar terdaftar di API (opsional).
export function canStartAssessment(scope, registeredCodes = null) {
  if (!scope) return false;
  if (scope.assessmentAvailable) return true;
  return Array.isArray(registeredCodes) && registeredCodes.includes(scope.code);
}

export function isEmployeeInScope(typeCode, status) {
  const scope = getParticipantScope(typeCode);
  if (!scope) return true;
  return scope.statuses.includes(String(status ?? "").trim());
}

export function normalizeParticipantResponse(responseData) {
  const items = Array.isArray(responseData?.data) ? responseData.data : [];
  const meta = responseData?.meta ?? {};
  const summary = responseData?.summary ?? {};
  const scope = responseData?.scope ?? {};

  return {
    items: items
      .filter((item) => item?.employee?.id != null)
      .map((item) => ({
        employee: item.employee,
        state: PARTICIPANT_STATES[item.state] ? item.state : "not_started",
        assessmentCount: Number(item.assessment_count ?? 0),
        currentAssessment: item.current_assessment ?? null,
      })),
    meta: {
      currentPage: Number(meta.current_page ?? 1),
      lastPage: Math.max(1, Number(meta.last_page ?? 1)),
      total: Number(meta.total ?? items.length),
    },
    assessmentAvailable: typeof scope.assessment_available === "boolean"
      ? scope.assessment_available
      : null,
    summary: {
      total: Number(summary.total ?? 0),
      not_started: Number(summary.not_started ?? 0),
      in_progress: Number(summary.in_progress ?? 0),
      finished: Number(summary.finished ?? 0),
    },
  };
}
