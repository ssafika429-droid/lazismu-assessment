import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { AuthContext } from "../auth/auth";

const api = vi.hoisted(() => ({
  employeeList: vi.fn(),
  employeeUpdate: vi.fn(),
  divisionList: vi.fn(),
  typeList: vi.fn(),
}));

vi.mock("../services/api", async (importOriginal) => {
  const original = await importOriginal();

  return {
    ...original,
    employeeService: {
      ...original.employeeService,
      list: api.employeeList,
      update: api.employeeUpdate,
    },
    divisionService: { list: api.divisionList },
    assessmentTypeService: { list: api.typeList },
  };
});

vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8011");

const { default: DataKaryawan } = await import("./sda/DataKaryawan.jsx");

const LOAD_TIMEOUT = { timeout: 5000 };

const legacyEmployee = {
  id: 41,
  employee_code: "EMP-41",
  name: "Siti Studi Lama",
  position: "Staf",
  division_id: 1,
  division: { id: 1, name: "Divisi Uji" },
  status: "Karyawan Studi",
  gender: "Perempuan",
  start_date: "2026-01-01",
};

const contractEmployee = {
  ...legacyEmployee,
  id: 42,
  employee_code: "EMP-42",
  name: "Budi Kontrak",
  status: "Karyawan Kontrak",
  gender: "Laki-laki",
};

const listResponse = (rows) => ({
  data: { data: rows, meta: { total: rows.length, current_page: 1, last_page: 1, per_page: 15, from: rows.length ? 1 : 0, to: rows.length } },
});

let lastLocation = null;
function LocationProbe() {
  lastLocation = useLocation();
  return null;
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/data-karyawan"]}>
      <AuthContext.Provider value={{ user: { role: "sda", name: "QA SDA" }, logout: vi.fn() }}>
        <Routes><Route path="*" element={<DataKaryawan />} /></Routes>
        <LocationProbe />
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

function optionLabels(select) {
  return within(select).getAllByRole("option").map((option) => option.textContent);
}

function expectSingleContractOption(select) {
  const labels = optionLabels(select);
  expect(labels.filter((label) => label === "Kandidat Promosi Manager")).toHaveLength(1);
  expect(labels.filter((label) => label === "Kandidat Promosi Kadiv")).toHaveLength(1);
  expect(labels.filter((label) => /kontrak/i.test(label))).toEqual(["Karyawan Kontrak"]);
  expect(labels.some((label) => /studi/i.test(label))).toBe(false);
  expect(new Set(labels).size).toBe(labels.length);
}

beforeEach(() => {
  vi.resetAllMocks();
  api.divisionList.mockResolvedValue({ data: { data: [{ id: 1, name: "Divisi Uji" }] } });
  // Default: PROMOSI_MANAGER belum terdaftar (sebelum migrasi).
  api.typeList.mockResolvedValue({ data: { data: [{ id: 3, code: "PROMOSI_KADIV", name: "Promosi Kadiv" }] } });
  api.employeeList.mockImplementation(async (params) => {
    if (params.status === "Karyawan Studi") return listResponse([legacyEmployee]);
    if (params.status === "Karyawan Kontrak") return listResponse([contractEmployee]);
    return listResponse([legacyEmployee, contractEmployee]);
  });
  api.employeeUpdate.mockResolvedValue({ data: { data: {} } });
});

afterEach(() => {
  cleanup();
});

const managerCandidate = {
  ...contractEmployee,
  id: 43,
  employee_code: "EMP-43",
  name: "Rina Calon Manager",
  status: "Kandidat Promosi Manager",
};

describe("Data Karyawan status options", () => {
  it("recognizes Kandidat Promosi Manager but does not offer an assessment that is not available yet", async () => {
    api.employeeList.mockResolvedValue(listResponse([managerCandidate]));
    renderPage();
    const [name] = await screen.findAllByText("Rina Calon Manager", {}, LOAD_TIMEOUT);

    const row = name.closest("tr");
    expect(within(row).getByText("Kandidat Promosi Manager")).toBeTruthy();
    const startButton = within(row).getByTitle("Jenis asesmen Promosi Manager belum tersedia di sistem");
    expect(startButton.disabled).toBe(true);
  });

  it("offers the Promosi Manager assessment once the type is registered and opens it with its own type", async () => {
    api.typeList.mockResolvedValue({ data: { data: [
      { id: 3, code: "PROMOSI_KADIV", name: "Promosi Kadiv" },
      { id: 4, code: "PROMOSI_MANAGER", name: "Promosi Manager" },
    ] } });
    api.employeeList.mockResolvedValue(listResponse([managerCandidate]));
    renderPage();
    const [name] = await screen.findAllByText("Rina Calon Manager", {}, LOAD_TIMEOUT);
    const row = name.closest("tr");
    const startButton = await within(row).findByTitle("Buat asesmen Promosi Manager", {}, LOAD_TIMEOUT);
    expect(startButton.disabled).toBe(false);
    fireEvent.click(startButton);
    expect(lastLocation.pathname).toBe("/penilaian");
    expect(lastLocation.state.assessmentType).toBe("PROMOSI_MANAGER");
  });

  it("shows one contract category in the filter and maps legacy data to it", async () => {
    renderPage();
    await screen.findAllByText("Siti Studi Lama", {}, LOAD_TIMEOUT);

    const filter = screen.getByDisplayValue("Semua Status");
    expectSingleContractOption(filter);

    expect(screen.queryAllByText("Karyawan Studi")).toHaveLength(0);
    expect(screen.getAllByText("Karyawan Kontrak").length).toBeGreaterThan(0);
  });

  it("filters Karyawan Kontrak including legacy Karyawan Studi records", async () => {
    renderPage();
    await screen.findAllByText("Siti Studi Lama", {}, LOAD_TIMEOUT);

    fireEvent.change(screen.getByDisplayValue("Semua Status"), { target: { value: "Karyawan Kontrak" } });

    await waitFor(() => {
      const statuses = api.employeeList.mock.calls.map(([params]) => params.status);
      expect(statuses).toContain("Karyawan Kontrak");
      expect(statuses).toContain("Karyawan Studi");
    });
    expect((await screen.findAllByText("Siti Studi Lama")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Budi Kontrak").length).toBeGreaterThan(0);
  });

  it("add and edit forms offer a single contract option and editing keeps the stored legacy status", async () => {
    renderPage();
    await screen.findAllByText("Siti Studi Lama", {}, LOAD_TIMEOUT);

    fireEvent.click(screen.getByRole("button", { name: /Tambah Karyawan/ }));
    const addStatus = (await screen.findAllByDisplayValue("Calon Karyawan"))
      .find((element) => element.tagName === "SELECT");
    expectSingleContractOption(addStatus);
    fireEvent.click(screen.getAllByRole("button", { name: /Batal/ }).at(-1));

    const legacyRow = screen.getAllByText("Siti Studi Lama")
      .map((element) => element.closest("tr"))
      .find(Boolean);
    fireEvent.click(within(legacyRow).getByTitle("Edit Data"));
    const editStatus = (await screen.findAllByDisplayValue("Karyawan Kontrak"))
      .find((element) => element.tagName === "SELECT");
    expectSingleContractOption(editStatus);

    fireEvent.click(screen.getByRole("button", { name: "Simpan Perubahan" }));

    await waitFor(() => {
      expect(api.employeeUpdate).toHaveBeenCalledTimes(1);
    });
    const [employeeId, payload] = api.employeeUpdate.mock.calls[0];
    expect(employeeId).toBe(41);
    expect(payload.status).toBe("Karyawan Studi");
  });
});
