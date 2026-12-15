import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { AuthContext } from "../auth/auth";

const api = vi.hoisted(() => ({
  listTypes: vi.fn(),
  listIndicators: vi.fn(),
  listQuestions: vi.fn(),
  listVersions: vi.fn(),
  listConfigurations: vi.fn(),
  getConfiguration: vi.fn(),
  addConfigurationItem: vi.fn(),
  removeConfigurationItem: vi.fn(),
  publishConfiguration: vi.fn(),
  archiveQuestion: vi.fn(),
}));

vi.mock("../services/api", async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    assessmentTypeService: { list: api.listTypes },
    indicatorService: { ...original.indicatorService, list: api.listIndicators },
    questionBankService: {
      ...original.questionBankService,
      listQuestions: api.listQuestions,
      listVersions: api.listVersions,
      listConfigurations: api.listConfigurations,
      getConfiguration: api.getConfiguration,
      addConfigurationItem: api.addConfigurationItem,
      removeConfigurationItem: api.removeConfigurationItem,
      publishConfiguration: api.publishConfiguration,
      archiveQuestion: api.archiveQuestion,
    },
  };
});

vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8011");

const { default: SusunSoalAsesmen } = await import("./sda/SusunSoalAsesmen.jsx");
const { default: QuestionBankManagement } = await import("./sda/QuestionBankManagement.jsx");
const { default: IndikatorPenilaian } = await import("./sda/IndikatorPenilaian.jsx");
const { default: SidebarDinamis } = await import("../layouts/SidebarDinamis.jsx");
const { default: ProtectedRoute } = await import("../components/ProtectedRoute.jsx");
const { default: KelolaAsesmen } = await import("./sda/KelolaAsesmen.jsx");

// Pemuatan berantai (jenis → versi → isi → indikator) bisa lebih lambat dari batas
// bawaan findBy* (1 detik) di mesin yang lambat; tunggu secara eksplisit.
const LOAD = { timeout: 5000 };

let lastLocation = null;
function LocationProbe() {
  lastLocation = useLocation();
  return <output data-testid="location">{lastLocation.pathname}</output>;
}

const authValue = (role) => ({
  user: { role, name: `QA ${role}` },
  status: "authenticated",
  logout: vi.fn(),
});

function renderAt(ui, entry, role = "sda") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <AuthContext.Provider value={authValue(role)}>
        {ui}
        <LocationProbe />
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

const TYPES = [
  { id: 1, code: "REKRUTMEN", name: "Rekrutmen" },
  { id: 2, code: "STUDI_KONTRAK", name: "Studi Kontrak" },
  { id: 3, code: "PROMOSI_KADIV", name: "Promosi Kadiv" },
];

const INDICATORS = {
  REKRUTMEN: [
    { id: 11, name: "Integritas", description: "Kejujuran amil", weight: "60.00", scale_min: "1.00", scale_max: "10.00", is_active: true },
    { id: 12, name: "Komunikasi", description: null, weight: "40.00", scale_min: "1.00", scale_max: "10.00", is_active: true },
  ],
  STUDI_KONTRAK: [
    { id: 21, name: "Kedisiplinan", weight: "100.00", scale_min: "1.00", scale_max: "10.00", is_active: true },
  ],
};

const version = (id, prompt, type, extra = {}) => ({
  id,
  prompt,
  response_type: type,
  version_number: 1,
  ...(type === "SCORE" ? { scale_min: "1.00", scale_max: "10.00" } : {}),
  ...extra,
});

const item = (id, questionId, ver, indicatorId, extra = {}) => ({
  id,
  question_id: questionId,
  question_version_id: ver.id,
  indicator_id: indicatorId,
  is_required: true,
  display_order: id,
  question: { id: questionId, archived_at: null },
  question_version: ver,
  indicator: indicatorId ? { id: indicatorId, name: INDICATORS.REKRUTMEN.find((i) => i.id === indicatorId)?.name } : null,
  ...extra,
});

const draftWith = (items, extra = {}) => ({ id: 10, status: "DRAFT", version_number: 2, published_at: null, items, ...extra });

const CONFIG_LIST = {
  data: {
    data: [
      { id: 10, status: "DRAFT", version_number: 2, published_at: null },
      { id: 9, status: "PUBLISHED", version_number: 1, published_at: "2026-12-01T00:00:00Z" },
      { id: 8, status: "SUPERSEDED", version_number: 0, published_at: "2026-11-01T00:00:00Z" },
    ],
    meta: { total: 3, current_page: 1, last_page: 1 },
  },
};

