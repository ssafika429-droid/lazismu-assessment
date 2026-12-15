import { forwardRef, useImperativeHandle } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

// Tahap 1 — Bagian B. Data Absensi & Kedisiplinan pada kedua formulir pengisian.

const api = vi.hoisted(() => ({
  employeeOptions: vi.fn(),
  listAssessments: vi.fn(),
  getQuestionnaire: vi.fn(),
  getAttendance: vi.fn(),
  getTest: vi.fn(),
  getInterview: vi.fn(),
  saveAttendance: vi.fn(),
  listIndicators: vi.fn(),
  saveAnswers: vi.fn(),
  listFiles: vi.fn(),
  getAssessment: vi.fn(),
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
      getQuestionnaire: api.getQuestionnaire,
      getAttendance: api.getAttendance,
      getTest: api.getTest,
      getInterview: api.getInterview,
      saveAttendance: api.saveAttendance,
      listFiles: api.listFiles,
      get: api.getAssessment,
    },
  };
});

vi.mock("../hooks/usePublishedQuestionBank", () => ({
  default: () => ({
    configuration: null,
    status: "ready",
    assessmentTypeId: 1,
    assessmentTypes: [
      { id: 1, code: "REKRUTMEN", name: "Rekrutmen" },
      { id: 3, code: "PROMOSI_KADIV", name: "Promosi Kepala Divisi" },
    ],
    reload: vi.fn(),
  }),
}));

