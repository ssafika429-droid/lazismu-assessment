import { forwardRef, useImperativeHandle } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

// Tahap 2 — Bagian G. Catatan Kesimpulan & Rekomendasi SDA.

const api = vi.hoisted(() => ({
  employeeOptions: vi.fn(),
  listAssessments: vi.fn(),
  getAssessment: vi.fn(),
  getQuestionnaire: vi.fn(),
  getAttendance: vi.fn(),
  getTest: vi.fn(),
  getInterview: vi.fn(),
  saveAttendance: vi.fn(),
  saveConclusion: vi.fn(),
  submit: vi.fn(),
  listFiles: vi.fn(),
  listIndicators: vi.fn(),
  saveAnswers: vi.fn(),
}));

const auth = vi.hoisted(() => ({ role: "sda" }));

vi.mock("../services/api", async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    employeeService: { ...original.employeeService, options: api.employeeOptions },
    indicatorService: { ...original.indicatorService, list: api.listIndicators },
    assessmentService: {
      ...original.assessmentService,
      list: api.listAssessments,
      get: api.getAssessment,
      getQuestionnaire: api.getQuestionnaire,
      getAttendance: api.getAttendance,
      getTest: api.getTest,
      getInterview: api.getInterview,
      saveAttendance: api.saveAttendance,
      saveConclusion: api.saveConclusion,
      submit: api.submit,
      listFiles: api.listFiles,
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
vi.mock("./manager/SidebarManager", () => ({ default: () => null }));
vi.mock("../auth/auth", async (importOriginal) => ({
  ...(await importOriginal()),
  useAuth: () => ({ user: { name: `QA ${auth.role}`, role: auth.role }, logout: vi.fn() }),
}));

vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8011");

const { default: FormPenilaian } = await import("./sda/FormPenilaian.jsx");
const { default: FormulirAsesmen } = await import("./sda/FormulirAsesmen.jsx");
const { default: DetailAsesmen } = await import("./sda/DetailAsesmen.jsx");

const LOAD = { timeout: 5000 };
const EMPLOYEE = { id: 5, employee_code: "EMP-5", name: "Siti Aminah", status: "Calon Karyawan" };
const SAVED = "Kandidat layak.\nDisarankan mentoring tiga bulan.";

const FORMS = [
  { name: "FormPenilaian (Rekrutmen / Studi → Kontrak)", Component: FormPenilaian, type: "REKRUTMEN" },
  { name: "FormulirAsesmen (Promosi Kepala Divisi)", Component: FormulirAsesmen, type: "PROMOSI_KADIV" },
];

function mockApi({ type, conclusion = null, detail = "ok" }) {
  api.employeeOptions.mockResolvedValue({ data: { data: [EMPLOYEE] } });
  api.listIndicators.mockResolvedValue({ data: { data: [] } });
  api.listAssessments.mockResolvedValue({
    data: { data: [{ id: 77, status: "DRAFT", employee: { id: 5 }, assessment_type: { code: type } }] },
  });
  api.getQuestionnaire.mockResolvedValue({ data: { data: { questionnaire: { mode: "QUESTION_BANK" } } } });
  api.getAttendance.mockResolvedValue({ data: { data: null } });
  api.getTest.mockResolvedValue({ data: { data: null } });
  api.getInterview.mockResolvedValue({ data: { data: null } });
  api.saveAttendance.mockResolvedValue({ data: { data: {} } });
  api.saveConclusion.mockResolvedValue({ data: { data: { id: 77 } } });
  api.saveAnswers.mockResolvedValue(undefined);
  api.listFiles.mockResolvedValue({
    data: {
      data: [{ id: 3, original_name: "bukti-kegiatan.pdf", format: "PDF", file_size: 2048, uploaded_at: "2026-12-10T09:00:00Z" }],
      meta: { assessment_status: "DRAFT", permissions: { can_upload: true, can_delete: true }, limits: { max_files: 10 } },
    },
  });
  if (detail === "error") {
    api.getAssessment.mockRejectedValue(new Error("network"));
  } else {
    api.getAssessment.mockResolvedValue({ data: { data: { id: 77, status: "DRAFT", sda_conclusion: conclusion } } });
  }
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

const periodInput = () => screen.getByText("PERIODE PENILAIAN *").parentElement.querySelector("input");
const inputUnder = (labelText) => screen.getByText(labelText, { selector: "span" }).parentElement.querySelector("input");
const conclusionBox = () => screen.getByRole("textbox", { name: "Catatan Kesimpulan & Rekomendasi SDA" });

async function openExistingDraft() {
  await screen.findByRole("option", { name: /Siti Aminah/ }, LOAD);
  fireEvent.change(periodInput(), { target: { value: "Januari - Maret 2027" } });
  fireEvent.click((await screen.findAllByRole("button", { name: /^(Buat draft|Lanjutkan draft|Perbaiki asesmen)$/ }))[0]);
  await screen.findByText(/Draft asesmen #77 dimuat/, {}, LOAD);
  const attendance = { "HARI KERJA": "20", HADIR: "20", IZIN: "0", SAKIT: "0", CUTI: "0", ALPA: "0" };
  Object.entries(attendance).forEach(([label, value]) => {
    fireEvent.change(inputUnder(label), { target: { value } });
  });
}

const saveDraft = () => fireEvent.click(screen.getAllByRole("button", { name: /Simpan Draft|Simpan perubahan/ })[0]);

beforeEach(() => {
  vi.resetAllMocks();
  auth.role = "sda";
});

afterEach(() => {
  cleanup();
});

describe.each(FORMS)("Bagian G pada $name", ({ Component, type }) => {
  it("saves a new conclusion through PUT /conclusion after attendance", async () => {
    mockApi({ type });
    renderForm(Component, type);
    await openExistingDraft();
    await waitFor(() => expect(conclusionBox().disabled).toBe(false), LOAD);

    fireEvent.change(conclusionBox(), { target: { value: "  Layak diangkat.\nPerlu pendampingan.  " } });
    expect(screen.getByText(/\/ 16\.000 karakter/)).toBeTruthy();
    saveDraft();

    await waitFor(() => expect(api.saveConclusion).toHaveBeenCalledTimes(1), LOAD);
    expect(api.saveConclusion).toHaveBeenCalledWith(77, "Layak diangkat.\nPerlu pendampingan.");
    expect(api.saveAttendance.mock.invocationCallOrder[0]).toBeLessThan(api.saveConclusion.mock.invocationCallOrder[0]);
    // Catatan G tidak lagi memblokir penyimpanan seperti sebelum Tahap 2.
    expect(screen.queryByText(/catatan rekomendasi SDA belum didukung/i)).toBeNull();
  });

  it("prefills the saved conclusion and does not resend it when unchanged", async () => {
    mockApi({ type, conclusion: SAVED });
    renderForm(Component, type);
    await openExistingDraft();

    await waitFor(() => expect(conclusionBox().value).toBe(SAVED), LOAD);
    saveDraft();

    await waitFor(() => expect(api.saveAnswers).toHaveBeenCalled(), LOAD);
    expect(api.saveConclusion).not.toHaveBeenCalled();
  });

  it("clearing a saved conclusion sends null", async () => {
    mockApi({ type, conclusion: SAVED });
    renderForm(Component, type);
    await openExistingDraft();
    await waitFor(() => expect(conclusionBox().value).toBe(SAVED), LOAD);

    fireEvent.change(conclusionBox(), { target: { value: "   " } });
    saveDraft();

    await waitFor(() => expect(api.saveConclusion).toHaveBeenCalledTimes(1), LOAD);
    expect(api.saveConclusion).toHaveBeenCalledWith(77, null);
  });

  it("locks the field and never sends a conclusion when the saved one could not be loaded", async () => {
    mockApi({ type, detail: "error" });
    renderForm(Component, type);
    await openExistingDraft();

    await screen.findByText(/Catatan yang tersimpan belum berhasil dimuat/, {}, LOAD);
    expect(conclusionBox().disabled).toBe(true);
    saveDraft();

    await waitFor(() => expect(api.saveAnswers).toHaveBeenCalled(), LOAD);
    expect(api.saveConclusion).not.toHaveBeenCalled();
  });

  it("keeps the field locked until the draft is loaded, so early typing cannot replace the saved note", async () => {
    mockApi({ type, conclusion: SAVED });
    renderForm(Component, type);
    await screen.findByRole("option", { name: /Siti Aminah/ }, LOAD);

    // Sebelum draft dibuka: terkunci, dengan petunjuk.
    expect(conclusionBox().disabled).toBe(true);
    expect(screen.getByText(/Buat atau lanjutkan draft terlebih dahulu untuk mengisi catatan/)).toBeTruthy();
    // Upaya mengisi lewat event pun tidak boleh mengalahkan catatan dari server.
    fireEvent.change(conclusionBox(), { target: { value: "Teks yang diketik terlalu cepat" } });

    await openExistingDraft();
    await waitFor(() => expect(conclusionBox().disabled).toBe(false), LOAD);
    expect(conclusionBox().value).toBe(SAVED);

    saveDraft();
    await waitFor(() => expect(api.saveAnswers).toHaveBeenCalled(), LOAD);
    expect(api.saveConclusion).not.toHaveBeenCalled();
  });

  it.each([
    { label: "Simpan Draft", click: saveDraft, retry: /tekan "Simpan Draft" sekali lagi/, notSent: false },
    { label: "Submit ke Kadiv", click: () => fireEvent.click(screen.getAllByRole("button", { name: /Submit Penilaian ke Kadiv/ })[0]), retry: /tekan "Submit Penilaian ke Kadiv" sekali lagi/, notSent: true },
  ])("explains a partial save when only the conclusion fails ($label)", async ({ click, retry, notSent }) => {
    mockApi({ type });
    api.saveConclusion.mockRejectedValue({ response: { status: 500, data: { message: "rahasia internal" } } });
    renderForm(Component, type);
    await openExistingDraft();
    await waitFor(() => expect(conclusionBox().disabled).toBe(false), LOAD);

    fireEvent.change(conclusionBox(), { target: { value: "Layak dengan catatan." } });
    click();

    const alert = await screen.findByText(/Catatan Kesimpulan SDA belum berhasil disimpan/, {}, LOAD);
    expect(alert.textContent).toMatch(/Data asesmen dan absensi untuk asesmen #77 sudah tersimpan\./);
    // Error 500 memakai pesan umum dari getApiErrorMessage, bukan pesan mentah server.
    expect(alert.textContent).toMatch(/Terjadi kesalahan pada server\. Coba lagi nanti\./);
    expect(alert.textContent).not.toMatch(/rahasia internal/);
    expect(alert.textContent).toMatch(retry);
    expect(Boolean(alert.textContent.match(/Asesmen belum dikirim ke Kadiv\./))).toBe(notSent);
    expect(api.saveAttendance).toHaveBeenCalledTimes(1);
    expect(api.submit).not.toHaveBeenCalled();
    expect(screen.queryByText(/berhasil disimpan\.|berhasil dikirim/)).toBeNull();
    // Teks yang diketik tetap ada untuk dicoba lagi.
    expect(conclusionBox().value).toBe("Layak dengan catatan.");
  });

  it("shows the server document panel and no longer blocks saving because of attachments", async () => {
    mockApi({ type });
    renderForm(Component, type);
    await screen.findByRole("option", { name: /Siti Aminah/ }, LOAD);

    // Sebelum draft dimuat: panel F terkunci dengan instruksi, tanpa tombol unggah.
    expect(screen.getByText(/Simpan Draft terlebih dahulu/)).toBeTruthy();
    expect(screen.queryByLabelText("Pilih dokumen pendukung untuk diunggah")).toBeNull();
    expect(screen.queryByText(/draft lokal/i)).toBeNull();
    expect(api.listFiles).not.toHaveBeenCalled();

    await openExistingDraft();
    expect(await screen.findByText(/bukti-kegiatan\.pdf/, {}, LOAD)).toBeTruthy();
    expect(api.listFiles).toHaveBeenCalledWith(77);
    expect(screen.getByLabelText("Pilih dokumen pendukung untuk diunggah")).toBeTruthy();

    saveDraft();
    await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledTimes(1), LOAD);
    expect(screen.queryByText(/Lampiran belum didukung/)).toBeNull();
  });
});

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={[{ pathname: "/detail", state: { assessmentId: 77 } }]}>
      <DetailAsesmen />
    </MemoryRouter>,
  );
}

function mockDetail(conclusion) {
  api.getAssessment.mockResolvedValue({
    data: { data: { id: 77, status: "REVIEW_KADIV", employee: EMPLOYEE, sda_conclusion: conclusion } },
  });
}

describe.each(["sda", "kadiv", "manager"])("Bagian G read-only di DetailAsesmen untuk %s", (role) => {
  it("shows the saved conclusion without an editable field", async () => {
    auth.role = role;
    mockDetail(SAVED);
    renderDetail();

    const shown = await screen.findByTestId("sda-conclusion", {}, LOAD);
    expect(shown.textContent).toBe(SAVED);
    const section = screen.getByRole("region", { name: "Catatan Kesimpulan & Rekomendasi SDA" });
    expect(section.querySelector("textarea")).toBeNull();
    expect(screen.queryByRole("textbox", { name: /Catatan Rekomendasi SDA/ })).toBeNull();
    expect(Boolean(screen.queryByText(/Catatan diubah melalui Formulir Penilaian selama/))).toBe(role === "sda");
  });

  it("shows an empty state when there is no conclusion", async () => {
    auth.role = role;
    mockDetail(null);
    renderDetail();

    expect(await screen.findByTestId("sda-conclusion-empty", {}, LOAD)).toBeTruthy();
  });
});
