import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { AuthContext } from "../auth/auth";

// Pengujian restrukturisasi Kelola Asesmen per objek dan Penilaian SDA per objek.
// API di-mock per jenis asesmen sehingga kebocoran data antarobjek akan terlihat
// (setiap objek punya id, indikator, dan versi formulir sendiri).

const api = vi.hoisted(() => ({
  listTypes: vi.fn(),
  listIndicators: vi.fn(),
  updateIndicator: vi.fn(),
  removeIndicator: vi.fn(),
  createIndicatorCall: vi.fn(),
  createQuestion: vi.fn(),
  createVersion: vi.fn(),
  addConfigurationItem: vi.fn(),
  updateItem: vi.fn(),
  removeItem: vi.fn(),
  reorderItems: vi.fn(),
  createConfiguration: vi.fn(),
  archiveQuestion: vi.fn(),
  listQuestions: vi.fn(),
  listVersions: vi.fn(),
  listConfigurations: vi.fn(),
  getConfiguration: vi.fn(),
  getPublished: vi.fn(),
  publishConfiguration: vi.fn(),
  listReports: vi.fn(),
  listParticipants: vi.fn(),
}));

vi.mock("../services/api", async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    assessmentTypeService: { list: api.listTypes },
    indicatorService: { ...original.indicatorService, list: api.listIndicators, update: api.updateIndicator, remove: api.removeIndicator, create: api.createIndicatorCall },
    questionBankService: {
      ...original.questionBankService,
      listQuestions: api.listQuestions,
      listVersions: api.listVersions,
      listConfigurations: api.listConfigurations,
      getConfiguration: api.getConfiguration,
      getPublishedConfiguration: api.getPublished,
      publishConfiguration: api.publishConfiguration,
      createQuestion: api.createQuestion,
      createVersion: api.createVersion,
      addConfigurationItem: api.addConfigurationItem,
      updateConfigurationItem: api.updateItem,
      removeConfigurationItem: api.removeItem,
      reorderConfigurationItems: api.reorderItems,
      createConfiguration: api.createConfiguration,
      archiveQuestion: api.archiveQuestion,
    },
    reportService: { ...original.reportService, list: api.listReports },
    assessmentParticipantService: { ...original.assessmentParticipantService, list: api.listParticipants },
  };
});

vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8011");

const { default: KelolaAsesmen } = await import("./sda/KelolaAsesmen.jsx");
const { default: PromosiManager } = await import("./sda/PromosiManager.jsx");
const { default: FormulirStatusBanner } = await import("../components/FormulirStatusBanner.jsx");
const { default: ProtectedRoute } = await import("../components/ProtectedRoute.jsx");
const { default: SidebarDinamis } = await import("../layouts/SidebarDinamis.jsx");

const LOAD = { timeout: 5000 };

let lastLocation = null;
function LocationProbe() {
  lastLocation = useLocation();
  return null;
}

function renderAt(ui, entry, role = "sda") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <AuthContext.Provider value={{ user: { role, name: `QA ${role}` }, status: "authenticated", logout: vi.fn() }}>
        {ui}
        <LocationProbe />
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

const kelolaRoute = (entry, role) => renderAt(
  <Routes>
    <Route path="/kelola-asesmen/:objek" element={<ProtectedRoute allowedRoles={["sda"]}><KelolaAsesmen /></ProtectedRoute>} />
    <Route path="*" element={<p>Halaman lain</p>} />
  </Routes>,
  entry,
  role,
);

const BASE_TYPES = [
  { id: 1, code: "REKRUTMEN", name: "Rekrutmen" },
  { id: 2, code: "STUDI_KONTRAK", name: "Studi Kontrak" },
  { id: 3, code: "PROMOSI_KADIV", name: "Promosi Kadiv" },
];
const MANAGER_TYPE = { id: 4, code: "PROMOSI_MANAGER", name: "Promosi Manager" };

const indicator = (id, code, name, weight, order) => ({
  id,
  indicator_code: `${code}-${id}`,
  name,
  description: `Deskripsi ${name}`,
  weight,
  scale_min: "1.00",
  scale_max: "10.00",
  display_order: order,
  is_active: true,
  assessment_type: { code },
});

