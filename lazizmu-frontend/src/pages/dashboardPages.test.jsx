import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation } from "react-router-dom";
import { AuthContext } from "../auth/auth";

const api = vi.hoisted(() => ({
  assessmentList: vi.fn(),
  assessmentSummary: vi.fn(),
  employeeCount: vi.fn(),
  managerSummary: vi.fn(),
  reportList: vi.fn(),
  reportListAll: vi.fn(),
  downloadReportWorkbook: vi.fn(),
  kadivReview: vi.fn(),
  requestRevision: vi.fn(),
  approve: vi.fn(),
  reject: vi.fn(),
  participantList: vi.fn(),
}));

vi.mock("../services/api", async (importOriginal) => {
  const original = await importOriginal();

  return {
    ...original,
    assessmentService: {
      ...original.assessmentService,
      list: api.assessmentList,
      summary: api.assessmentSummary,
    },
    employeeService: {
      ...original.employeeService,
      count: api.employeeCount,
    },
    assessmentParticipantService: {
      ...original.assessmentParticipantService,
      list: api.participantList,
    },
    managerDashboardService: {
      ...original.managerDashboardService,
      summary: api.managerSummary,
    },
    reportService: {
      ...original.reportService,
      list: api.reportList,
      listAll: api.reportListAll,
    },
    approvalService: {
      ...original.approvalService,
      kadivReview: api.kadivReview,
      requestRevision: api.requestRevision,
      approve: api.approve,
      reject: api.reject,
    },
  };
});

vi.mock("../services/reportExport", () => ({
  downloadReportWorkbook: api.downloadReportWorkbook,
}));

vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8011");

const { default: DashboardSda } = await import("./sda/Dashboard.jsx");
const { default: DashboardKadiv } = await import("./kadiv/DashboardKadiv.jsx");
const { default: DashboardManager } = await import("./manager/DashboardManager.jsx");
const { default: LaporanAsesmen } = await import("./sda/LaporanAsesmen.jsx");
const { default: LaporanDivisi } = await import("./kadiv/LaporanDivisi.jsx");
const { default: LaporanEksekutifManager } = await import("./manager/LaporanEksekutifManager.jsx");

const listResponse = (rows = [], total = rows.length) => ({
  data: {
    data: rows,
    meta: {
      total,
      current_page: 1,
      last_page: 1,
      per_page: 15,
    },
  },
});

const managerSummaryResponse = (totalAssessments = 0) => ({
  data: {
    data: {
      total_assessments: totalAssessments,
      waiting_manager_approval: 0,
      promotion_assessments: 0,
      completed_decisions: 0,
    },
  },
});

const pending = () => new Promise(() => {});

