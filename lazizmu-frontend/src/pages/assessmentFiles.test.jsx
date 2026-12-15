import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

// Tahap 3 — Bagian F. Bukti / Dokumen Pendukung (panel bersama + DetailAsesmen).

const api = vi.hoisted(() => ({
  listFiles: vi.fn(),
  uploadFile: vi.fn(),
  downloadFile: vi.fn(),
  deleteFile: vi.fn(),
  getAssessment: vi.fn(),
}));
const auth = vi.hoisted(() => ({ role: "sda" }));

vi.mock("../services/api", async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    assessmentService: {
      ...original.assessmentService,
      listFiles: api.listFiles,
      uploadFile: api.uploadFile,
      downloadFile: api.downloadFile,
      deleteFile: api.deleteFile,
      get: api.getAssessment,
    },
  };
});
vi.mock("../auth/auth", async (importOriginal) => ({
  ...(await importOriginal()),
  useAuth: () => ({ user: { name: `QA ${auth.role}`, role: auth.role }, logout: vi.fn() }),
}));
vi.mock("../components/AssessmentQuestionnairePanel", () => ({ default: () => null }));
vi.mock("../layouts/SidebarDinamis", () => ({ default: () => null }));
vi.mock("../layouts/NavbarHeader", () => ({ default: () => null }));
vi.mock("./manager/SidebarManager", () => ({ default: () => null }));

vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8011");

const { default: AssessmentFilesPanel } = await import("../components/AssessmentFilesPanel.jsx");
const { default: DetailAsesmen } = await import("./sda/DetailAsesmen.jsx");

const LOAD = { timeout: 5000 };
const FILE_A = { id: 1, original_name: "laporan kinerja.pdf", format: "PDF", mime_type: "application/pdf", file_size: 1572864, uploaded_at: "2026-12-10T09:00:00Z", uploaded_by: { id: 9, name: "QA SDA" } };
const FILE_B = { id: 2, original_name: "rekap.xlsx", format: "XLSX", file_size: 2048, uploaded_at: "2026-12-10T10:00:00Z" };

function listing({ files = [FILE_A, FILE_B], status = "DRAFT", canUpload, canDelete } = {}) {
  const sda = auth.role === "sda";
  return {
    data: {
      data: files,
      meta: {
        assessment_status: status,
        count: files.length,
        permissions: {
          can_upload: canUpload ?? (sda && ["DRAFT", "PERLU_REVISI"].includes(status)),
          can_delete: canDelete ?? (sda && status === "DRAFT"),
        },
        limits: { max_files: 10, max_file_size_bytes: 5 * 1024 * 1024, allowed_extensions: ["pdf", "jpg", "jpeg", "png", "docx", "xlsx"] },
      },
    },
  };
}

const makeFile = (name, size = 1000) => {
  const file = new File(["x"], name);
  Object.defineProperty(file, "size", { value: size });
  return file;
};
const fileInput = () => screen.getByLabelText("Pilih dokumen pendukung untuk diunggah");
const select = (...files) => fireEvent.change(fileInput(), { target: { files } });
const renderPanel = (assessmentId = 77) => render(<AssessmentFilesPanel assessmentId={assessmentId} />);

beforeEach(() => {
  vi.resetAllMocks();
  auth.role = "sda";
});

afterEach(() => {
  cleanup();
});