const INDICATORS = [
  indicator(11, "REKRUTMEN", "Integritas", "100.00", 1),
  indicator(31, "PROMOSI_KADIV", "Kepemimpinan Kadiv", "60.00", 1),
  indicator(32, "PROMOSI_KADIV", "Koordinasi Kadiv", "40.00", 2),
  indicator(41, "PROMOSI_MANAGER", "Visi Manager", "70.00", 1),
  indicator(42, "PROMOSI_MANAGER", "Lintas Divisi", "30.00", 2),
];

function mockApi({ types = BASE_TYPES, indicators = INDICATORS, published = {} } = {}) {
  api.listTypes.mockResolvedValue({ data: { data: types } });
  api.listIndicators.mockImplementation(async (params) => ({
    data: {
      data: params?.assessment_type
        ? indicators.filter((item) => item.assessment_type.code === params.assessment_type)
        : indicators,
    },
  }));
  api.updateIndicator.mockImplementation(async (id, payload) => ({ data: { data: { id, ...payload } } }));
  api.listConfigurations.mockImplementation(async ({ assessment_type_id: typeId }) => ({
    data: {
      data: [{ id: typeId * 100, assessment_type_id: typeId, status: "DRAFT", version_number: typeId }],
      meta: { current_page: 1, last_page: 1, total: 1 },
    },
  }));
  api.getConfiguration.mockImplementation(async (id) => ({
    data: { data: { id, assessment_type_id: id / 100, status: "DRAFT", version_number: id / 100, items: [] } },
  }));
  api.getPublished.mockImplementation(async (typeId) => {
    if (published[typeId]) return { data: { data: published[typeId] } };
    const error = new Error("Not found");
    error.response = { status: 404 };
    throw error;
  });
  api.listQuestions.mockResolvedValue({ data: { data: [], meta: { total: 0, current_page: 1, last_page: 1 } } });
  api.listVersions.mockResolvedValue({ data: { data: [], meta: { total: 0 } } });
  api.listReports.mockResolvedValue({ data: { data: [], meta: null } });
  api.removeIndicator.mockResolvedValue({ data: {} });
  api.createIndicatorCall.mockImplementation(async (payload) => ({ data: { data: { id: 99, ...payload, assessment_type: { code: payload.assessment_type } } } }));
  api.addConfigurationItem.mockResolvedValue({ data: { data: {} } });
  api.reorderItems.mockResolvedValue({ data: {} });
  api.updateItem.mockResolvedValue({ data: {} });
  api.removeItem.mockResolvedValue({ data: {} });
  api.listParticipants.mockResolvedValue({ data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 } } });
}

beforeEach(() => {
  vi.resetAllMocks();
  lastLocation = null;
});

afterEach(() => cleanup());

const scoreVersion = (id, prompt, extra = {}) => ({ id, prompt, response_type: "SCORE", scale_min: "1.00", scale_max: "10.00", ...extra });
const draftItem = (id, questionId, version, indicatorId, extra = {}) => ({
  id, question_id: questionId, indicator_id: indicatorId, is_required: true, display_order: id,
  question: { id: questionId, archived_at: null }, question_version: version, ...extra,
});
const drafts = (byType) => api.getConfiguration.mockImplementation(async (id) => ({
  data: { data: { id, assessment_type_id: id / 100, status: "DRAFT", version_number: id / 100, items: byType[id / 100] ?? [] } },
}));

