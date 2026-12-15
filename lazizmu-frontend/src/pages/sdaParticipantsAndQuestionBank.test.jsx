import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation } from "react-router-dom";
import { AuthContext } from "../auth/auth";

const api = vi.hoisted(() => ({
  participantList: vi.fn(),
  listTypes: vi.fn(),
  listIndicators: vi.fn(),
  listQuestions: vi.fn(),
  listVersions: vi.fn(),
  listConfigurations: vi.fn(),
  getConfiguration: vi.fn(),
  addConfigurationItem: vi.fn(),
  removeConfigurationItem: vi.fn(),
  archiveQuestion: vi.fn(),
}));

vi.mock("../services/api", async (importOriginal) => {
  const original = await importOriginal();

  return {
    ...original,
    assessmentParticipantService: { list: api.participantList },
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
      archiveQuestion: api.archiveQuestion,
    },
  };
});

vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8011");

const { default: AutoParticipantsPanel } = await import("../components/AutoParticipantsPanel.jsx");

let lastLocation = null;
function LocationProbe() {
  lastLocation = useLocation();
  return <output data-testid="location">{lastLocation.pathname}</output>;
}

function renderWithRouter(ui, initialEntry = "/") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthContext.Provider value={{ user: { role: "sda", name: "QA SDA" }, logout: vi.fn() }}>
        {ui}
        <LocationProbe />
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

const participantResponse = (items, summary) => ({
  data: {
    data: items,
    meta: { current_page: 1, last_page: 1, total: items.length },
    summary,
  },
});

beforeEach(() => {
  vi.resetAllMocks();
  lastLocation = null;
});

afterEach(() => {
  cleanup();
});

describe("AutoParticipantsPanel", () => {
  it("lists eligible employees automatically and starts an assessment with the right type", async () => {
    api.participantList.mockResolvedValue(participantResponse([
      {
        employee: { id: 7, name: "Ahmad Kontrak", employee_code: "EMP-7", status: "Karyawan Kontrak", position: "Staf" },
        state: "not_started",
        assessment_count: 0,
        current_assessment: null,
      },
    ], { total: 3, not_started: 1, in_progress: 1, finished: 1 }));

    renderWithRouter(<AutoParticipantsPanel assessmentTypeCode="STUDI_KONTRAK" />, "/karyawan-kontrak");

    expect(await screen.findByText("Ahmad Kontrak")).toBeTruthy();
    expect(api.participantList).toHaveBeenCalledWith(expect.objectContaining({
      assessment_type: "STUDI_KONTRAK",
      state: "not_started",
    }));
    const scopeNote = screen.getByText(/otomatis/, { selector: "p" });
    expect(within(scopeNote).getByText("Karyawan Kontrak")).toBeTruthy();
    expect(scopeNote.textContent).not.toMatch(/Karyawan Studi/);
    expect(screen.getByRole("button", { name: "Selesai (1)" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Mulai penilaian Ahmad Kontrak" }));

    await waitFor(() => {
      expect(screen.getByTestId("location").textContent).toBe("/penilaian");
    });
    expect(lastLocation.state).toMatchObject({
      assessmentType: "STUDI_KONTRAK",
      from: "/karyawan-kontrak",
      amil: { employee_id: 7 },
    });
  });

  it("filters by participant state and opens an existing assessment instead of creating a new one", async () => {
    api.participantList.mockResolvedValue(participantResponse([], { total: 1, not_started: 0, in_progress: 0, finished: 1 }));

    renderWithRouter(<AutoParticipantsPanel assessmentTypeCode="REKRUTMEN" />, "/rekrutmen");

    expect(await screen.findByText("Semua peserta dalam cakupan ini sudah memiliki asesmen.")).toBeTruthy();

    api.participantList.mockResolvedValue(participantResponse([
      {
        employee: { id: 3, name: "Calon Selesai", status: "Calon Karyawan" },
        state: "finished",
        assessment_count: 1,
        current_assessment: { id: 55, assessment_code: "ASM-2026-0055", status: "SELESAI" },
      },
    ], { total: 1, not_started: 0, in_progress: 0, finished: 1 }));
    fireEvent.click(screen.getByRole("button", { name: "Selesai (1)" }));

    expect(await screen.findByText("Calon Selesai")).toBeTruthy();
    expect(api.participantList).toHaveBeenLastCalledWith(expect.objectContaining({
      assessment_type: "REKRUTMEN",
      state: "finished",
    }));
    expect(screen.queryByRole("button", { name: "Mulai penilaian Calon Selesai" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Lihat asesmen Calon Selesai" }));
    await waitFor(() => {
      expect(screen.getByTestId("location").textContent).toBe("/detail-asesmen");
    });
    expect(lastLocation.state).toMatchObject({ assessmentId: 55, menu: "rekrutmen" });
  });

  it("lists Promosi Manager candidates without a start button while the assessment type is unavailable", async () => {
    api.participantList.mockResolvedValue({
      data: {
        ...participantResponse([
          {
            employee: { id: 9, name: "Rina Calon Manager", status: "Kandidat Promosi Manager" },
            state: "not_started",
            assessment_count: 0,
            current_assessment: null,
          },
        ], { total: 1, not_started: 1, in_progress: 0, finished: 0 }).data,
        scope: { assessment_available: false },
      },
    });

    renderWithRouter(<AutoParticipantsPanel assessmentTypeCode="PROMOSI_MANAGER" />, "/promosi-manager");

    expect(await screen.findByText("Rina Calon Manager")).toBeTruthy();
    expect(api.participantList).toHaveBeenCalledWith(expect.objectContaining({ assessment_type: "PROMOSI_MANAGER" }));
    expect(screen.getByRole("note").textContent).toMatch(/Promosi Manager belum tersedia/);
    expect(screen.queryByRole("button", { name: "Mulai penilaian Rina Calon Manager" })).toBeNull();
  });

  it("shows an error message when the participant list cannot be loaded", async () => {
    api.participantList.mockRejectedValue(new Error("network"));

    renderWithRouter(<AutoParticipantsPanel assessmentTypeCode="PROMOSI_KADIV" />);

    expect(await screen.findByRole("alert")).toBeTruthy();
  });
});

// Tes editor konfigurasi soal dipindahkan ke kelolaAsesmen.test.jsx karena editor
// sekarang menjadi halaman tersendiri "Susun Soal Asesmen" (/susun-soal).