describe("AssessmentFilesPanel", () => {
  it("asks to save the draft first and stays locked without an assessment", () => {
    renderPanel(null);

    expect(screen.getByText(/Simpan Draft terlebih dahulu/)).toBeTruthy();
    expect(screen.queryByLabelText("Pilih dokumen pendukung untuk diunggah")).toBeNull();
    expect(screen.getByText(/Format PDF, JPG, JPEG, PNG, DOCX, atau XLSX · maksimal 5 MB per file · maksimal 10 file/)).toBeTruthy();
    expect(api.listFiles).not.toHaveBeenCalled();
  });

  it("shows server documents with name, format, size and upload date (SDA, Draf)", async () => {
    api.listFiles.mockResolvedValue(listing());
    renderPanel();

    const list = await screen.findByRole("list", { name: "Daftar dokumen pendukung" }, LOAD);
    expect(api.listFiles).toHaveBeenCalledWith(77);
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toMatch(/laporan kinerja\.pdf/);
    expect(items[0].textContent).toMatch(/PDF · 1,5 MB · Diunggah 10 Des 2026.* oleh QA SDA/);
    expect(items[1].textContent).toMatch(/XLSX · 2 KB/);
    expect(screen.getByText(/\(2\/10\)/)).toBeTruthy();
    expect(fileInput().getAttribute("accept")).toBe(".pdf,.jpg,.jpeg,.png,.docx,.xlsx");
    expect(screen.getAllByRole("button", { name: /^Unduh / })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: /^Hapus / })).toHaveLength(2);
  });

  it("shows a clear empty state", async () => {
    api.listFiles.mockResolvedValue(listing({ files: [] }));
    renderPanel();

    expect(await screen.findByText(/Belum ada dokumen pendukung\. Klik “Pilih File” untuk menambahkan\./, {}, LOAD)).toBeTruthy();
  });

  it("SDA while Perlu Revisi: can upload but cannot delete", async () => {
    // Server keliru mengizinkan hapus: UI tetap mengikuti aturan status (hapus hanya saat Draf).
    api.listFiles.mockResolvedValue(listing({ status: "PERLU_REVISI", canUpload: true, canDelete: true }));
    renderPanel();

    await screen.findByRole("list", { name: "Daftar dokumen pendukung" }, LOAD);
    expect(fileInput()).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Hapus / })).toBeNull();
    expect(screen.getByText(/dokumen tidak dapat dihapus/)).toBeTruthy();
  });

  it.each(["DIAJUKAN", "REVIEW_KADIV", "SELESAI"])("SDA after submission (%s): view and download only", async (status) => {
    api.listFiles.mockResolvedValue(listing({ status }));
    renderPanel();

    await screen.findByRole("list", { name: "Daftar dokumen pendukung" }, LOAD);
    expect(screen.queryByLabelText("Pilih dokumen pendukung untuk diunggah")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Hapus / })).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Unduh / })).toHaveLength(2);
    expect(screen.getByText(/sudah diajukan/)).toBeTruthy();
  });

  it.each(["kadiv", "manager"])("%s only views and downloads, even if the server says otherwise", async (role) => {
    auth.role = role;
    api.listFiles.mockResolvedValue(listing({ canUpload: true, canDelete: true }));
    renderPanel();

    await screen.findByRole("list", { name: "Daftar dokumen pendukung" }, LOAD);
    expect(screen.queryByLabelText("Pilih dokumen pendukung untuk diunggah")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Hapus / })).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Unduh / })).toHaveLength(2);
    expect(screen.getByText(/Anda dapat melihat dan mengunduh dokumen/)).toBeTruthy();
  });

  it("hides upload when the server denies it, even for SDA on a draft", async () => {
    api.listFiles.mockResolvedValue(listing({ canUpload: false, canDelete: false }));
    renderPanel();

    await screen.findByRole("list", { name: "Daftar dokumen pendukung" }, LOAD);
    expect(screen.queryByLabelText("Pilih dokumen pendukung untuk diunggah")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Hapus / })).toBeNull();
  });

  it("uploads valid files with progress, rejects invalid ones before sending, then reloads the list", async () => {
    api.listFiles
      .mockResolvedValueOnce(listing({ files: [] }))
      .mockResolvedValue(listing({ files: [FILE_A, FILE_B] }));
    let finishFirst;
    api.uploadFile
      .mockImplementationOnce((_id, _file, { onUploadProgress }) => new Promise((resolve) => {
        onUploadProgress({ loaded: 45, total: 100 });
        finishFirst = resolve;
      }))
      .mockResolvedValueOnce({ data: { data: FILE_B } });
    renderPanel();
    await screen.findByText(/Belum ada dokumen pendukung/, {}, LOAD);

    select(
      makeFile("laporan kinerja.pdf"),
      makeFile("program.exe"),
      makeFile("besar.pdf", 5 * 1024 * 1024 + 1),
      makeFile("rekap.xlsx"),
    );

    expect(await screen.findByText(/Mengunggah laporan kinerja\.pdf \(1\/2\)\.\.\. 45%/, {}, LOAD)).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: /Progres unggah/ }).getAttribute("value")).toBe("45");
    finishFirst({ data: { data: FILE_A } });

    expect(await screen.findByText("2 dokumen berhasil diunggah dan tersimpan di server.", {}, LOAD)).toBeTruthy();
    expect(api.uploadFile).toHaveBeenCalledTimes(2);
    expect(api.uploadFile.mock.calls.map(([id, file]) => [id, file.name])).toEqual([[77, "laporan kinerja.pdf"], [77, "rekap.xlsx"]]);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toMatch(/program\.exe: Format harus PDF, JPG, JPEG, PNG, DOCX, atau XLSX\./);
    expect(alert.textContent).toMatch(/besar\.pdf: Ukuran melebihi 5 MB\./);
    expect(api.listFiles).toHaveBeenCalledTimes(2);
    expect(await screen.findByText(/\(2\/10\)/, {}, LOAD)).toBeTruthy();
  });

  it("never sends more than 10 files and locks the picker when full", async () => {
    const nine = Array.from({ length: 9 }, (_, index) => ({ ...FILE_B, id: index + 1, original_name: `f${index + 1}.pdf` }));
    api.listFiles.mockResolvedValueOnce(listing({ files: nine })).mockResolvedValue(listing({ files: [...nine, { ...FILE_B, id: 10, original_name: "f10.pdf" }] }));
    api.uploadFile.mockResolvedValue({ data: { data: {} } });
    renderPanel();
    await screen.findByText(/\(9\/10\)/, {}, LOAD);

    select(makeFile("ke-10.pdf"), makeFile("ke-11.pdf"));

    expect(await screen.findByText(/ke-11\.pdf: Melebihi batas 10 dokumen per asesmen\./, {}, LOAD)).toBeTruthy();
    expect(api.uploadFile).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/\(10\/10\)/, {}, LOAD)).toBeTruthy();
    expect(fileInput().disabled).toBe(true);
    expect(screen.getByText(/Batas 10 dokumen sudah tercapai/)).toBeTruthy();
  });

  it("shows the server's rejection reason when an upload fails", async () => {
    api.listFiles.mockResolvedValue(listing({ files: [] }));
    api.uploadFile.mockRejectedValue({
      response: { status: 422, data: { errors: { file: ["Isi dokumen tidak dikenali sebagai PDF, JPG, PNG, DOCX, atau XLSX."] } } },
    });
    renderPanel();
    await screen.findByText(/Belum ada dokumen pendukung/, {}, LOAD);

    select(makeFile("palsu.pdf"));

    const alert = await screen.findByRole("alert", {}, LOAD);
    expect(alert.textContent).toContain("Berkas belum berhasil diunggah. Periksa format dan ukuran berkas, lalu coba kembali.");
    expect(alert.textContent).toContain("palsu.pdf: Isi dokumen tidak dikenali sebagai PDF, JPG, PNG, DOCX, atau XLSX.");
    expect(screen.queryByText(/dokumen berhasil diunggah/)).toBeNull();
  });

  it("deletes only after confirmation, then reloads", async () => {
    api.listFiles.mockResolvedValueOnce(listing()).mockResolvedValue(listing({ files: [FILE_B] }));
    api.deleteFile.mockResolvedValue({ data: {} });
    renderPanel();
    await screen.findByRole("list", { name: "Daftar dokumen pendukung" }, LOAD);

    fireEvent.click(screen.getByRole("button", { name: "Hapus laporan kinerja.pdf" }));
    expect(screen.getByText(/Hapus dokumen ini\? Tidak dapat dibatalkan\./)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Batal" }));
    expect(api.deleteFile).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Hapus laporan kinerja.pdf" }));
    fireEvent.click(screen.getByRole("button", { name: "Ya, hapus" }));

    expect(await screen.findByText('Dokumen "laporan kinerja.pdf" berhasil dihapus.', {}, LOAD)).toBeTruthy();
    expect(api.deleteFile).toHaveBeenCalledWith(77, 1);
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1), LOAD);
  });

  it("downloads through the API as a file and reports a missing file clearly", async () => {
    api.listFiles.mockResolvedValue(listing());
    const createUrl = vi.fn(() => "blob:unduhan");
    const revokeUrl = vi.fn();
    vi.stubGlobal("URL", Object.assign(globalThis.URL, { createObjectURL: createUrl, revokeObjectURL: revokeUrl }));
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const blob = new Blob(["%PDF-1.4"], { type: "application/pdf" });
    api.downloadFile
      .mockResolvedValueOnce({ data: blob })
      .mockRejectedValueOnce({ response: { status: 404, data: new Blob([JSON.stringify({ message: "Berkas dokumen tidak ditemukan di penyimpanan server." })]) } });
    renderPanel();
    await screen.findByRole("list", { name: "Daftar dokumen pendukung" }, LOAD);

    fireEvent.click(screen.getByRole("button", { name: "Unduh laporan kinerja.pdf" }));
    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1), LOAD);
    expect(api.downloadFile).toHaveBeenCalledWith(77, 1);
    expect(createUrl).toHaveBeenCalledWith(blob);
    expect(clickSpy.mock.contexts[0].getAttribute("download")).toBe("laporan kinerja.pdf");

    fireEvent.click(screen.getByRole("button", { name: "Unduh rekap.xlsx" }));
    expect((await screen.findByRole("alert", {}, LOAD)).textContent).toBe("rekap.xlsx: Berkas dokumen tidak ditemukan di penyimpanan server.");

    clickSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it("previews only PDF/JPG/PNG in a new tab through the API, and does not offer it for other formats", async () => {
    api.listFiles.mockResolvedValue(listing());
    const createUrl = vi.fn(() => "blob:pratinjau");
    vi.stubGlobal("URL", Object.assign(globalThis.URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() }));
    const tab = { location: { href: "" }, close: vi.fn() };
    const openSpy = vi.spyOn(window, "open").mockReturnValue(tab);
    api.downloadFile.mockResolvedValue({ data: new Blob(["%PDF-1.4"], { type: "application/pdf" }) });
    renderPanel();
    await screen.findByRole("list", { name: "Daftar dokumen pendukung" }, LOAD);

    expect(screen.queryByRole("button", { name: "Lihat rekap.xlsx" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Lihat laporan kinerja.pdf" }));
    await waitFor(() => expect(tab.location.href).toBe("blob:pratinjau"), LOAD);
    expect(openSpy).toHaveBeenCalledWith("", "_blank");
    expect(api.downloadFile).toHaveBeenCalledWith(77, 1);
    expect(createUrl.mock.calls[0][0].type).toBe("application/pdf");

    openSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it("shows a load error with a retry", async () => {
    api.listFiles.mockRejectedValueOnce({ response: { status: 500 } }).mockResolvedValue(listing({ files: [] }));
    renderPanel();

    expect((await screen.findByRole("alert", {}, LOAD)).textContent).toMatch(/Terjadi kesalahan pada server/);
    fireEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(await screen.findByText(/Belum ada dokumen pendukung/, {}, LOAD)).toBeTruthy();
  });
});

describe.each(["sda", "kadiv", "manager"])("DetailAsesmen Bagian F untuk %s", (role) => {
  it("shows server documents and no local draft attachments", async () => {
    auth.role = role;
    api.getAssessment.mockResolvedValue({ data: { data: { id: 77, status: "REVIEW_KADIV", employee: { id: 5, name: "Siti" } } } });
    api.listFiles.mockResolvedValue(listing({ status: "REVIEW_KADIV" }));
    render(
      <MemoryRouter initialEntries={[{ pathname: "/detail", state: { assessmentId: 77 } }]}>
        <DetailAsesmen />
      </MemoryRouter>,
    );

    const panel = await screen.findByRole("region", { name: "Bukti / Dokumen Pendukung" }, LOAD);
    await within(panel).findByRole("list", { name: "Daftar dokumen pendukung" }, LOAD);
    expect(api.listFiles).toHaveBeenCalledWith(77);
    expect(within(panel).getAllByRole("button", { name: /^Unduh / })).toHaveLength(2);
    expect(within(panel).queryByRole("button", { name: /^Hapus / })).toBeNull();
    expect(within(panel).queryByLabelText("Pilih dokumen pendukung untuk diunggah")).toBeNull();
    expect(screen.queryByRole("button", { name: "Tambah item F" })).toBeNull();
    expect(screen.queryByLabelText("Pilih dokumen pendukung lokal")).toBeNull();
    expect(screen.queryByText(/Draft lokal/)).toBeNull();
  });
});

describe.each(["sda", "kadiv", "manager"])("DetailAsesmen hanya-baca (tanpa tambah/hapus) untuk %s", (role) => {
  it("tidak menampilkan tombol tambah item, hapus item, maupun hapus asesmen", async () => {
    auth.role = role;
    api.getAssessment.mockResolvedValue({ data: { data: { id: 77, status: "REVIEW_MANAGER", employee: { id: 5, name: "Siti" } } } });
    api.listFiles.mockResolvedValue(listing({ status: "REVIEW_MANAGER" }));
    render(
      <MemoryRouter initialEntries={[{ pathname: "/detail", state: { assessmentId: 77 } }]}>
        <DetailAsesmen />
      </MemoryRouter>,
    );
    await screen.findByRole("region", { name: "Bukti / Dokumen Pendukung" }, LOAD);

    expect(screen.queryAllByRole("button", { name: /^Tambah item / })).toHaveLength(0);
    expect(screen.queryAllByRole("button", { name: /^Hapus/ })).toHaveLength(0);
    expect(screen.queryByRole("columnheader", { name: "AKSI" })).toBeNull();
    expect(screen.queryByRole("note")).toBeNull();
  });
});


describe("DetailAsesmen hanya menampilkan bagian yang relevan", () => {
  it("tidak menampilkan psikotes, wawancara, atau kehadiran yang tidak pernah ditanyakan", async () => {
    auth.role = "sda";
    api.getAssessment.mockResolvedValue({ data: { data: { id: 78, status: "REVIEW_KADIV", employee: { id: 5, name: "Siti" } } } });
    api.listFiles.mockResolvedValue(listing({ status: "REVIEW_KADIV" }));
    render(
      <MemoryRouter initialEntries={[{ pathname: "/detail", state: { assessmentId: 78 } }]}>
        <DetailAsesmen />
      </MemoryRouter>,
    );
    await screen.findByRole("region", { name: "Bukti / Dokumen Pendukung" }, LOAD);

    expect(screen.queryByText(/Psikotes/i)).toBeNull();
    expect(screen.queryByText(/Kreaplin|DISC|AIK/)).toBeNull();
    expect(screen.queryByText(/Hasil Wawancara/i)).toBeNull();
  });

  it("menampilkan hasil tes hanya bila datanya memang tersimpan", async () => {
    auth.role = "sda";
    api.getAssessment.mockResolvedValue({ data: { data: {
      id: 79, status: "REVIEW_KADIV", employee: { id: 5, name: "Siti" },
      tests: { disc_result: "D", kreaplin_result: "Baik", aik_result: null, cognitive_result: null },
    } } });
    api.listFiles.mockResolvedValue(listing({ status: "REVIEW_KADIV" }));
    render(
      <MemoryRouter initialEntries={[{ pathname: "/detail", state: { assessmentId: 79 } }]}>
        <DetailAsesmen />
      </MemoryRouter>,
    );
    await screen.findByRole("region", { name: "Bukti / Dokumen Pendukung" }, LOAD);

    expect(await screen.findByText(/Psikotes/i)).toBeTruthy();
  });
});