describe("Kelola Asesmen per objek (tampilan mockup)", () => {
  it("shows the object header, status chips, and the 4 step tabs with only that object's points", async () => {
    mockApi();
    kelolaRoute("/kelola-asesmen/promosi-kadiv");

    expect(await screen.findByRole("heading", { name: "Kelola Asesmen Promosi Kadiv" }, LOAD)).toBeTruthy();
    expect(screen.getByText("Objek: Promosi Kadiv")).toBeTruthy();
    const tabs = within(screen.getByRole("tablist", { name: "Tahapan Kelola Asesmen" })).getAllByRole("tab");
    expect(tabs.map((item) => item.querySelector(".tab-label-long").textContent)).toEqual([
      "Indikator Penilaian", "Bank Soal", "Susun Formulir", "Periksa & Terbitkan",
    ]);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(await screen.findByRole("heading", { name: "Poin penilaian — Promosi Kadiv" }, LOAD)).toBeTruthy();
    expect(screen.getByDisplayValue("Kepemimpinan Kadiv")).toBeTruthy();
    expect(screen.getByDisplayValue("Koordinasi Kadiv")).toBeTruthy();
    expect(screen.queryByDisplayValue("Integritas")).toBeNull();
    expect(screen.queryByDisplayValue("Visi Manager")).toBeNull();
    expect(api.listIndicators).toHaveBeenCalledWith({ assessment_type: "PROMOSI_KADIV" });
    expect(api.listConfigurations).toHaveBeenCalledWith(expect.objectContaining({ assessment_type_id: 3 }));
    expect(api.listConfigurations).not.toHaveBeenCalledWith(expect.objectContaining({ assessment_type_id: 1 }));
    const status = screen.getByLabelText("Status formulir");
    expect(status.textContent).toMatch(/Belum pernah diterbitkan/);
    expect(status.textContent).toMatch(/Draf versi 3/);
    expect(screen.getByText("✓ Pas 100%")).toBeTruthy();
  });

  it("saves weight, reorders and equalizes indicators of one object only", async () => {
    mockApi({ types: [...BASE_TYPES, MANAGER_TYPE] });
    kelolaRoute("/kelola-asesmen/promosi-kadiv");

    const weight = await screen.findByRole("spinbutton", { name: "Bobot Kepemimpinan Kadiv dalam persen" }, LOAD);
    fireEvent.change(weight, { target: { value: "50" } });
    expect(await screen.findByText("Kurang 10% — formulir belum bisa diterbitkan")).toBeTruthy();
    fireEvent.blur(weight);
    await waitFor(() => expect(api.updateIndicator).toHaveBeenCalledWith(31, expect.objectContaining({ weight: 50, name: "Kepemimpinan Kadiv" })));

    api.updateIndicator.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Turunkan Kepemimpinan Kadiv" }));
    await waitFor(() => expect(api.updateIndicator).toHaveBeenCalledTimes(2));
    expect(api.updateIndicator).toHaveBeenCalledWith(32, expect.objectContaining({ display_order: 1 }));
    expect(api.updateIndicator).toHaveBeenCalledWith(31, expect.objectContaining({ display_order: 2 }));

    api.updateIndicator.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Bagi rata bobot" }));
    await waitFor(() => expect(api.updateIndicator).toHaveBeenCalledTimes(2));
    expect(api.updateIndicator.mock.calls.map(([, payload]) => payload.weight)).toEqual([50, 50]);
    const touched = api.updateIndicator.mock.calls.map(([id]) => id);
    expect(touched).not.toContain(41);
    expect(touched).not.toContain(11);
  });

  it("adds and deletes a point (with confirmation) for the open object", async () => {
    mockApi();
    kelolaRoute("/kelola-asesmen/rekrutmen");

    fireEvent.click(await screen.findByRole("button", { name: "Hapus poin Integritas" }, LOAD));
    expect(screen.getByText(/Formulir yang sudah terbit tidak berubah/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ya, hapus poin" }));
    await waitFor(() => expect(api.removeIndicator).toHaveBeenCalledWith(11));
    expect(await screen.findByText(/Belum ada poin penilaian/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "＋ Tambah poin" }));
    await waitFor(() => expect(api.createIndicatorCall).toHaveBeenCalledWith(expect.objectContaining({ assessment_type: "REKRUTMEN", weight: 0 })));
  });

  it("filters the bank, warns that it is shared, and adds a new scale question into this object's draft", async () => {
    mockApi();
    api.listQuestions.mockResolvedValue({
      data: {
        data: [
          { id: 7, archived_at: null, latest_version: { id: 70, prompt: "Bagaimana memimpin rapat?", response_type: "TEXT", version_number: 1 },
            usage: [{ configuration_id: 100, status: "DRAFT", version_number: 4, assessment_type: { id: 1, code: "REKRUTMEN", name: "Rekrutmen" } }] },
          { id: 8, archived_at: null, latest_version: scoreVersion(80, "Inisiatif memimpin tim"), usage: [] },
        ],
        meta: { total: 2, current_page: 1, last_page: 1 },
      },
    });
    api.createQuestion.mockResolvedValue({ data: { data: { id: 9, latest_version: { id: 90 } } } });
    kelolaRoute("/kelola-asesmen/promosi-kadiv?langkah=bank");

    expect(await screen.findByText(/Database belum memisahkan Bank Soal per objek/, {}, LOAD)).toBeTruthy();
    expect(await screen.findByText("Inisiatif memimpin tim", {}, LOAD)).toBeTruthy();
    expect(screen.getByText("Dipakai juga di Rekrutmen")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Jenis pertanyaan"), { target: { value: "TEXT" } });
    expect(screen.queryByText("Inisiatif memimpin tim")).toBeNull();
    expect(screen.getByText("Bagaimana memimpin rapat?")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Jenis pertanyaan"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Cari pertanyaan"), { target: { value: "inisiatif" } });
    expect(screen.queryByText("Bagaimana memimpin rapat?")).toBeNull();

    fireEvent.change(screen.getByLabelText("Teks pertanyaan"), { target: { value: "Seberapa tegas mengambil keputusan?" } });
    fireEvent.change(screen.getByLabelText("Masuk ke poin penilaian"), { target: { value: "32" } });
    fireEvent.click(screen.getByRole("button", { name: "Tambah ke Bank Soal" }));
    await waitFor(() => expect(api.createQuestion).toHaveBeenCalledWith({ prompt: "Seberapa tegas mengambil keputusan?", response_type: "SCORE", scale_min: 1, scale_max: 5 }));
    await waitFor(() => expect(api.addConfigurationItem).toHaveBeenCalledWith(300, expect.objectContaining({ question_version_id: 90, indicator_id: 32, is_required: true })));
  });

  it("composes the draft per point, reorders items, and adds questions from the picker", async () => {
    mockApi();
    drafts({ 1: [
      draftItem(1, 5, scoreVersion(51, "Jujur dalam laporan"), 11),
      draftItem(2, 6, scoreVersion(61, "Menepati janji"), 11),
    ] });
    api.listQuestions.mockResolvedValue({
      data: { data: [{ id: 9, archived_at: null, latest_version: scoreVersion(91, "Transparan dalam keuangan") }], meta: { total: 1, current_page: 1, last_page: 1 } },
    });
    kelolaRoute("/kelola-asesmen/rekrutmen?langkah=susun");

    const point = await screen.findByRole("region", { name: "Poin Integritas" }, LOAD);
    expect(within(point).getByText("Jujur dalam laporan")).toBeTruthy();
    expect(screen.getByText(/Data Calon karyawan/)).toBeTruthy();
    expect(screen.getByRole("region", { name: "Pertanyaan tambahan (Uraian)" })).toBeTruthy();
    fireEvent.click(within(point).getByRole("button", { name: "Turunkan Jujur dalam laporan" }));
    await waitFor(() => expect(api.reorderItems).toHaveBeenCalledWith(100, [2, 1]));

    fireEvent.click(within(point).getByRole("button", { name: "＋ Tambah pertanyaan" }));
    const list = await within(point).findByRole("list", { name: "Soal tersedia di Bank Soal" }, LOAD);
    fireEvent.click(within(list).getByLabelText("Transparan dalam keuangan"));
    fireEvent.click(within(point).getByRole("button", { name: "Tambahkan" }));
    await waitFor(() => expect(api.addConfigurationItem).toHaveBeenCalledWith(100, expect.objectContaining({ question_version_id: 91, indicator_id: 11 })));
  });

  it("blocks publishing when the indicator weights do not total 100%", async () => {
    mockApi({ indicators: [indicator(31, "PROMOSI_KADIV", "Kepemimpinan Kadiv", "60.00", 1)] });
    kelolaRoute("/kelola-asesmen/promosi-kadiv?langkah=terbit");

    const publish = await screen.findByRole("button", { name: "Terbitkan versi 3" }, LOAD);
    expect(publish.disabled).toBe(true);
    const weightCheck = document.querySelector('[data-check="total_weight"]');
    expect(weightCheck.className).toBe("is-failed");
    expect(weightCheck.textContent).toMatch(/60%/);
    fireEvent.click(publish);
    expect(api.publishConfiguration).not.toHaveBeenCalled();
    expect(screen.getByText(/belum pernah diterbitkan/)).toBeTruthy();
  });

  it("tells the truth about what can change in the indicators once a form version is published", async () => {
    mockApi();
    api.listConfigurations.mockResolvedValue({ data: { data: [
      { id: 101, assessment_type_id: 1, status: "PUBLISHED", version_number: 3, published_at: "2026-12-11T03:00:00Z", items_count: 2, score_items_count: 1, text_items_count: 1, indicators_count: 1 },
    ], meta: { current_page: 1, last_page: 1 } } });
    kelolaRoute("/kelola-asesmen/rekrutmen");

    const note = await screen.findByText(/Formulir versi 3 sedang terbit/, {}, LOAD);
    expect(note.textContent).toMatch(/bobot, skala, serta menambah atau menghapus poin dikunci/);
    expect(note.textContent).toMatch(/langsung dipakai asesmen yang dimulai sesudahnya/);
    expect(note.textContent).not.toMatch(/setelah formulir diterbitkan ulang/);

    fireEvent.click(screen.getByRole("button", { name: "Hapus poin Integritas" }));
    expect(screen.getByText(/server akan menolak penghapusannya/)).toBeTruthy();
    expect(screen.queryByText(/Formulir yang sudah terbit tidak berubah/)).toBeNull();
  });

  it("keeps the simple note while no form version has been published yet", async () => {
    mockApi();
    kelolaRoute("/kelola-asesmen/rekrutmen");

    expect(await screen.findByText(/Penilaian SDA memakai susunan ini setelah formulir diterbitkan/, {}, LOAD)).toBeTruthy();
    expect(screen.queryByText(/dikunci/)).toBeNull();
  });

  it("shows the content of each version in the publication history", async () => {
    mockApi();
    api.listConfigurations.mockResolvedValue({ data: { data: [
      { id: 101, assessment_type_id: 1, status: "PUBLISHED", version_number: 2, published_at: "2026-11-12T03:00:00Z", items_count: 11, score_items_count: 9, text_items_count: 2, indicators_count: 4 },
      { id: 90, assessment_type_id: 1, status: "SUPERSEDED", version_number: 1, published_at: "2026-11-01T03:00:00Z", items_count: 6, score_items_count: 4, text_items_count: 2, indicators_count: 4 },
    ], meta: { current_page: 1, last_page: 1 } } });
    kelolaRoute("/kelola-asesmen/rekrutmen?langkah=terbit");

    const table = await screen.findByRole("table", {}, LOAD);
    const rows = within(table).getAllByRole("row").slice(1).map((row) => row.textContent);
    expect(rows[0]).toMatch(/Versi 2.*4 poin · 9 berskala · 2 uraian.*Dipakai penilaian baru/);
    expect(rows[1]).toMatch(/Versi 1.*4 poin · 4 berskala · 2 uraian.*Arsip/);
  });

  it("does not show an empty-form checklist when only a published version exists (no draft)", async () => {
    mockApi();
    api.listConfigurations.mockResolvedValue({ data: { data: [
      { id: 101, assessment_type_id: 1, status: "PUBLISHED", version_number: 1, published_at: "2026-12-11T03:00:00Z", items_count: 5, score_items_count: 4, text_items_count: 1, indicators_count: 3 },
    ], meta: { current_page: 1, last_page: 1 } } });
    kelolaRoute("/kelola-asesmen/rekrutmen?langkah=terbit");

    expect(await screen.findByRole("heading", { name: "Versi 1 sedang digunakan" }, LOAD)).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Checklist kesiapan terbit" })).toBeNull();
    expect(screen.queryByText(/Belum ada soal/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Terbitkan versi/ })).toBeNull();
    expect(screen.getByText("3 poin · 4 berskala · 1 uraian", { selector: "#terbit-no-draft p" })).toBeTruthy();
    expect(api.getConfiguration).not.toHaveBeenCalled();
    const tabs = within(screen.getByRole("tablist", { name: "Tahapan Kelola Asesmen" })).getAllByRole("tab");
    expect(tabs.slice(1).map((tab) => tab.querySelector(".tab-state")?.getAttribute("aria-label"))).toEqual(["lengkap", "lengkap", "lengkap"]);

    fireEvent.click(screen.getByRole("button", { name: "Buat draf baru di Susun Formulir" }));
    expect(await screen.findByRole("button", { name: /Buat draf/ }, LOAD)).toBeTruthy();
    expect(lastLocation.search).toContain("langkah=susun");
  });

  it("checks the draft content, not the published version, when both exist", async () => {
    mockApi();
    api.listConfigurations.mockResolvedValue({ data: { data: [
      { id: 100, assessment_type_id: 1, status: "DRAFT", version_number: 2 },
      { id: 101, assessment_type_id: 1, status: "PUBLISHED", version_number: 1, published_at: "2026-12-11T03:00:00Z", items_count: 5, score_items_count: 4, text_items_count: 1, indicators_count: 3 },
    ], meta: { current_page: 1, last_page: 1 } } });
    api.getConfiguration.mockResolvedValue({ data: { data: { id: 100, assessment_type_id: 1, status: "DRAFT", version_number: 2, items: [] } } });
    kelolaRoute("/kelola-asesmen/rekrutmen?langkah=terbit");

    const checklist = await screen.findByRole("list", { name: "Checklist kesiapan terbit" }, LOAD);
    expect(within(checklist).getByText(/Konfigurasi berisi minimal satu soal/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Terbitkan versi 2" }).disabled).toBe(true);
    expect(screen.queryByRole("heading", { name: /sedang digunakan/ })).toBeNull();
    expect(screen.getByText(/Ada draf versi 2\. Penilaian SDA masih memakai versi 1/)).toBeTruthy();
  });

  it("publishes the object's own draft once every check passes, and previews the final form", async () => {
    mockApi();
    drafts({ 1: [draftItem(1, 9, scoreVersion(90, "Integritas kerja"), 11)] });
    api.publishConfiguration.mockResolvedValue({ data: {} });
    kelolaRoute("/kelola-asesmen/rekrutmen?langkah=terbit");

    const publish = await screen.findByRole("button", { name: "Terbitkan versi 1" }, LOAD);
    expect(publish.disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "👁 Pratinjau" }));
    expect(await screen.findByText(/Pratinjau formulir final/, {}, LOAD)).toBeTruthy();
    expect(screen.getByText("Integritas kerja")).toBeTruthy();
    fireEvent.click(within(screen.getByRole("group", { name: "Nilai: Integritas kerja" })).getByRole("button", { name: "7" }));
    expect(within(screen.getByRole("group", { name: "Nilai: Integritas kerja" })).getByRole("button", { name: "7" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Ke Periksa & Terbitkan →" }));

    fireEvent.click(await screen.findByRole("button", { name: "Terbitkan versi 1" }, LOAD));
    await waitFor(() => expect(api.publishConfiguration).toHaveBeenCalledWith(100));
    expect(await screen.findByText(/Versi 1 diterbitkan untuk Rekrutmen/, {}, LOAD)).toBeTruthy();
  });

  it("says Promosi Manager is not registered yet instead of showing another object's data", async () => {
    mockApi();
    kelolaRoute("/kelola-asesmen/promosi-manager");

    expect(await screen.findByRole("heading", { name: "Promosi Manager belum terdaftar di database" }, LOAD)).toBeTruthy();
    expect(api.listIndicators).not.toHaveBeenCalled();
    expect(api.listConfigurations).not.toHaveBeenCalled();
  });

  it("runs the Promosi Manager steps against its own type once the type exists", async () => {
    mockApi({ types: [...BASE_TYPES, MANAGER_TYPE] });
    kelolaRoute("/kelola-asesmen/promosi-manager?langkah=susun");

    expect(await screen.findByRole("region", { name: "Poin Visi Manager" }, LOAD)).toBeTruthy();
    expect(api.listConfigurations).toHaveBeenCalledWith(expect.objectContaining({ assessment_type_id: 4 }));
    expect(api.listIndicators).toHaveBeenCalledWith({ assessment_type: "PROMOSI_MANAGER" });
    expect(screen.queryByRole("region", { name: "Poin Kepemimpinan Kadiv" })).toBeNull();
    expect(screen.getByText(/Data Kandidat Promosi Manager/)).toBeTruthy();
  });

  it("is reachable only for SDA, and the sidebar marks the open object", async () => {
    mockApi();
    for (const [role] of [["kadiv"], ["manager"]]) {
      const view = kelolaRoute("/kelola-asesmen/rekrutmen", role);
      expect(await screen.findByText("Halaman lain")).toBeTruthy();
      view.unmount();
    }
    expect(api.listTypes).not.toHaveBeenCalled();

    renderAt(<SidebarDinamis isOpen onClose={vi.fn()} />, "/kelola-asesmen/promosi-manager", "sda");
    const current = screen.getAllByRole("button").filter((button) => button.getAttribute("aria-current") === "page");
    expect(current.map((button) => button.textContent.trim())).toEqual(["Promosi Manager"]);
  });
});

describe("Penilaian SDA per objek", () => {
  it("shows only the published form of the same object", async () => {
    mockApi({ published: { 1: { id: 100, assessment_type_id: 1, status: "PUBLISHED", version_number: 5, items: [] } } });
    const view = renderAt(<FormulirStatusBanner assessmentTypeCode="REKRUTMEN" />, "/rekrutmen");
    expect((await screen.findByRole("status", { name: "Status formulir Rekrutmen" }, LOAD)).textContent).toMatch(/versi 5/);
    expect(api.getPublished).toHaveBeenCalledWith(1);
    view.unmount();

    renderAt(<FormulirStatusBanner assessmentTypeCode="PROMOSI_KADIV" />, "/promosi-kadiv");
    const missing = await screen.findByRole("alert", { name: "Status formulir Promosi Kadiv" }, LOAD);
    expect(missing.textContent).toMatch(/Formulir Asesmen Promosi Kadiv belum tersedia/);
    expect(missing.textContent).not.toMatch(/versi 5/i);
    expect(api.getPublished).toHaveBeenLastCalledWith(3);
    fireEvent.click(within(missing).getByRole("button", { name: "Buka Kelola Asesmen Promosi Kadiv →" }));
    expect(`${lastLocation.pathname}${lastLocation.search}`).toBe("/kelola-asesmen/promosi-kadiv?langkah=terbit");
  });

  it("keeps Promosi Manager closed while its type is not registered, without requesting the list", async () => {
    mockApi();
    renderAt(<PromosiManager />, "/promosi-manager");

    const banner = await screen.findByRole("alert", { name: "Status formulir Promosi Manager" }, LOAD);
    expect(banner.textContent).toMatch(/belum terdaftar di database/);
    expect(banner.textContent).not.toMatch(/Kadiv/);
    expect(screen.getByRole("button", { name: /Input Promosi Baru/ }).disabled).toBe(true);
    expect(api.listReports).not.toHaveBeenCalled();
    expect(api.getPublished).not.toHaveBeenCalled();
  });

  it("starts a Promosi Manager assessment with its own type once a form is published", async () => {
    mockApi({
      types: [...BASE_TYPES, MANAGER_TYPE],
      published: { 4: { id: 400, assessment_type_id: 4, status: "PUBLISHED", version_number: 1, items: [] } },
    });
    renderAt(<PromosiManager />, "/promosi-manager");

    expect((await screen.findByRole("status", { name: "Status formulir Promosi Manager" }, LOAD)).textContent).toMatch(/versi 1/);
    await waitFor(() => expect(api.listReports).toHaveBeenCalledWith(expect.objectContaining({ assessment_type_code: "PROMOSI_MANAGER" })));
    const input = screen.getByRole("button", { name: /Input Promosi Baru/ });
    expect(input.disabled).toBe(false);
    fireEvent.click(input);
    expect(lastLocation.pathname).toBe("/penilaian");
    expect(lastLocation.state).toEqual({ assessmentType: "PROMOSI_MANAGER", from: "/promosi-manager" });
  });
});
