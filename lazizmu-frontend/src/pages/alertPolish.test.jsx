import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createRef, forwardRef, useImperativeHandle } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Penyempurnaan Alert: tautan + penanda pada bagian wajib yang kosong (satu atau banyak), pesan 422 server
// terstruktur dan aman, banner status formulir, dan pesan unggah Excel yang seragam, untuk empat objek asesmen.

vi.hoisted(() => { globalThis.process.env.VITE_API_BASE_URL = "http://127.0.0.1:8011"; });
vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8011");

const api = vi.hoisted(() => ({
  employeeOptions: vi.fn(), listAssessments: vi.fn(), createAssessment: vi.fn(),
  getQuestionnaire: vi.fn(), saveQuestionAnswers: vi.fn(), listIndicators: vi.fn(),
}));
const hook = vi.hoisted(() => ({ status: "ready" }));

vi.mock("../services/api", async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    employeeService: { ...original.employeeService, options: api.employeeOptions },
    indicatorService: { ...original.indicatorService, list: api.listIndicators },
    assessmentService: {
      ...original.assessmentService,
      list: api.listAssessments, create: api.createAssessment,
      getQuestionnaire: api.getQuestionnaire, saveQuestionAnswers: api.saveQuestionAnswers,
    },
  };
});
vi.mock("../hooks/usePublishedQuestionBank", () => ({
  default: () => ({
    configuration: { version_number: 3, published_at: "2026-12-01T00:00:00Z" },
    status: hook.status,
    httpStatus: null,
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
vi.mock("../components/AssessmentQuestionnairePanel", async (importOriginal) => importOriginal());
vi.mock("../components/PublishedQuestionBankPreview", () => ({ default: () => null }));
vi.mock("../layouts/SidebarDinamis", () => ({ default: () => null }));
vi.mock("../layouts/NavbarHeader", () => ({ default: () => null }));
vi.mock("../auth/auth", async (importOriginal) => ({
  ...(await importOriginal()),
  useAuth: () => ({ user: { name: "QA SDA", role: "sda" }, logout: vi.fn() }),
}));

const { default: FormPenilaian } = await import("./sda/FormPenilaian.jsx");
const { default: AssessmentQuestionnairePanel } = await import("../components/AssessmentQuestionnairePanel.jsx");
const { default: FormulirStatusBanner } = await import("../components/FormulirStatusBanner.jsx");
const { default: KaryawanKontrak } = await import("./sda/KaryawanKontrak.jsx");
const { default: PromosiManager } = await import("./sda/PromosiManager.jsx");
void forwardRef; void useImperativeHandle; void within;

const EMPLOYEE = { id: 98, employee_code: "098", name: "Fitri", status: "Calon Karyawan" };
const OBJECTS = [
  { code: "REKRUTMEN", name: "Rekrutmen" },
  { code: "STUDI_KONTRAK", name: "Karyawan Kontrak" },
  { code: "PROMOSI_KADIV", name: "Promosi Kadiv" },
  { code: "PROMOSI_MANAGER", name: "Promosi Manager" },
];

async function openNewForm(object) {
  api.employeeOptions.mockResolvedValue({ data: { data: [EMPLOYEE] } });
  api.listIndicators.mockResolvedValue({ data: { data: [] } });
  api.listAssessments.mockResolvedValue({ data: { data: [] } });
  render(
    <MemoryRouter initialEntries={[{ pathname: "/penilaian", state: { amil: { employee: EMPLOYEE, employee_id: 98 }, assessmentType: object.code } }]}>
      <FormPenilaian />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Buat Assessment" }, { timeout: 5000 }));
  return (await screen.findAllByRole("button", { name: "Buat draft" }, { timeout: 5000 }))[0];
}

beforeEach(() => { vi.resetAllMocks(); hook.status = "ready"; });
afterEach(() => cleanup());

describe("Tautan dan penanda bagian wajib (FormPenilaian)", { timeout: 25000 }, () => {
  for (const object of OBJECTS) {
    it(`${object.code}: bagian kosong tampil sebagai daftar bertautan; klik memindahkan fokus; field bertanda aria-invalid`, async () => {
      const submit = await openNewForm(object);
      fireEvent.click(submit);
      const alert = (await screen.findAllByRole("alert", {}, { timeout: 5000 })).find((el) => /bagian yang perlu dilengkapi/.test(el.textContent));
      expect(alert).toBeTruthy();
      const link = within(alert).getByRole("button", { name: /Periode penilaian wajib diisi/ });
      fireEvent.click(link);
      const period = document.getElementById("pn-field-period");
      expect(document.activeElement).toBe(period);
      expect(period.getAttribute("aria-invalid")).toBe("true");
      // Data lain tidak berubah dan tidak ada asesmen dibuat.
      expect(api.createAssessment).not.toHaveBeenCalled();
      // Setelah field diisi, penanda hilang.
      fireEvent.change(period, { target: { value: "Desember 2026" } });
      expect(period.getAttribute("aria-invalid")).toBeNull();
      expect(period.value).toBe("Desember 2026");
    });
  }

  it("Rekrutmen: satu bagian saja tetap tampil sebagai daftar dengan tautan (absensi tidak wajib)", async () => {
    const submit = await openNewForm(OBJECTS[0]);
    fireEvent.click(submit);
    const alert = (await screen.findAllByRole("alert", {}, { timeout: 5000 })).find((el) => /bagian yang perlu dilengkapi/.test(el.textContent));
    expect(alert.textContent).toMatch(/Masih ada 1 bagian/);
    expect(alert.querySelectorAll("li").length).toBe(1);
  });

  it("beberapa pesan 422 dari server tampil sebagai daftar, tanpa pesan teknis", async () => {
    const submit = await openNewForm(OBJECTS[0]);
    fireEvent.change(document.getElementById("pn-field-period"), { target: { value: "Desember 2026" } });
    api.createAssessment.mockRejectedValue({
      response: { status: 422, data: { message: "The given data was invalid.", errors: {
        period: ["Periode tidak valid."],
        employee_id: ["Karyawan tidak dapat dinilai."],
        x: ["SQLSTATE[23000]: Integrity constraint violation at /var/www/app/A.php:9"],
      } } },
    });
    fireEvent.click(submit);
    const alert = (await screen.findAllByRole("alert", {}, { timeout: 5000 })).find((el) => /beberapa isian yang perlu diperbaiki/.test(el.textContent));
    expect(alert).toBeTruthy();
    expect([...alert.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["Periode tidak valid.", "Karyawan tidak dapat dinilai."]);
    expect(document.body.textContent).not.toMatch(/SQLSTATE|A\.php/);
  });

  it("satu pesan 422 tampil apa adanya", async () => {
    const submit = await openNewForm(OBJECTS[0]);
    fireEvent.change(document.getElementById("pn-field-period"), { target: { value: "Desember 2026" } });
    api.createAssessment.mockRejectedValue({ response: { status: 422, data: { errors: { period: ["Periode tidak valid."] } } } });
    fireEvent.click(submit);
    expect((await screen.findAllByText(/Periode tidak valid\./, {}, { timeout: 5000 })).length).toBeGreaterThan(0);
  });
});

describe("Pertanyaan wajib belum dijawab (panel snapshot)", () => {
  const question = (id, type) => ({
    snapshot_id: id, response_type: type, required: true,
    prompt: type === "SCORE" ? `Skor ${id}` : `Uraian ${id}`,
    scale: type === "SCORE" ? { min: 1, max: 10 } : null, indicator: null, answer: null,
  });
  const load = () => api.getQuestionnaire.mockResolvedValue({
    data: { data: { questionnaire: { mode: "QUESTION_BANK", assessment_id: 1, questions: [question(1, "SCORE"), question(2, "TEXT")], items: [] } } },
  });

  for (const layout of ["mockup", "list"]) {
    it(`layout ${layout}: tautan menuju pertanyaan, penanda merah, dan hilang setelah dijawab`, async () => {
      load();
      const ref = createRef();
      render(<AssessmentQuestionnairePanel ref={ref} assessmentId={1} status="DRAFT" layout={layout} />);
      await waitFor(() => expect(ref.current?.getMode()).toBe("QUESTION_BANK"));
      await act(async () => { await ref.current.saveAnswers({ validateRequired: true }).catch(() => {}); });
      const alert = await screen.findByRole("alert");
      const links = alert.querySelectorAll("button.app-alert__link");
      expect(links.length).toBe(2);
      expect(document.querySelectorAll("[data-question-id].is-invalid").length).toBe(2);
      fireEvent.click(links[1]);
      expect(document.activeElement.tagName).toBe("TEXTAREA");
      expect(document.activeElement.getAttribute("aria-invalid")).toBe("true");
      fireEvent.change(document.activeElement, { target: { value: "Sudah dijawab" } });
      expect(document.querySelectorAll("[data-question-id].is-invalid").length).toBe(1);
      expect(document.querySelector("textarea").value).toBe("Sudah dijawab");
    });
  }
});

describe("Banner status formulir dan pesan unggah", () => {
  const renderBanner = (code) => render(<MemoryRouter><FormulirStatusBanner assessmentTypeCode={code} /></MemoryRouter>);

  for (const object of OBJECTS) {
    it(`${object.code}: banner formulir memakai Alert info; gagal periksa memakai Alert warning`, () => {
      hook.status = "ready";
      const { container, unmount } = renderBanner(object.code);
      expect(container.querySelector(".app-alert--info")).toBeTruthy();
      expect(container.querySelector(".note")).toBeNull();
      unmount();
      hook.status = "error";
      const second = renderBanner(object.code);
      expect(second.container.querySelector(".app-alert--warning")).toBeTruthy();
      expect(second.container.querySelector(".note")).toBeNull();
    });
  }

  for (const [name, Page] of [["Karyawan Kontrak", KaryawanKontrak], ["Promosi Manager", PromosiManager]]) {
    it(`${name}: pesan unggah Excel memakai gaya Alert warning, bukan teks amber`, async () => {
      api.employeeOptions.mockResolvedValue({ data: { data: [] } });
      api.listAssessments.mockResolvedValue({ data: { data: [] } });
      render(<MemoryRouter><Page /></MemoryRouter>);
      fireEvent.click(await screen.findByRole("button", { name: /Upload Excel/ }));
      fireEvent.click(await screen.findByRole("button", { name: /Template/ }));
      const message = await screen.findByText(/Unduh template belum tersedia/);
      // Tidak ada alur unggah sukses di halaman ini (endpoint belum ada): semua pesan = peringatan, bukan teks amber biasa.
      expect(message.closest(".app-alert--warning")).toBeTruthy();
    });
  }
});