function mockEditor({ draft, questions = [], versions = {} } = {}) {
  api.listTypes.mockResolvedValue({ data: { data: TYPES } });
  api.listIndicators.mockImplementation(async (params) => ({
    data: { data: INDICATORS[params?.assessment_type] ?? [] },
  }));
  api.listConfigurations.mockResolvedValue(CONFIG_LIST);
  api.getConfiguration.mockImplementation(async (id) => {
    const summary = CONFIG_LIST.data.data.find((config) => config.id === id);
    return { data: { data: id === 10 ? draft : { ...draft, ...summary } } };
  });
  api.listQuestions.mockImplementation(async (params) => ({
    data: {
      data: questions.filter((question) => !params?.response_type
        || question.latest_version.response_type === params.response_type),
      meta: { total: questions.length, current_page: 1, last_page: 1 },
    },
  }));
  api.listVersions.mockImplementation(async (questionId) => ({
    data: { data: versions[questionId] ?? [], meta: { total: 1 } },
  }));
  api.addConfigurationItem.mockResolvedValue({ data: { data: {} } });
  api.removeConfigurationItem.mockResolvedValue({ data: {} });
}

const waitForEditor = (name = "Rekrutmen · Versi 2") => screen.findByRole("heading", { name }, LOAD);

beforeEach(() => {
  vi.resetAllMocks();
  lastLocation = null;
});

afterEach(() => {
  cleanup();
});

