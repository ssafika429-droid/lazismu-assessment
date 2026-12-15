import { forwardRef, useImperativeHandle } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

// Tahap 3 UAT — perbaikan alur: asesmen PERLU_REVISI dilanjutkan (bukan dibuat ulang),
// hasil psikotes dimuat ulang, dan daftar memakai periode/kehadiran/skor yang benar.

const api = vi.hoisted(() => ({
  employeeOptions: vi.fn(),
  listAssessments: vi.fn(),
  createAssessment: vi.fn(),
  getAssessment: vi.fn(),
  getQuestionnaire: vi.fn(),
  getAttendance: vi.fn(),
  getTest: vi.fn(),
  getInterview: vi.fn(),
  getConclusion: vi.fn(),
  listFiles: vi.fn(),
  listIndicators: vi.fn(),
  panelProps: vi.fn(),
}));

vi.mock("../services/api", async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    employeeService: { ...original.employeeService, options: api.employeeOptions },
    indicatorService: { ...original.indicatorService, list: api.listIndicators },
    assessmentService: {
      ...original.assessmentService,
      list: api.listAssessments,
      create: api.createAssessment,
      get: api.getAssessment,
      getQuestionnaire: api.getQuestionnaire,
      getAttendance: api.getAttendance,
      getTest: api.getTest,
      getInterview: api.getInterview,
      listFiles: api.listFiles,
    },
  };
});

vi.mock("../hooks/usePublishedQuestionBank", () => ({
  default: () => ({
    configuration: null,
    status: "ready",
    assessmentTypeId: 1,
    assessmentTypes: [{ id: 1, code: "REKRUTMEN", name: "Rekrutmen" }],
    reload: vi.fn(),
  }),
}));
vi.mock("../components/AssessmentQuestionnairePanel", () => ({
  default: forwardRef(function QuestionnaireStub(props, ref) {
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

vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8011");

const { default: FormPenilaian } = await import("./sda/FormPenilaian.jsx");
const { normalizeAssessmentRecord } = await import("../services/useApiList.js");

const LOAD = { timeout: 5000 };
const EMPLOYEE = { id: 5, employee_code: "EMP-5", name: "Siti Aminah", status: "Calon Karyawan" };

function mockApi({ listByStatus }) {
  api.employeeOptions.mockResolvedValue({ data: { data: [EMPLOYEE] } });
  api.listIndicators.mockResolvedValue({ data: { data: [] } });
  api.listAssessments.mockImplementation(async ({ status }) => ({ data: { data: listByStatus[status] ?? [] } }));
  api.getQuestionnaire.mockResolvedValue({ data: { data: { questionnaire: { mode: "QUESTION_BANK" } } } });
  api.getAttendance.mockResolvedValue({ data: { data: null } });
  api.getInterview.mockResolvedValue({ data: { data: null } });
  api.getTest.mockResolvedValue({ data: { data: { disc_result: "ISTJ", kreaplin_result: null, aik_result: "90", cognitive_result: null } } });
  api.getAssessment.mockResolvedValue({ data: { data: { id: 77, status: "PERLU_REVISI", sda_conclusion: null } } });
  api.listFiles.mockResolvedValue({ data: { data: [], meta: { assessment_status: "PERLU_REVISI", permissions: { can_upload: true, can_delete: true }, limits: { max_files: 10 } } } });
}

async function resume() {
  render(
    <MemoryRouter initialEntries={[{ pathname: "/penilaian", state: { amil: { employee_id: 5, employee: EMPLOYEE }, assessmentType: "REKRUTMEN" } }]}>
      <FormPenilaian />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Buat Assessment" }));
  await screen.findByRole("option", { name: /Siti Aminah/ }, LOAD);
  fireEvent.change(screen.getByText("PERIODE PENILAIAN *").parentElement.querySelector("input"), { target: { value: "Q1 2027" } });
  fireEvent.click((await screen.findAllByRole("button", { name: /^(Buat draft|Lanjutkan draft|Perbaiki asesmen)$/ }))[0]);
}

beforeEach(() => vi.resetAllMocks());
afterEach(() => cleanup());

describe("Tahap 3 — melanjutkan asesmen yang dikembalikan reviewer", () => {
  it("memuat asesmen PERLU_REVISI, tidak membuat asesmen baru, dan meneruskan statusnya ke panel pertanyaan", async () => {
    mockApi({ listByStatus: { PERLU_REVISI: [{ id: 77, status: "PERLU_REVISI", employee: { id: 5 }, assessment_type: { code: "REKRUTMEN" } }] } });
    await resume();

    await screen.findByText(/Draft asesmen #77 dimuat/, {}, LOAD);
    expect(api.createAssessment).not.toHaveBeenCalled();
    await waitFor(() => expect(api.panelProps.mock.calls.some(([props]) => props.status === "PERLU_REVISI")).toBe(true));
  });

  it("tidak menganggap dua hasil pencarian untuk id yang sama sebagai dua draft", async () => {
    const same = { id: 77, status: "DRAFT", employee: { id: 5 }, assessment_type: { code: "REKRUTMEN" } };
    mockApi({ listByStatus: { DRAFT: [same], PERLU_REVISI: [same] } });
    await resume();
    await screen.findByText(/Draft asesmen #77 dimuat/, {}, LOAD);
  });

  it("memuat ulang hasil psikotes yang sudah tersimpan agar tidak tertimpa kosong", async () => {
    mockApi({ listByStatus: { DRAFT: [{ id: 77, status: "DRAFT", employee: { id: 5 }, assessment_type: { code: "REKRUTMEN" } }] } });
    await resume();
    await screen.findByText(/Draft asesmen #77 dimuat/, {}, LOAD);
    await waitFor(() => expect(screen.getByPlaceholderText("Dominance – Influence").value).toBe("ISTJ"));
    expect(screen.getByPlaceholderText("Nilai 85").value).toBe("90");
  });
});

describe("Tahap 3 — data daftar asesmen", () => {
  it("memakai periode dan kehadiran dari absensi serta persentase berbobot sebagai skor resmi", () => {
    const row = normalizeAssessmentRecord({
      id: 1,
      assessment_code: "ASM-1",
      total_score: "17.00",
      average_score: "8.50",
      score_percentage: "86.00",
      attendance: { period_name: "Okt – Des 2026", attendance_percentage: "100.00" },
    });
    expect(row.periode).toBe("Okt – Des 2026");
    expect(row.kehadiran).toBe("100.00%");
    expect(row.skor).toBe("86.00%");
    expect(row.skorNumerik).toBe(86);
    expect(row.totalMentah).toBe(17);
    expect(row.rataRata).toBe(8.5);
  });
});