vi.mock("../components/AssessmentQuestionnairePanel", () => ({
  default: forwardRef(function QuestionnaireStub(_props, ref) {
    useImperativeHandle(ref, () => ({ saveAnswers: api.saveAnswers }));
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
const { default: FormulirAsesmen } = await import("./sda/FormulirAsesmen.jsx");

const LOAD = { timeout: 5000 };
const EMPLOYEE = { id: 5, employee_code: "EMP-5", name: "Siti Aminah", status: "Calon Karyawan" };

const FORMS = [
  { name: "FormPenilaian (Rekrutmen / Studi → Kontrak)", Component: FormPenilaian, type: "REKRUTMEN" },
  { name: "FormulirAsesmen (Promosi Kepala Divisi)", Component: FormulirAsesmen, type: "PROMOSI_KADIV" },
];

function savedAttendance(businessTripDays) {
  return {
    data: {
      message: "ok",
      data: businessTripDays === null ? null : {
        work_days: 20,
        present_days: 15,
        permit_days: 0,
        sick_days: 0,
        business_trip_days: businessTripDays,
        attendance_percentage: "85.00",
        period_name: "Lama",
        leave_days: 0,
        alpha: 0,
        late: 3,
      },
    },
  };
}

function mockApi({ businessTripDays, type }) {
  api.employeeOptions.mockResolvedValue({ data: { data: [EMPLOYEE] } });
  api.listIndicators.mockResolvedValue({ data: { data: [] } });
  api.listAssessments.mockResolvedValue({
    data: { data: [{ id: 77, status: "DRAFT", employee: { id: 5 }, assessment_type: { code: type } }] },
  });
  api.getQuestionnaire.mockResolvedValue({ data: { data: { questionnaire: { mode: "QUESTION_BANK" } } } });
  api.getAttendance.mockResolvedValue(savedAttendance(businessTripDays));
  api.getTest.mockResolvedValue({ data: { data: null } });
  api.getInterview.mockResolvedValue({ data: { data: null } });
  api.saveAttendance.mockResolvedValue({ data: { data: {} } });
  api.saveAnswers.mockResolvedValue(undefined);
  api.getAssessment.mockResolvedValue({ data: { data: { id: 77, assessment_code: "ASM-2026-0077", status: "DRAFT", sda_conclusion: null } } });
  api.listFiles.mockResolvedValue({ data: { data: [], meta: { assessment_status: "DRAFT", permissions: { can_upload: true, can_delete: true } } } });
}

function renderForm(Component, type) {
  const view = render(
    <MemoryRouter initialEntries={[{ pathname: "/penilaian", state: { amil: { employee_id: 5, employee: EMPLOYEE }, assessmentType: type } }]}>
      <Component />
    </MemoryRouter>,
  );
  // FormPenilaian dimulai dari layar pemilihan tindakan; FormulirAsesmen (alur lama) tidak.
  const start = screen.queryByRole("button", { name: "Buat Assessment" });
  if (start) fireEvent.click(start);
  return view;
}

const inputUnder = (labelText) => screen.getByText(labelText, { selector: "span" }).parentElement.querySelector("input");
const periodInput = () => screen.getByText("PERIODE PENILAIAN *").parentElement.querySelector("input");

async function openExistingDraft() {
  await screen.findByRole("option", { name: /Siti Aminah/ }, LOAD);
  fireEvent.change(periodInput(), { target: { value: "Januari - Maret 2027" } });
  fireEvent.click((await screen.findAllByRole("button", { name: /^(Buat draft|Lanjutkan draft|Perbaiki asesmen)$/ }))[0]);
  await screen.findByText(/Draft asesmen #77 dimuat/, {}, LOAD);
}

function fillAttendance({ workDays, present, permit, sick, leave, absent }) {
  fireEvent.change(inputUnder("HARI KERJA"), { target: { value: String(workDays) } });
  fireEvent.change(inputUnder("HADIR"), { target: { value: String(present) } });
  fireEvent.change(inputUnder("IZIN"), { target: { value: String(permit) } });
  fireEvent.change(inputUnder("SAKIT"), { target: { value: String(sick) } });
  fireEvent.change(inputUnder("CUTI"), { target: { value: String(leave) } });
  fireEvent.change(inputUnder("ALPA"), { target: { value: String(absent) } });
}

const badge = () => screen.getByText(/Persentase Kehadiran:/);

beforeEach(() => {
  vi.resetAllMocks();
});

afterEach(() => {
  cleanup();
});

describe.each(FORMS)("Bagian B pada $name", ({ Component, type }) => {
  it("has no separate period field and shows the backend formula preview", async () => {
    mockApi({ businessTripDays: null, type });
    renderForm(Component, type);
    await screen.findByRole("option", { name: /Siti Aminah/ }, LOAD);

    expect(screen.queryByText("PERIODE", { selector: "span" })).toBeNull();
    ["HARI KERJA", "HADIR", "IZIN", "SAKIT", "CUTI", "ALPA"].forEach((label) => {
      expect(inputUnder(label)).toBeTruthy();
    });
    expect(badge().textContent).toMatch(/Persentase Kehadiran: —/);
    expect(badge().querySelector("input")).toBeNull();

    fillAttendance({ workDays: 20, present: 16, permit: 2, sick: 1, leave: 1, absent: 0 });
    // (16 + 2 + 1 + 0) / 20 = 95%, bukan 16 / 20 = 80% seperti rumus lama di layar.
    expect(badge().textContent).toMatch(/Persentase Kehadiran: 95%/);
    expect(screen.getByText(/hadir, izin, sakit, dan dinas luar dihitung masuk/)).toBeTruthy();
  });

  it("keeps saved business trip days instead of overwriting them with 0", async () => {
    mockApi({ businessTripDays: 2, type });
    renderForm(Component, type);
    await openExistingDraft();

    expect(await screen.findByText(/Termasuk dinas luar 2 hari yang sudah tersimpan/, {}, LOAD)).toBeTruthy();
    fillAttendance({ workDays: 20, present: 16, permit: 0, sick: 0, leave: 2, absent: 0 });
    // (16 + 0 + 0 + 2 dinas luar) / 20 = 90%
    expect(badge().textContent).toMatch(/90%/);

    fireEvent.click(screen.getAllByRole("button", { name: /Simpan Draft|Simpan perubahan/ })[0]);

    await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledTimes(1), LOAD);
    const [assessmentId, payload] = api.saveAttendance.mock.calls[0];
    expect(assessmentId).toBe(77);
    expect(payload).toEqual({
      work_days: 20,
      present_days: 16,
      permit_days: 0,
      sick_days: 0,
      leave_days: 2,
      alpha: 0,
      period_name: "Januari - Maret 2027",
      business_trip_days: 2,
    });
    expect("late" in payload).toBe(false);
  });

  it("sends business trip 0 when the assessment has no saved attendance yet", async () => {
    mockApi({ businessTripDays: null, type });
    renderForm(Component, type);
    await openExistingDraft();
    fillAttendance({ workDays: 20, present: 18, permit: 1, sick: 1, leave: 0, absent: 0 });

    fireEvent.click(screen.getAllByRole("button", { name: /Simpan Draft|Simpan perubahan/ })[0]);

    await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledTimes(1), LOAD);
    expect(api.saveAttendance.mock.calls[0][1]).toMatchObject({
      business_trip_days: 0,
      period_name: "Januari - Maret 2027",
    });
  });

  it("stops before saving anything when saved business trip days push attendance over 100%", async () => {
    mockApi({ businessTripDays: 2, type });
    renderForm(Component, type);
    await openExistingDraft();
    await screen.findByText(/Termasuk dinas luar 2 hari/, {}, LOAD);
    fillAttendance({ workDays: 20, present: 19, permit: 1, sick: 0, leave: 0, absent: 0 });

    fireEvent.click(screen.getAllByRole("button", { name: /Simpan Draft|Simpan perubahan/ })[0]);

    expect(await screen.findByText(/Jumlah hari hadir tidak boleh melebihi jumlah hari kerja/, {}, LOAD)).toBeTruthy();
    expect(api.saveAttendance).not.toHaveBeenCalled();
    expect(api.saveAnswers).not.toHaveBeenCalled();
  });
});

describe("Penilaian SDA: draft dibuka lewat tombol Edit", () => {
  const renderEdit = async (amil, actionName = "Edit Assessment") => {
    render(
      <MemoryRouter initialEntries={[{ pathname: "/penilaian", state: { amil, assessmentType: "REKRUTMEN" } }]}>
        <FormPenilaian />
      </MemoryRouter>,
    );
    // Layar awal: asesmen DRAFT yang dibuka lewat Edit baru dimuat setelah tindakan dipilih.
    fireEvent.click(await screen.findByRole("button", { name: actionName }, LOAD));
  };
  const DRAFT_ROW = { id: 77, assessment_code: "ASM-2026-0077", status: "DRAFT", employee_id: 5, employee: EMPLOYEE };

  it("loads the saved period and attendance so they need not be typed again, and saves them back unchanged", async () => {
    mockApi({ businessTripDays: 2, type: "REKRUTMEN" });
    await renderEdit(DRAFT_ROW);
    await screen.findByRole("option", { name: /Siti Aminah/ }, LOAD);

    await waitFor(() => expect(periodInput().value).toBe("Lama"), LOAD);
    expect(inputUnder("HARI KERJA").value).toBe("20");
    expect(inputUnder("HADIR").value).toBe("15");
    expect(api.getAttendance).toHaveBeenCalledWith(77);

    // Edit memuat asesmen lama otomatis; tidak perlu menekan tombol buat/lanjutkan.
    fireEvent.click((await screen.findAllByRole("button", { name: /Simpan perubahan/ }, LOAD))[0]);

    await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledTimes(1), LOAD);
    expect(api.saveAttendance.mock.calls[0][1]).toEqual({
      work_days: 20, present_days: 15, permit_days: 0, sick_days: 0, leave_days: 0, alpha: 0,
      period_name: "Lama", business_trip_days: 2,
    });
  });

  it("does not overwrite what the user already typed while the saved attendance loads", async () => {
    mockApi({ businessTripDays: 2, type: "REKRUTMEN" });
    let release;
    api.getAttendance.mockImplementation(() => new Promise((resolve) => { release = () => resolve(savedAttendance(2)); }));
    await renderEdit(DRAFT_ROW);
    await screen.findByRole("option", { name: /Siti Aminah/ }, LOAD);

    fireEvent.change(periodInput(), { target: { value: "Ketikan Baru" } });
    fireEvent.change(inputUnder("HADIR"), { target: { value: "10" } });
    await waitFor(() => expect(release).toBeTypeOf("function"), LOAD);
    release();

    await waitFor(() => expect(inputUnder("HARI KERJA").value).toBe("20"), LOAD);
    expect(periodInput().value).toBe("Ketikan Baru");
    expect(inputUnder("HADIR").value).toBe("10");
  });

  it("does not load attendance for a row that is not a draft assessment", async () => {
    mockApi({ businessTripDays: 2, type: "REKRUTMEN" });
    await renderEdit({ id: 5, status: "Calon Karyawan", employee_id: 5, employee: EMPLOYEE }, "Buat Assessment");
    await screen.findByRole("option", { name: /Siti Aminah/ }, LOAD);
    expect(api.getAttendance).not.toHaveBeenCalled();
    expect(periodInput().value).toBe("");
  });
});