describe("Susun Soal Asesmen: jenis asesmen dan indikator", () => {
  it("lets SDA choose the assessment type and shows Promosi Manager as not yet available", async () => {
    mockEditor({ draft: draftWith([]) });
    renderAt(<SusunSoalAsesmen />, "/susun-soal");
    await waitForEditor();

    const chooser = screen.getByRole("radiogroup", { name: "Jenis asesmen" });
    const options = within(chooser).getAllByRole("radio");
    expect(options.map((option) => option.textContent)).toEqual([
      "Rekrutmen",
      "Studi Kontrak",
      "Promosi Kadiv",
      "Promosi ManagerBelum tersedia",
    ]);
    expect(within(chooser).getByRole("radio", { name: "Rekrutmen" }).getAttribute("aria-checked")).toBe("true");
    const manager = within(chooser).getByRole("radio", { name: /Promosi Manager/ });
    expect(manager.disabled).toBe(true);
    expect(screen.getByText(/Promosi Manager belum tersedia/)).toBeTruthy();

    fireEvent.click(within(chooser).getByRole("radio", { name: "Studi Kontrak" }));

    expect(await waitForEditor("Studi Kontrak · Versi 2")).toBeTruthy();
    await waitFor(() => {
      expect(api.listIndicators).toHaveBeenLastCalledWith({ assessment_type: "STUDI_KONTRAK" });
    });
    expect(api.listConfigurations).toHaveBeenLastCalledWith(expect.objectContaining({ assessment_type_id: 2 }));
    expect(await screen.findByRole("region", { name: "Indikator Kedisiplinan" }, LOAD)).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Indikator Integritas" })).toBeNull();
  });

  it("opens directly on the object chosen from the sidebar and keeps the sidebar in step", async () => {
    mockEditor({ draft: draftWith([]) });
    renderAt(<SusunSoalAsesmen />, { pathname: "/susun-soal", state: { assessmentTypeCode: "STUDI_KONTRAK" } });

    expect(await waitForEditor("Studi Kontrak · Versi 2")).toBeTruthy();
    const chooser = screen.getByRole("radiogroup", { name: "Jenis asesmen" });
    expect(within(chooser).getByRole("radio", { name: "Studi Kontrak" }).getAttribute("aria-checked")).toBe("true");
    await waitFor(() => expect(api.listIndicators).toHaveBeenLastCalledWith({ assessment_type: "STUDI_KONTRAK" }));

    fireEvent.click(within(chooser).getByRole("radio", { name: "Promosi Kadiv" }));
    await waitFor(() => expect(lastLocation.state).toEqual({ assessmentTypeCode: "PROMOSI_KADIV" }));
    await waitFor(() => {
      const fresh = screen.getByRole("radiogroup", { name: "Jenis asesmen" });
      expect(within(fresh).getByRole("radio", { name: "Promosi Kadiv" }).getAttribute("aria-checked")).toBe("true");
    }, LOAD);
  });

  it("switches object when another Kelola Asesmen menu is clicked while the page is open", async () => {
    mockEditor({ draft: draftWith([]) });
    // Id konfigurasi berbeda per jenis (seperti data nyata), agar konfigurasi jenis lama
    // yang tertinggal akan terlihat.
    api.listConfigurations.mockImplementation(async ({ assessment_type_id: typeId }) => ({
      data: { data: [{ id: typeId * 100, status: "DRAFT", version_number: typeId, published_at: null }], meta: { current_page: 1, last_page: 1, total: 1 } },
    }));
    api.getConfiguration.mockImplementation(async (id) => ({
      data: { data: { id, status: "DRAFT", version_number: id / 100, published_at: null, items: [] } },
    }));
    renderAt(
      <>
        <SidebarDinamis isOpen onClose={vi.fn()} />
        <Routes><Route path="/kelola-asesmen/:objek" element={<KelolaAsesmen />} /></Routes>
      </>,
      "/kelola-asesmen/rekrutmen?langkah=susun",
    );
    expect((await screen.findByLabelText("Status formulir", {}, LOAD)).textContent).toMatch(/Draf versi 1/);
    api.listQuestions.mockResolvedValue({ data: { data: [], meta: { total: 0, current_page: 1, last_page: 1 } } });
    const extra = await screen.findByRole("region", { name: "Pertanyaan tambahan (Uraian)" }, LOAD);
    fireEvent.click(within(extra).getByRole("button", { name: /Tambah pertanyaan uraian/ }));
    expect(await within(extra).findByRole("textbox", { name: "Pertanyaan baru" }, LOAD)).toBeTruthy();

    const kelolaKontrak = screen.getAllByRole("button", { name: "Karyawan Kontrak" })[0];
    fireEvent.click(kelolaKontrak);

    // Sidebar membuka halaman Kelola objek baru pada langkah 1; buka langkah Susun Formulir.
    await waitFor(() => expect(lastLocation.pathname).toBe("/kelola-asesmen/karyawan-kontrak"));
    expect(await screen.findByRole("heading", { name: "Kelola Asesmen Karyawan Kontrak" }, LOAD)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Susun Formulir/ }));

    expect(await screen.findByRole("region", { name: "Poin Kedisiplinan" }, LOAD)).toBeTruthy();
    expect(screen.getByLabelText("Status formulir").textContent).toMatch(/Draf versi 2/);
    await waitFor(() => expect(api.listIndicators).toHaveBeenLastCalledWith({ assessment_type: "STUDI_KONTRAK" }));
    await waitFor(() => expect(api.getConfiguration).toHaveBeenLastCalledWith(200));
    expect(screen.queryByRole("region", { name: "Poin Integritas" })).toBeNull();
    // Pemilih soal yang terbuka di jenis lama tidak ikut terbawa.
    expect(screen.queryByRole("textbox", { name: "Pertanyaan baru" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Karyawan Kontrak" })[0].getAttribute("aria-current")).toBe("page");
    expect(screen.getAllByRole("button", { name: "Rekrutmen" })[0].getAttribute("aria-current")).toBeNull();
  });

  it("does not show another type's form when Promosi Manager is opened before the system supports it", async () => {
    mockEditor({ draft: draftWith([]) });
    renderAt(<SusunSoalAsesmen />, { pathname: "/susun-soal", state: { assessmentTypeCode: "PROMOSI_MANAGER" } });

    const chooser = await screen.findByRole("radiogroup", { name: "Jenis asesmen" }, LOAD);
    await waitFor(() => expect(api.listTypes).toHaveBeenCalled());
    await screen.findByText(/Promosi Manager belum tersedia/, {}, LOAD);
    expect(within(chooser).getByRole("radio", { name: /Promosi Manager/ }).getAttribute("aria-checked")).toBe("true");
    for (const name of ["Rekrutmen", "Studi Kontrak", "Promosi Kadiv"]) {
      expect(within(chooser).getByRole("radio", { name }).getAttribute("aria-checked")).toBe("false");
    }
    expect(api.listConfigurations).not.toHaveBeenCalled();
    expect(api.listIndicators).not.toHaveBeenCalled();
  });

  it("shows each indicator of the selected type with weight, scale and its own questions", async () => {
    const integritasScore = version(31, "Seberapa jujur dalam laporan?", "SCORE");
    const integritasText = version(32, "Ceritakan contoh kejujuran", "TEXT");
    const extraText = version(33, "Harapan bekerja di Lazismu", "TEXT");
    mockEditor({
      draft: draftWith([
        item(1, 101, integritasScore, 11),
        item(2, 102, integritasText, 11, { is_required: false }),
        item(3, 103, extraText, null, { is_required: false }),
      ]),
    });
    renderAt(<SusunSoalAsesmen />, "/susun-soal");
    await waitForEditor();

    const integritas = await screen.findByRole("region", { name: "Indikator Integritas" }, LOAD);
    expect(within(integritas).getByText("60%")).toBeTruthy();
    expect(within(integritas).getByText("1–10")).toBeTruthy();
    expect(within(integritas).getByText("Soal skor").nextSibling.textContent).toBe("1");
    expect(within(integritas).getByText("Seberapa jujur dalam laporan?")).toBeTruthy();
    expect(within(integritas).getByText("Ceritakan contoh kejujuran")).toBeTruthy();
    expect(within(integritas).queryByText("Harapan bekerja di Lazismu")).toBeNull();

    const komunikasi = screen.getByRole("region", { name: "Indikator Komunikasi" });
    expect(within(komunikasi).getByText("40%")).toBeTruthy();
    expect(within(komunikasi).getByText("Belum ada soal untuk indikator ini.")).toBeTruthy();
    expect(within(komunikasi).getByText(/belum punya soal skor wajib/)).toBeTruthy();

    const extra = screen.getByRole("region", { name: "Pertanyaan tambahan (Uraian)" });
    expect(within(extra).getByText("Harapan bekerja di Lazismu")).toBeTruthy();
    expect(screen.getByText(/2 indikator · total bobot 100% · 3 soal dipilih \(1 skor, 2 uraian\)/)).toBeTruthy();
  });
});

describe("Susun Soal Asesmen: menambah dan mengeluarkan soal", () => {
  it("adds a score question from the bank into the chosen indicator and blocks a mismatched scale", async () => {
    mockEditor({
      draft: draftWith([item(1, 101, version(31, "Soal integritas lama", "SCORE"), 11)]),
      questions: [
        { id: 101, archived_at: null, latest_version: version(31, "Soal integritas lama", "SCORE") },
        { id: 104, archived_at: null, latest_version: version(41, "Kemampuan menjelaskan program", "SCORE") },
        { id: 105, archived_at: null, latest_version: version(51, "Soal skala lima", "SCORE", { scale_max: "5.00" }) },
      ],
      versions: { 104: [version(41, "Kemampuan menjelaskan program", "SCORE")] },
    });
    renderAt(<SusunSoalAsesmen />, "/susun-soal");
    await waitForEditor();

    const komunikasi = await screen.findByRole("region", { name: "Indikator Komunikasi" }, LOAD);
    fireEvent.click(within(komunikasi).getByRole("button", { name: "Tambah soal skor untuk Komunikasi" }));

    const picker = await within(komunikasi).findByRole("region", { name: "Pilih soal skor untuk indikator Komunikasi" });
    const list = within(picker).getByRole("list", { name: "Soal tersedia di Bank Soal" });
    await within(list).findByText("Kemampuan menjelaskan program", {}, LOAD);
    expect(api.listQuestions).toHaveBeenLastCalledWith(expect.objectContaining({ response_type: "SCORE", archived: "exclude" }));
    expect(within(list).getByText("Sudah dipilih")).toBeTruthy();
    expect(within(list).getByText("Skala tidak sesuai")).toBeTruthy();
    expect(within(list).queryByRole("button", { name: "Pilih soal: Soal skala lima" })).toBeNull();

    fireEvent.click(within(list).getByRole("button", { name: "Pilih soal: Kemampuan menjelaskan program" }));
    expect(await within(picker).findByText("Detail soal terpilih")).toBeTruthy();
    expect(within(picker).getByText(/Komunikasi · bobot 40% · skala 1–10/)).toBeTruthy();

    const addButton = within(picker).getByRole("button", { name: /Tambahkan ke konfigurasi/ });
    await waitFor(() => expect(addButton.disabled).toBe(false));
    fireEvent.click(addButton);

    await waitFor(() => {
      expect(api.addConfigurationItem).toHaveBeenCalledWith(10, {
        question_version_id: 41,
        indicator_id: 12,
        is_required: true,
        display_order: 2,
      });
    });
    expect(await screen.findByText("Soal berhasil ditambahkan ke indikator Komunikasi.")).toBeTruthy();
  });

  it("adds an essay question as an extra question without an indicator, using its latest revision", async () => {
    mockEditor({
      draft: draftWith([item(1, 1, version(11, "Soal A sudah dipakai", "TEXT"), null, { is_required: true })]),
      questions: [
        { id: 1, archived_at: null, latest_version: version(11, "Soal A sudah dipakai", "TEXT") },
        { id: 2, archived_at: null, latest_version: version(21, "Soal B baru", "TEXT") },
      ],
      versions: { 2: [version(21, "Soal B baru", "TEXT")] },
    });
    renderAt(<SusunSoalAsesmen />, "/susun-soal");
    await waitForEditor();
    expect(await screen.findByText("Versi 1 sedang dipakai untuk penilaian baru.")).toBeTruthy();

    const extra = await screen.findByRole("region", { name: "Pertanyaan tambahan (Uraian)" }, LOAD);
    fireEvent.click(within(extra).getByRole("button", { name: /Tambah soal uraian/ }));

    const list = await within(extra).findByRole("list", { name: "Soal tersedia di Bank Soal" });
    await within(list).findByText("Soal B baru", {}, LOAD);
    expect(api.listQuestions).toHaveBeenLastCalledWith(expect.objectContaining({ response_type: "TEXT" }));
    expect(within(list).getByText("Sudah dipilih")).toBeTruthy();
    expect(within(list).queryByRole("button", { name: "Pilih soal: Soal A sudah dipakai" })).toBeNull();
    expect(within(extra).getByText(/1 tersedia · 1 sudah dipilih/)).toBeTruthy();

    fireEvent.click(within(list).getByRole("button", { name: "Pilih soal: Soal B baru" }));
    expect(await within(extra).findByText("Detail soal terpilih")).toBeTruthy();
    const addButton = within(extra).getByRole("button", { name: /Tambahkan ke konfigurasi/ });
    await waitFor(() => expect(addButton.disabled).toBe(false));
    fireEvent.click(addButton);

    await waitFor(() => {
      expect(api.addConfigurationItem).toHaveBeenCalledWith(10, {
        question_version_id: 21,
        indicator_id: null,
        is_required: true,
        display_order: 2,
      });
    });
    expect(await screen.findByText("Soal berhasil ditambahkan ke draf konfigurasi.")).toBeTruthy();
  });

  it("asks for confirmation before removing a question from the configuration only", async () => {
    mockEditor({ draft: draftWith([item(100, 1, version(11, "Soal A sudah dipakai", "TEXT"), null)]) });
    renderAt(<SusunSoalAsesmen />, "/susun-soal");
    await waitForEditor();

    fireEvent.click(await screen.findByRole("button", { name: "Keluarkan dari konfigurasi" }, LOAD));
    const dialog = await screen.findByRole("alertdialog", { name: "Konfirmasi keluarkan soal" });
    expect(within(dialog).getByText(/tetap tersimpan di Bank Soal/)).toBeTruthy();
    expect(api.removeConfigurationItem).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Batal" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(api.removeConfigurationItem).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Keluarkan dari konfigurasi" }));
    fireEvent.click(await screen.findByRole("button", { name: "Ya, keluarkan" }));

    await waitFor(() => {
      expect(api.removeConfigurationItem).toHaveBeenCalledWith(10, 100);
    });
    expect(await screen.findByText(/Soal aslinya tetap tersimpan di Bank Soal/)).toBeTruthy();
    expect(api.removeConfigurationItem).toHaveBeenCalledTimes(1);
    expect(api.archiveQuestion).not.toHaveBeenCalled();
  });
});

