import { forwardRef, useImperativeHandle } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

// Peringatan global (Alert): validasi multi-bagian. Edit / perbaikan / pengajuan ulang asesmen DRAFT dan PERLU_REVISI untuk keempat objek:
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


describe("Peringatan validasi multi-bagian", { timeout: 20000 }, () => {
  it("menyimpan form yang belum lengkap menampilkan satu daftar bagian peringatan (kuning), bukan beberapa pesan terpisah", async () => {
    await setup(OBJECTS[2], { status: "DRAFT", edit: false });
    fireEvent.click((await screen.findAllByRole("button", { name: "Buat draft" }, { timeout: 5000 }))[0]);
    const alert = (await screen.findAllByRole("alert", {}, { timeout: 5000 })).find((el) => /bagian yang perlu dilengkapi/.test(el.textContent));
    expect(alert).toBeTruthy();
    expect(alert.textContent).toMatch(/Masih ada 2 bagian/);
    expect(alert.querySelectorAll("li").length).toBe(2);
    expect(alert.textContent).toMatch(/Periode penilaian wajib diisi/);
    expect(alert.textContent).toMatch(/Data kehadiran/);
    // Pesan yang sama tidak muncul berulang pada layar.
    expect(screen.getAllByText(/Periode penilaian wajib diisi/).length).toBe(1);
    expect(api.createAssessment).not.toHaveBeenCalled();
  });
});