function deferred() {
  let resolve;
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

function Location() {
  const { pathname } = useLocation();
  return <output data-testid="location">{pathname}</output>;
}

function renderDashboard(Component, role, initialPath) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthContext.Provider value={{ user: { role, name: "Test User" }, logout: vi.fn() }}>
        <Component />
        <Location />
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

function summaryResponse(total = 0, byStatus = {}, byType = {}) {
  return { data: { data: { total, by_status: byStatus, by_type: byType } } };
}

function reportRecord(id, status) {
  return {
    id,
    assessment_code: `ASM-${id}`,
    status,
    employee: {
      name: `Pegawai ${id}`,
      employee_code: `EMP-${id}`,
      position: "Amil",
      division: { name: "Divisi Uji" },
    },
    assessment_type: { code: "REKRUTMEN", name: "Rekrutmen" },
    average_score: "8.50",
    score_percentage: "85.00",
    attendance_percentage: "95.00",
    final_result: "Memenuhi",
    kadiv_review: { action: "APPROVE" },
    manager_review: { action: status === "DITOLAK" ? "REJECT" : "APPROVE" },
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  api.assessmentList.mockResolvedValue(listResponse());
  api.assessmentSummary.mockResolvedValue(summaryResponse());
  api.employeeCount.mockResolvedValue({ data: { data: { total: 0 } } });
  api.managerSummary.mockResolvedValue(managerSummaryResponse());
  api.reportList.mockResolvedValue(listResponse());
  api.reportListAll.mockResolvedValue([]);
  api.downloadReportWorkbook.mockResolvedValue(undefined);
  api.kadivReview.mockResolvedValue({});
  api.requestRevision.mockResolvedValue({});
  api.approve.mockResolvedValue({});
  api.reject.mockResolvedValue({});
  api.participantList.mockResolvedValue({
    data: { data: [], meta: { total: 0 }, summary: { total: 0, not_started: 0, in_progress: 0, finished: 0 } },
  });
});

afterEach(() => {
  cleanup();
});

const dashboards = [
  {
    name: "SDA",
    Component: DashboardSda,
    role: "sda",
    path: "/dashboard-sda",
    loadingText: "Memuat dashboard...",
    emptyText: "Belum ada data asesmen.",
    menuText: "Data Karyawan / Calon",
    destination: "/data-karyawan",
  },
  {
    name: "Kadiv",
    Component: DashboardKadiv,
    role: "kadiv",
    path: "/kadiv/dashboard",
    loadingText: "Memuat asesmen...",
    emptyText: "Tidak ada asesmen yang perlu direview.",
    menuText: "Review Penilaian",
    destination: "/kadiv/review",
  },
  {
    name: "Manager",
    Component: DashboardManager,
    role: "manager",
    path: "/manager/dashboard",
    loadingText: "Memuat antrean persetujuan...",
    emptyText: "Tidak ada asesmen yang menunggu persetujuan Manager.",
    menuText: "Review & Approval",
    destination: "/manager/review-approval",
  },
];

describe.each(dashboards)("$name dashboard", ({
  Component,
  role,
  path,
  loadingText,
  emptyText,
  menuText,
  destination,
}) => {
  it("shows a loading state while its API requests are pending", () => {
    api.assessmentList.mockImplementation(pending);
    api.employeeCount.mockImplementation(pending);
    api.managerSummary.mockImplementation(pending);
    api.reportList.mockImplementation(pending);

    renderDashboard(Component, role, path);

    expect(screen.getByText(loadingText)).toBeTruthy();
  });

  it("shows the empty state returned by the existing list contract", async () => {
    renderDashboard(Component, role, path);

    expect(await screen.findByText(emptyText)).toBeTruthy();
  });

  it("surfaces API failures", async () => {
    api.assessmentList.mockRejectedValue(new Error("request failed"));
    api.employeeCount.mockRejectedValue(new Error("request failed"));
    api.managerSummary.mockRejectedValue(new Error("request failed"));
    api.reportList.mockRejectedValue(new Error("request failed"));

    renderDashboard(Component, role, path);

    await waitFor(() => {
      expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
    });
  });

  it("uses a semantic sidebar control to navigate to its route", async () => {
    renderDashboard(Component, role, path);
    const menuButton = await screen.findByRole("button", { name: menuText });

    expect(menuButton.tabIndex).toBe(0);
    fireEvent.click(menuButton);

    await waitFor(() => {
      expect(screen.getByTestId("location").textContent).toBe(destination);
    });
  });
});

it("preserves distinct rejected and completed statuses in Manager reports", async () => {
  api.reportList.mockResolvedValue(listResponse([
    reportRecord(51, "DITOLAK"),
    reportRecord(52, "PERLU_REVISI"),
    reportRecord(53, "DISETUJUI"),
    reportRecord(54, "SELESAI"),
  ], 4));

  renderDashboard(LaporanEksekutifManager, "manager", "/manager/laporan");

  expect(await screen.findByText("● Ditolak")).toBeTruthy();
  expect(screen.getByText("● Perlu Revisi")).toBeTruthy();
  expect(screen.getByText("● Disetujui")).toBeTruthy();
  expect(screen.getByText("● Selesai")).toBeTruthy();
});

it("shows the SDA mobile empty state when the report list is empty", async () => {
  renderDashboard(LaporanAsesmen, "sda", "/laporan");

  await waitFor(() => {
    expect(
      document.querySelector(".report-mobile-cards [role='status']")?.textContent,
    ).toBe("Tidak ada laporan asesmen untuk filter yang dipilih.");
  });
});

it("separates the weighted percentage from raw total and average in the Kadiv XLSX export", async () => {
  const record = reportRecord(53, "REVIEW_KADIV");
  api.reportList.mockResolvedValue(listResponse([record], 1));
  api.reportListAll.mockResolvedValue([record]);

  renderDashboard(LaporanDivisi, "kadiv", "/kadiv/laporan");
  expect(await screen.findByRole("columnheader", { name: "SKOR RESMI" })).toBeTruthy();
  expect(screen.getAllByText("85.00%").length).toBeGreaterThan(0);
  fireEvent.click(await screen.findByRole("button", { name: /Export Laporan ke Excel/ }));

  await waitFor(() => {
    expect(api.downloadReportWorkbook).toHaveBeenCalled();
  });

  const [, headers, rows] = api.downloadReportWorkbook.mock.calls[0];
  const percentageColumn = headers.indexOf("Skor Resmi (%)");
  const totalColumn = headers.indexOf("Total Mentah");
  const averageColumn = headers.indexOf("Rata-rata Pendukung");

  expect([percentageColumn, totalColumn, averageColumn].every((index) => index > -1)).toBe(true);
  expect(new Set([percentageColumn, totalColumn, averageColumn]).size).toBe(3);
  expect(rows[0][percentageColumn]).toBe(85);
  expect(rows[0][averageColumn]).toBe(8.5);
});

it("shows the Kadiv summary loading state again after a review", async () => {
  let queueRequests = 0;
  const summaryRequests = [];
  const assessment = {
    id: 31,
    status: "REVIEW_KADIV",
    employee: { name: "Test Amil", employee_code: "TEST-31" },
  };

  api.assessmentList.mockImplementation(() => {
    queueRequests += 1;
    return Promise.resolve(listResponse(queueRequests === 1 ? [assessment] : []));
  });
  api.assessmentSummary.mockImplementation(() => {
    const request = deferred();
    summaryRequests.push(request);
    return request.promise;
  });

  renderDashboard(DashboardKadiv, "kadiv", "/kadiv/dashboard");

  fireEvent.click(await screen.findByRole("button", { name: "Lihat Review →" }));
  fireEvent.change(
    screen.getByPlaceholderText(/Berikan analisis kelayakan/),
    { target: { value: "Review sudah dilakukan." } },
  );
  fireEvent.click(screen.getByRole("button", { name: /Lanjutkan ke Manager/ }));

  await waitFor(() => {
    const total = screen.getByText("LAPORAN MASUK").parentElement.querySelector("h3");
    expect(total.textContent).toBe("…");
    expect(api.kadivReview).toHaveBeenCalledWith(31, {
      comments: "Review sudah dilakukan.",
      notes: null,
      action: "APPROVE",
    });
    expect(queueRequests).toBe(2);
    // Satu permintaan ringkasan awal + satu setelah review (bukan lagi 8 permintaan hitung).
    expect(summaryRequests).toHaveLength(2);
  });

  await act(async () => {
    summaryRequests[1].resolve(summaryResponse(5, { REVIEW_KADIV: 1 }));
    await summaryRequests[1].promise;
  });

  const total = screen.getByText("LAPORAN MASUK").parentElement.querySelector("h3");
  await waitFor(() => expect(total.textContent).toBe("5"));

  // Respons lama yang terlambat tidak boleh menimpa hasil terbaru.
  await act(async () => {
    summaryRequests[0].resolve(summaryResponse(1));
    await summaryRequests[0].promise;
  });

  expect(total.textContent).toBe("5");
});

it("shows the Manager summary loading state again after approval", async () => {
  let queueRequests = 0;
  const initialSummary = deferred();
  const refreshedSummary = deferred();
  const assessment = {
    id: 42,
    status: "REVIEW_MANAGER",
    employee: { name: "Test Amil", employee_code: "TEST-42" },
    assessment_type: { name: "Asesmen" },
    kadiv_review: { action: "APPROVE", comments: "Siap diputuskan." },
  };

  api.reportList.mockImplementation(() => {
    queueRequests += 1;
    return Promise.resolve(listResponse(queueRequests === 1 ? [assessment] : []));
  });
  api.managerSummary
    .mockReturnValueOnce(initialSummary.promise)
    .mockReturnValueOnce(refreshedSummary.promise);

  renderDashboard(DashboardManager, "manager", "/manager/dashboard");

  fireEvent.click(await screen.findByRole("button", { name: "Buka Approval →" }));
  fireEvent.change(
    screen.getByPlaceholderText(/Instruksi penertiban SK/),
    { target: { value: "Disetujui untuk demonstrasi." } },
  );
  fireEvent.click(screen.getByRole("button", { name: /Kirim Keputusan Akhir/ }));

  await waitFor(() => {
    expect(screen.getByText("Memuat statistik dashboard...")).toBeTruthy();
    expect(api.approve).toHaveBeenCalledWith(42, {
      comments: "Disetujui untuk demonstrasi.",
    });
    expect(queueRequests).toBe(2);
    expect(api.managerSummary).toHaveBeenCalledTimes(2);
  });

  const total = screen.getByText("Laporan Masuk").closest(".manager-dashboard-stat").querySelector("h3");
  await act(async () => {
    refreshedSummary.resolve(managerSummaryResponse(5));
    await refreshedSummary.promise;
  });
  await waitFor(() => expect(total.textContent).toBe("5"));

  await act(async () => {
    initialSummary.resolve(managerSummaryResponse(1));
    await initialSummary.promise;
  });

  expect(total.textContent).toBe("5");
});

it("keeps Manager decisions accessible and submits the selected revision", async () => {
  const assessment = {
    id: 43,
    status: "REVIEW_MANAGER",
    employee: { name: "Test Amil", employee_code: "TEST-43" },
    assessment_type: { name: "Asesmen" },
    kadiv_review: { action: "APPROVE", comments: "Siap diputuskan." },
  };
  api.reportList.mockResolvedValue(listResponse([assessment]));

  renderDashboard(DashboardManager, "manager", "/manager/dashboard");
  fireEvent.click(await screen.findByRole("button", { name: "Buka Approval →" }));

  const decisionGroup = screen.getByRole("group", { name: /KEPUTUSAN AKHIR MANAGER/i });
  const revisionOption = screen.getByRole("radio", { name: /Perlu Revisi/ });

  expect(decisionGroup).toBeTruthy();
  expect(screen.getAllByRole("radio")).toHaveLength(3);
  expect(revisionOption.tabIndex).toBe(0);
  revisionOption.focus();
  expect(document.activeElement).toBe(revisionOption);

  fireEvent.click(revisionOption);
  fireEvent.change(
    screen.getByPlaceholderText(/Instruksi penertiban SK/),
    { target: { value: "Mohon lengkapi bukti pendukung." } },
  );
  fireEvent.click(screen.getByRole("button", { name: /Kirim Keputusan Akhir/ }));

  await waitFor(() => {
    expect(api.requestRevision).toHaveBeenCalledWith(43, {
      comments: "Mohon lengkapi bukti pendukung.",
    });
  });
});
