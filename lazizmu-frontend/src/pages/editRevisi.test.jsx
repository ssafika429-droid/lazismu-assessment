import { forwardRef, useImperativeHandle } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

// Edit / perbaikan / pengajuan ulang asesmen DRAFT dan PERLU_REVISI untuk keempat objek:
// asesmen lama dimuat otomatis (tanpa membuat asesmen baru), label tombol mengikuti konteks,
// dan galat izin tidak disamarkan sebagai kegagalan memuat formulir.

vi.hoisted(() => { globalThis.process.env.VITE_API_BASE_URL = "http://127.0.0.1:8011"; });
vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8011");

const api = vi.hoisted(() => ({
  employeeOptions: vi.fn(), listAssessments: vi.fn(), createAssessment: vi.fn(), getAssessment: vi.fn(),
  getQuestionnaire: vi.fn(), getAttendance: vi.fn(), getTest: vi.fn(), getInterview: vi.fn(),
  listFiles: vi.fn(), listIndicators: vi.fn(), panelProps: vi.fn(),
}));

vi.mock("../services/api", async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    employeeService: { ...original.employeeService, options: api.employeeOptions },
    indicatorService: { ...original.indicatorService, list: api.listIndicators },
    assessmentService: {
      ...original.assessmentService,
      list: api.listAssessments, create: api.createAssessment, get: api.getAssessment,
      getQuestionnaire: api.getQuestionnaire, getAttendance: api.getAttendance, getTest: api.getTest,
      getInterview: api.getInterview, listFiles: api.listFiles,
    },
  };
});
const hook = vi.hoisted(() => ({ status: "ready", httpStatus: null }));
vi.mock("../hooks/usePublishedQuestionBank", () => ({
  default: () => ({
    configuration: null,
    status: hook.status,
    httpStatus: hook.httpStatus,
    assessmentTypeId: 1,
    assessmentTypes: [
      { id: 1, code: "REKRUTMEN", name: "Rekrutmen" },
      { id: 2, code: "STUDI_KONTRAK", name: "Karyawan Kontrak" },
      { id: 3, code: "PROMOSI_KADIV", name: "Promosi Kadiv" },
      { id: 4, code: "PROMOSI_MANAGER", name: "Promosi Manager" },
    ],
    reload: vi.fn(),
  }),
}));
vi.mock("../components/AssessmentQuestionnairePanel", () => ({
  default: forwardRef(function Stub(props, ref) {
    api.panelProps(props);
    useImperativeHandle(ref, () => ({ saveAnswers: vi.fn() }));
    return <div>Panel pertanyaan</div>;
  }),
}));
vi.mock("../components/PublishedQuestionBankPreview", () => ({ default: () => null }));
vi.mock("../layouts/SidebarDinamis", () => ({ default: () => null }));
vi.mock("../layouts/NavbarHeader", () => ({ default: () => null }));
vi.mock("../auth/auth", async (importOriginal) => ({
  ...(await importOriginal()),
  useAuth: () => ({ user: { name: "QA SDA", role: "sda" }, logout: vi.fn() }),
}));

const { default: FormPenilaian } = await import("./sda/FormPenilaian.jsx");

const EMPLOYEE = { id: 98, employee_code: "098", name: "Fitri", status: "Calon Karyawan" };
const OBJECTS = [
  { code: "REKRUTMEN", name: "Rekrutmen", promo: false },
  { code: "STUDI_KONTRAK", name: "Karyawan Kontrak", promo: false },
  { code: "PROMOSI_KADIV", name: "Promosi Kadiv", promo: true },
  { code: "PROMOSI_MANAGER", name: "Promosi Manager", promo: true },
];

const rowFor = (object, status) => ({
  id: 1, assessment_code: "ASM-2026-0001", status, employee: EMPLOYEE, employee_id: 98,
  assessment_type: { code: object.code }, period: { name: "Desember" },
});