describe("Susun Soal Asesmen: checklist kesiapan terbit", () => {
  const checkItem = (key) => document.querySelector(`[data-check="${key}"]`);

  it("keeps Terbitkan disabled and names what is missing while the draft is incomplete", async () => {
    mockEditor({ draft: draftWith([item(1, 101, version(31, "Soal integritas", "SCORE"), 11)]) });
    renderAt(<SusunSoalAsesmen />, "/susun-soal");
    await waitForEditor();

    const checklist = await screen.findByRole("list", { name: "Checklist kesiapan terbit" }, LOAD);
    await within(checklist).findByText(/Belum ada soal skor wajib untuk: Komunikasi/, {}, LOAD);
    expect(checkItem("total_weight").className).toBe("is-passed");
    expect(checkItem("required_score_per_indicator").className).toBe("is-failed");
    expect(screen.getByText("Belum siap")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Terbitkan" }).disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Terbitkan" }));
    expect(api.publishConfiguration).not.toHaveBeenCalled();
  });

  it("enables Terbitkan when every check passes, and still shows the backend decision when it rejects", async () => {
    mockEditor({
      draft: draftWith([
        item(1, 101, version(31, "Soal integritas", "SCORE"), 11),
        item(2, 102, version(32, "Soal komunikasi", "SCORE"), 12),
      ]),
    });
    api.publishConfiguration.mockRejectedValue({
      response: { status: 422, data: { message: "Data tidak valid.", errors: { items: ["Total bobot indikator unik pada pertanyaan SCORE harus tepat 100%."] } } },
    });
    renderAt(<SusunSoalAsesmen />, "/susun-soal");
    await waitForEditor();

    expect(await screen.findByText("Siap diterbitkan", {}, LOAD)).toBeTruthy();
    ["has_items", "total_weight", "required_score_per_indicator", "indicator_link", "scale_match", "no_archived", "no_duplicate"]
      .forEach((key) => expect(checkItem(key).className).toBe("is-passed"));

    const publish = screen.getByRole("button", { name: "Terbitkan" });
    await waitFor(() => expect(publish.disabled).toBe(false));
    fireEvent.click(publish);

    await waitFor(() => expect(api.publishConfiguration).toHaveBeenCalledWith(10));
    expect((await screen.findByRole("alert")).textContent).toMatch(/100%/);
  });

  it("flags archived and mismatched-scale questions in the checklist", async () => {
    mockEditor({
      draft: draftWith([
        item(1, 101, version(31, "Soal integritas", "SCORE"), 11),
        item(2, 102, version(32, "Soal komunikasi skala 5", "SCORE", { scale_max: "5.00" }), 12),
        item(3, 103, version(33, "Soal arsip", "TEXT"), null, { question: { id: 103, archived_at: "2026-12-01T00:00:00Z" } }),
      ]),
    });
    renderAt(<SusunSoalAsesmen />, "/susun-soal");
    await waitForEditor();

    await screen.findByText(/Skala berbeda pada: Soal komunikasi skala 5/, {}, LOAD);
    expect(checkItem("scale_match").className).toBe("is-failed");
    expect(checkItem("no_archived").className).toBe("is-failed");
    expect(screen.getByText(/Keluarkan soal arsip: Soal arsip/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Terbitkan" }).disabled).toBe(true);
  });
});

