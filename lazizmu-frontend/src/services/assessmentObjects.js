// Empat objek asesmen yang dikelola SDA. Setiap objek memetakan ke satu baris
// assessment_types di backend (kode di bawah = AssessmentType::CODES). Data indikator,
// versi formulir, dan snapshot asesmen dipisahkan per assessment_type_id oleh backend;
// Bank Soal (tabel questions) dipakai bersama oleh keempat objek.
export const ASSESSMENT_OBJECTS = [
  {
    slug: "rekrutmen",
    code: "REKRUTMEN",
    name: "Rekrutmen",
    subject: "Calon karyawan",
    penilaianPath: "/rekrutmen",
  },
  {
    slug: "karyawan-kontrak",
    code: "STUDI_KONTRAK",
    name: "Karyawan Kontrak",
    subject: "Karyawan kontrak",
    penilaianPath: "/karyawan-kontrak",
  },
  {
    slug: "promosi-kadiv",
    code: "PROMOSI_KADIV",
    name: "Promosi Kadiv",
    subject: "Kandidat Promosi Kepala Divisi",
    penilaianPath: "/promosi-kadiv",
  },
  {
    slug: "promosi-manager",
    code: "PROMOSI_MANAGER",
    name: "Promosi Manager",
    subject: "Kandidat Promosi Manager",
    penilaianPath: "/promosi-manager",
  },
];

export const KELOLA_STEPS = [
  { key: "indikator", label: "Indikator Penilaian" },
  { key: "bank", label: "Bank Soal" },
  { key: "susun", label: "Susun Formulir" },
  { key: "terbit", label: "Periksa & Terbitkan" },
];

export function findAssessmentObjectBySlug(slug) {
  return ASSESSMENT_OBJECTS.find((object) => object.slug === slug) ?? null;
}

export function findAssessmentObjectByCode(code) {
  return ASSESSMENT_OBJECTS.find((object) => object.code === code) ?? null;
}

export function kelolaPathFor(code, step) {
  const object = findAssessmentObjectByCode(code);
  if (!object) return "/dashboard";
  const base = `/kelola-asesmen/${object.slug}`;
  return step && step !== "indikator" ? `${base}?langkah=${step}` : base;
}