async function setup(object, { status = "PERLU_REVISI", serverStatus = status, edit = true, existing = [], choose = true, chooseName } = {}) {
  const row = rowFor(object, status);
  api.employeeOptions.mockResolvedValue({ data: { data: [EMPLOYEE] } });
  api.listIndicators.mockResolvedValue({ data: { data: [] } });
  api.listAssessments.mockImplementation(async ({ status: filter }) => ({ data: { data: existing.filter((item) => item.status === filter) } }));
  api.getQuestionnaire.mockResolvedValue({ data: { data: { questionnaire: { mode: "QUESTION_BANK" } } } });
  api.getAttendance.mockResolvedValue({ data: { data: null } });
  api.getInterview.mockResolvedValue({ data: { data: null } });
  api.getTest.mockResolvedValue({ data: { data: null } });
  api.getAssessment.mockResolvedValue({ data: { data: {
    id: 1, assessment_code: "ASM-2026-0001", status: serverStatus, sda_conclusion: null,
    division_review: serverStatus === "PERLU_REVISI" ? { decision: "REVISION", note: "Perbaiki uraian komitmen", reviewer_name: "Budi Kadiv", reviewed_at: "2026-12-10T10:00:00Z" } : null,
    manager_decision: null,
  } } });
  api.listFiles.mockResolvedValue({ data: { data: [], meta: { assessment_status: serverStatus, permissions: { can_upload: true, can_delete: true }, limits: { max_files: 10 } } } });
  render(
    <MemoryRouter initialEntries={[{ pathname: "/penilaian", state: edit
      ? { amil: row, assessmentType: object.code, from: "/rekrutmen" }
      : { amil: { employee: EMPLOYEE, employee_id: 98 }, assessmentType: object.code } }]}>
      <FormPenilaian />
    </MemoryRouter>,
  );
  if (!choose) return;
  // Layar awal: formulir baru dimuat setelah pengguna memilih tindakan.
  const name = chooseName ?? (edit ? (status === "DRAFT" ? "Edit Assessment" : "Perbaiki Assessment") : "Buat Assessment");
  fireEvent.click(await screen.findByRole("button", { name }, { timeout: 5000 }));
}

beforeEach(() => { vi.resetAllMocks(); hook.status = "ready"; hook.httpStatus = null; });
afterEach(() => cleanup());