describe("Susun Soal Asesmen: versi terbit dan riwayat", () => {
  it("shows published and history versions read-only with Indonesian status labels", async () => {
    mockEditor({ draft: draftWith([item(1, 101, version(31, "Soal integritas", "SCORE"), 11)]) });
    renderAt(<SusunSoalAsesmen />, "/susun-soal");
    await waitForEditor();

    const versionList = screen.getByRole("heading", { name: "Versi konfigurasi" }).closest("section");
    expect(within(versionList).getAllByText("Draf").length).toBeGreaterThan(0);
    expect(within(versionList).getAllByText("Terbit").length).toBeGreaterThan(0);
    expect(within(versionList).getAllByText("Riwayat").length).toBeGreaterThan(0);
    expect(screen.queryByText("SUPERSEDED")).toBeNull();
    expect(screen.queryByText("PUBLISHED")).toBeNull();

    fireEvent.click(within(versionList).getByRole("button", { name: /Riwayat\s*Versi 0/ }));
    expect(await waitForEditor("Rekrutmen · Versi 0")).toBeTruthy();
    expect(screen.getByText(/Asesmen yang dulu memakai versi ini tetap menyimpan soalnya sendiri/)).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Indikator Integritas" })).getByText("Soal integritas")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Keluarkan dari konfigurasi" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Tambah soal/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Terbitkan" })).toBeNull();
    expect(screen.queryByRole("list", { name: "Checklist kesiapan terbit" })).toBeNull();

    fireEvent.click(within(versionList).getByRole("button", { name: /Terbit\s*Versi 1/ }));
    expect(await waitForEditor("Rekrutmen · Versi 1")).toBeTruthy();
    expect(screen.getByText(/isinya tidak dapat diubah/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Keluarkan dari konfigurasi" })).toBeNull();
  });
});

describe("Bank Soal dan Indikator Penilaian", () => {
  it("redirects the old configuration tab link to Susun Soal Asesmen with the same type", async () => {
    renderAt(
      <Routes>
        <Route path="/question-bank" element={<QuestionBankManagement />} />
        <Route path="/susun-soal" element={<p>Halaman susun soal</p>} />
      </Routes>,
      { pathname: "/question-bank", state: { activeTab: "configurations", assessmentTypeId: 3 } },
    );

    expect(await screen.findByText("Halaman susun soal")).toBeTruthy();
    expect(lastLocation.pathname).toBe("/susun-soal");
    expect(lastLocation.state).toEqual({ assessmentTypeId: 3 });
    expect(api.listQuestions).not.toHaveBeenCalled();
  });

  it("explains the shared bank and separates question revisions from configuration versions", async () => {
    api.listQuestions.mockResolvedValue({
      data: {
        data: [{ id: 1, archived_at: null, latest_version: version(11, "Soal umum", "SCORE", { version_number: 3 }) }],
        meta: { total: 1, current_page: 1, last_page: 1 },
      },
    });
    renderAt(<QuestionBankManagement />, "/question-bank");

    expect(screen.getByRole("heading", { name: "Bank Soal", level: 1 })).toBeTruthy();
    expect(screen.getByText(/dapat dipakai di beberapa jenis asesmen/)).toBeTruthy();
    expect(screen.getByText("Revisi soal berbeda dengan versi konfigurasi.")).toBeTruthy();
    expect(screen.getByText(/Soal tidak dapat dihapus/)).toBeTruthy();
    expect(await screen.findByText("Soal umum", {}, LOAD)).toBeTruthy();
    expect(screen.getByText("Revisi 3")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Arsipkan soal" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /hapus/i })).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("labels indicator weight as percent and marks Promosi Manager as not yet available", async () => {
    api.listTypes.mockResolvedValue({ data: { data: TYPES } });
    api.listIndicators.mockResolvedValue({
      data: {
        data: [{
          id: 11, indicator_code: "INT", name: "Integritas", description: "Kejujuran", weight: "60.00",
          scale_min: 1, scale_max: 10, display_order: 1, is_active: true,
          assessment_type: { code: "REKRUTMEN", name: "Rekrutmen" },
        }],
      },
    });
    renderAt(<IndikatorPenilaian />, "/indikator");

    expect((await screen.findAllByText("Integritas", {}, LOAD)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/bobot penilaian \(1–10\)/)).toBeNull();
    expect(screen.getByText(/bobot \(%\), dan skala nilai/)).toBeTruthy();
    expect(screen.getByText(/Total bobot harus tepat 100% sebelum konfigurasi soal/)).toBeTruthy();
    expect(screen.getByRole("region", { name: "Fungsi indikator penilaian" }).textContent)
      .toMatch(/minimal satu soal skor wajib/);

    const addButton = screen.getByRole("button", { name: /Tambah Indikator/ });
    expect(addButton.disabled).toBe(false);
    await waitFor(() => expect(api.listTypes).toHaveBeenCalled());
    fireEvent.click(await screen.findByText("Promosi Manager", { selector: "div" }));
    // Status diambil dari daftar jenis asesmen API (baris PROMOSI_MANAGER belum ada di mock ini).
    expect((await screen.findByRole("note")).textContent).toMatch(/Promosi Manager belum terdaftar di database/);
    expect(addButton.disabled).toBe(true);
  });
});

describe("Hak akses Kelola Asesmen", () => {
  it("groups Kelola Asesmen and Penilaian SDA by assessment object, only for SDA", () => {
    const { unmount } = renderAt(<SidebarDinamis isOpen onClose={vi.fn()} />, "/dashboard", "sda");
    const labels = screen.getAllByRole("button").map((button) => button.textContent.trim());

    // Menu lain tetap utuh dan urutannya tidak berubah.
    expect(labels.slice(0, labels.indexOf("Notifikasi") + 1)).toEqual([
      "Dashboard",
      "Data Karyawan / Calon",
      "Laporan Assessment",
      "Riwayat Penilaian",
      "Kelola Akun",
      "Profil Akun",
      "Notifikasi",
    ]);
    expect(labels.slice(labels.indexOf("Notifikasi") + 1)).toEqual([
      "Rekrutmen",
      "Karyawan Kontrak",
      "Promosi Kadiv",
      "Promosi Manager",
      "Penilaian SDA",
      "Rekrutmen",
      "Karyawan Kontrak",
      "Promosi Kadiv",
      "Promosi Manager",
    ]);
    expect(screen.getByText("KELOLA ASESMEN")).toBeTruthy();
    expect(screen.getByText("PENILAIAN SDA")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Indikator Penilaian|Bank Soal|Susun Soal/ })).toBeNull();
    unmount();

    for (const role of ["kadiv", "manager"]) {
      const view = renderAt(<SidebarDinamis isOpen onClose={vi.fn()} />, "/", role);
      expect(screen.queryByText("KELOLA ASESMEN")).toBeNull();
      expect(screen.queryByText("PENILAIAN SDA")).toBeNull();
      expect(screen.queryByRole("button", { name: "Penilaian SDA" })).toBeNull();
      view.unmount();
    }
  });

  it("opens each Kelola object on its own page, and Penilaian SDA keeps its routes", () => {
    const onClose = vi.fn();
    renderAt(<SidebarDinamis isOpen onClose={onClose} />, "/dashboard", "sda");
    const kelola = screen.getAllByRole("button").slice(7, 11);

    const expected = ["rekrutmen", "karyawan-kontrak", "promosi-kadiv", "promosi-manager"];
    kelola.forEach((button, index) => {
      fireEvent.click(button);
      expect(lastLocation.pathname).toBe(`/kelola-asesmen/${expected[index]}`);
    });

    const group = screen.getByRole("group", { name: "Penilaian SDA" });
    const routes = ["/rekrutmen", "/karyawan-kontrak", "/promosi-kadiv", "/promosi-manager"];
    within(group).getAllByRole("button").forEach((button, index) => {
      fireEvent.click(button);
      expect(lastLocation.pathname).toBe(routes[index]);
    });
    expect(onClose).toHaveBeenCalledTimes(8);
  });

  it("marks only the open object as active", () => {
    const view = renderAt(
      <SidebarDinamis isOpen onClose={vi.fn()} />,
      { pathname: "/susun-soal", state: { assessmentTypeCode: "PROMOSI_KADIV" } },
      "sda",
    );
    const current = () => screen.getAllByRole("button").filter((button) => button.getAttribute("aria-current") === "page");
    expect(current()).toHaveLength(1);
    expect(current()[0].textContent.trim()).toBe("Promosi Kadiv");
    expect(within(screen.getByRole("group", { name: "Penilaian SDA" })).queryByRole("button", { current: "page" })).toBeNull();
    view.unmount();

    renderAt(<SidebarDinamis isOpen onClose={vi.fn()} />, "/karyawan-kontrak", "sda");
    expect(current()).toHaveLength(1);
    const active = within(screen.getByRole("group", { name: "Penilaian SDA" })).getByRole("button", { current: "page" });
    expect(active.textContent.trim()).toBe("Karyawan Kontrak");
  });

  it("expands and collapses Penilaian SDA, and keeps it open while one of its pages is active", () => {
    const view = renderAt(<SidebarDinamis isOpen onClose={vi.fn()} />, "/dashboard", "sda");
    const toggle = screen.getByRole("button", { name: "Penilaian SDA" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("group", { name: "Penilaian SDA" })).toBeTruthy();

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("group", { name: "Penilaian SDA" })).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(within(screen.getByRole("group", { name: "Penilaian SDA" })).getAllByRole("button")).toHaveLength(4);
    view.unmount();

    renderAt(<SidebarDinamis isOpen onClose={vi.fn()} />, "/promosi-manager", "sda");
    const activeToggle = screen.getByRole("button", { name: "Penilaian SDA" });
    fireEvent.click(activeToggle);
    expect(activeToggle.getAttribute("aria-expanded")).toBe("true");
    expect(within(screen.getByRole("group", { name: "Penilaian SDA" })).getByRole("button", { current: "page" }).textContent.trim()).toBe("Promosi Manager");
  });

  it("redirects Kadiv and Manager away from the Susun Soal Asesmen route", async () => {
    for (const [role, dashboard] of [["kadiv", "/kadiv/dashboard"], ["manager", "/manager/dashboard"]]) {
      const view = renderAt(
        <Routes>
          <Route path="/susun-soal" element={<ProtectedRoute allowedRoles={["sda"]}><SusunSoalAsesmen /></ProtectedRoute>} />
          <Route path="*" element={<p>Dashboard lain</p>} />
        </Routes>,
        "/susun-soal",
        role,
      );
      expect(await screen.findByText("Dashboard lain")).toBeTruthy();
      expect(lastLocation.pathname).toBe(dashboard);
      view.unmount();
    }
    expect(api.listTypes).not.toHaveBeenCalled();
    expect(api.listConfigurations).not.toHaveBeenCalled();
  });
});