describe.each(OBJECTS)("$name — Edit asesmen lama", (object) => {
  it("PERLU_REVISI: langsung memuat asesmen lama, tanpa klik dan tanpa membuat asesmen baru", async () => {
    await setup(object, { status: "PERLU_REVISI" });
    await waitFor(() => expect(api.panelProps.mock.calls.some(([props]) => props.assessmentId === 1 && props.status === "PERLU_REVISI")).toBe(true), { timeout: 5000 });
    expect(api.createAssessment).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Buat draft|Lanjutkan draft|Buat \/ lanjutkan draft/ })).toBeNull();
    expect(screen.getAllByRole("button", { name: "💾 Simpan perubahan" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "Ajukan ulang ke Kadiv" }).length).toBeGreaterThan(0);
    const context = await screen.findByLabelText("Konteks asesmen");
    expect(context.textContent).toMatch(/Perbaiki asesmen ASM-2026-0001 \(#1\)/);
    expect(context.textContent).toMatch(/Perbaiki uraian komitmen/);
    expect(context.textContent).toMatch(/Budi Kadiv/);
    expect(screen.getAllByRole("button", { name: "Lihat detail" }).length).toBeGreaterThan(0);
  });

  it("DRAFT: Edit memuat asesmen lama; tombol 'Simpan perubahan' dan 'Submit Penilaian ke Kadiv'", async () => {
    await setup(object, { status: "DRAFT" });
    await waitFor(() => expect(api.panelProps.mock.calls.some(([props]) => props.assessmentId === 1 && props.status === "DRAFT")).toBe(true), { timeout: 5000 });
    expect(api.createAssessment).not.toHaveBeenCalled();
    expect(screen.getAllByRole("button", { name: "Submit Penilaian ke Kadiv" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Ajukan ulang ke Kadiv" })).toBeNull();
    expect((await screen.findByLabelText("Konteks asesmen")).textContent).toMatch(/Edit asesmen ASM-2026-0001/);
  });

  it("menyimpan setelah Edit tidak pernah membuat asesmen baru (tidak duplikat)", async () => {
    await setup(object, { status: "PERLU_REVISI" });
    await waitFor(() => expect(api.panelProps).toHaveBeenCalled(), { timeout: 5000 });
    fireEvent.click(screen.getAllByRole("button", { name: "💾 Simpan perubahan" })[0]);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(api.createAssessment).not.toHaveBeenCalled();
  });

  it("asesmen yang di server sudah tidak DRAFT/PERLU_REVISI tidak dibuka untuk edit", async () => {
    await setup(object, { status: "PERLU_REVISI", serverStatus: "REVIEW_KADIV" });
    expect(await screen.findByText(/tidak dapat diedit lagi/, {}, { timeout: 5000 })).toBeTruthy();
    expect(api.panelProps).not.toHaveBeenCalled();
    expect(api.createAssessment).not.toHaveBeenCalled();
  });

  it("tanpa Edit: label awal 'Buat draft', 'Lanjutkan draft', atau 'Perbaiki asesmen' sesuai asesmen yang sudah ada", async () => {
    await setup(object, { edit: false });
    expect((await screen.findAllByRole("button", { name: "Buat draft" }, { timeout: 5000 })).length).toBeGreaterThan(0);
    cleanup();
    await setup(object, { edit: false, existing: [{ id: 9, status: "DRAFT", employee: { id: 98 } }] });
    expect((await screen.findAllByRole("button", { name: "Lanjutkan draft" }, { timeout: 5000 })).length).toBeGreaterThan(0);
    cleanup();
    await setup(object, { edit: false, existing: [{ id: 9, status: "PERLU_REVISI", employee: { id: 98 } }] });
    expect((await screen.findAllByRole("button", { name: "Perbaiki asesmen" }, { timeout: 5000 })).length).toBeGreaterThan(0);
  });
});

describe.each(OBJECTS)("$name — layar awal sebelum formulir dibuka", (object) => {
  const FORM_MARKERS = [/Data Absensi/, /Hasil Psikotes/, /Rekomendasi & Kesimpulan SDA/, /Panel pertanyaan/, /Dokumen Pendukung/];
  const expectNoForm = () => {
    FORM_MARKERS.forEach((marker) => expect(screen.queryByText(marker)).toBeNull());
    expect(screen.queryByRole("textbox", { name: "Catatan Kesimpulan & Rekomendasi SDA" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Simpan perubahan|Simpan Draft|Submit Penilaian|Ajukan ulang/ })).toBeNull();
    expect(api.getQuestionnaire).not.toHaveBeenCalled();
    expect(api.getAssessment).not.toHaveBeenCalled();
    expect(api.panelProps).not.toHaveBeenCalled();
  };

  it("baru: hanya petunjuk dan 'Buat Assessment' (tanpa Edit/Perbaiki), formulir belum ada", async () => {
    await setup(object, { edit: false, choose: false });
    expect(await screen.findByRole("button", { name: "Buat Assessment" }, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText(/Silakan pilih tindakan untuk memulai atau melanjutkan assessment/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Lanjutkan Draft|Edit Assessment|Perbaiki Assessment/ })).toBeNull();
    expectNoForm();
    expect(api.createAssessment).not.toHaveBeenCalled();
  });

  it("klik 'Buat Assessment' menampilkan formulir baru tanpa membuat asesmen", async () => {
    await setup(object, { edit: false });
    expect(await screen.findByText(/Data Absensi/, {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Buat Assessment" })).toBeNull();
    expect(api.createAssessment).not.toHaveBeenCalled();
    expect(api.getAssessment).not.toHaveBeenCalled();
  });

  it("ada draft: tersedia 'Lanjutkan Draft'; formulir belum ada sampai dipilih, lalu memuat draft yang sama tanpa membuat baru", async () => {
    const draft = { id: 1, assessment_code: "ASM-2026-0001", status: "DRAFT", employee: EMPLOYEE, employee_id: 98, assessment_type: { code: object.code } };
    await setup(object, { edit: false, choose: false, status: "DRAFT", existing: [draft] });
    const button = await screen.findByRole("button", { name: "Lanjutkan Draft ASM-2026-0001" }, { timeout: 5000 });
    expect(screen.queryByRole("button", { name: /Edit Assessment|Perbaiki Assessment/ })).toBeNull();
    expectNoForm();
    fireEvent.click(button);
    await waitFor(() => expect(api.panelProps.mock.calls.some(([props]) => props.assessmentId === 1)).toBe(true), { timeout: 5000 });
    expect((await screen.findByLabelText("Konteks asesmen")).textContent).toMatch(/Lanjutkan draft ASM-2026-0001 \(#1\)/);
    expect(api.createAssessment).not.toHaveBeenCalled();
  });

  it("PERLU_REVISI dibuka lewat Edit: hanya 'Perbaiki Assessment' dan 'Lihat Detail'; formulir belum dimuat", async () => {
    await setup(object, { status: "PERLU_REVISI", choose: false });
    expect(await screen.findByRole("button", { name: "Perbaiki Assessment" }, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lihat Detail" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Buat Assessment|Edit Assessment|Lanjutkan Draft/ })).toBeNull();
    expectNoForm();
  });

  it("DRAFT dibuka lewat Edit: hanya 'Edit Assessment'", async () => {
    await setup(object, { status: "DRAFT", choose: false });
    expect(await screen.findByRole("button", { name: "Edit Assessment" }, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Buat Assessment|Perbaiki Assessment|Lanjutkan Draft/ })).toBeNull();
    expectNoForm();
  });

  it("asesmen berstatus lain tidak punya tombol edit, hanya 'Lihat Detail'", async () => {
    await setup(object, { status: "REVIEW_KADIV", choose: false });
    expect(await screen.findByText(/tidak dapat diedit lagi/, {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Buat Assessment|Edit Assessment|Perbaiki Assessment/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Lihat Detail" })).toBeTruthy();
  });

  it("keluar lalu membuka kembali: kembali ke layar awal dan data lama dimuat ulang dari server", async () => {
    await setup(object, { status: "PERLU_REVISI" });
    await waitFor(() => expect(api.panelProps.mock.calls.some(([props]) => props.assessmentId === 1)).toBe(true), { timeout: 5000 });
    cleanup();
    api.panelProps.mockClear();
    api.getAssessment.mockClear();
    await setup(object, { status: "PERLU_REVISI", choose: false });
    expect(await screen.findByRole("button", { name: "Perbaiki Assessment" }, { timeout: 5000 })).toBeTruthy();
    expect(api.panelProps).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Perbaiki Assessment" }));
    await waitFor(() => expect(api.getAssessment).toHaveBeenCalledWith(1), { timeout: 5000 });
    await waitFor(() => expect(api.panelProps.mock.calls.some(([props]) => props.assessmentId === 1 && props.status === "PERLU_REVISI")).toBe(true), { timeout: 5000 });
    expect(api.createAssessment).not.toHaveBeenCalled();
  });
});

describe("Rekrutmen tanpa absensi", () => {
  it("Edit asesmen yang belum punya absensi/periode tetap bisa disimpan (periode tidak menghalangi)", async () => {
    await setup(OBJECTS[0], { status: "PERLU_REVISI" });
    await waitFor(() => expect(api.panelProps).toHaveBeenCalled(), { timeout: 5000 });
    fireEvent.click(screen.getAllByRole("button", { name: "💾 Simpan perubahan" })[0]);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(screen.queryByText("Periode penilaian wajib diisi.")).toBeNull();
  });
});

describe("Galat formulir terbit tidak menyamarkan masalah hak akses", () => {
  it("403 tampil sebagai pesan hak akses, bukan 'belum dapat diperiksa'", async () => {
    hook.status = "forbidden"; hook.httpStatus = 403;
    await setup(OBJECTS[0], { edit: false });
    expect(await screen.findByText(/tidak berhak mengisi penilaian/, {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByText(/belum dapat diperiksa/)).toBeNull();
  });

  it("500 tampil sebagai gangguan server dengan tombol coba lagi", async () => {
    hook.status = "error"; hook.httpStatus = 500;
    await setup(OBJECTS[0], { edit: false });
    expect(await screen.findByText(/Server sedang bermasalah/, {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Coba lagi" })).toBeTruthy();
  });

  it("galat jaringan/respons lain tetap 'belum dapat diperiksa'", async () => {
    hook.status = "error"; hook.httpStatus = null;
    await setup(OBJECTS[0], { edit: false });
    expect(await screen.findByText(/belum dapat diperiksa/, {}, { timeout: 5000 })).toBeTruthy();
  });
});
