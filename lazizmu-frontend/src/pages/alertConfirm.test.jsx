import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

// Konfirmasi aksi penting memakai ConfirmDialog (bukan window.confirm) dan kegagalan
// ditampilkan sebagai Alert merah yang tidak hilang sendiri.

vi.hoisted(() => { globalThis.process.env.VITE_API_BASE_URL = "http://127.0.0.1:8011"; });
vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8011");

const api = vi.hoisted(() => ({ complete: vi.fn(), reload: vi.fn() }));
vi.mock("../services/api", async (importOriginal) => ({
  ...(await importOriginal()),
  approvalService: { complete: api.complete },
}));
vi.mock("../services/useApiList", () => ({
  default: () => ({
    data: [{ id: 7, assessmentCode: "ASM-7", nama: "Fitri", status: "DISETUJUI", tanggal: "2026-12-01", skor: "88" }],
    pagination: null, isLoading: false, error: "", reload: api.reload,
  }),
  normalizeAssessmentRecord: (x) => x,
}));
vi.mock("../pages/manager/SidebarManager", () => ({ default: () => null }));
vi.mock("../layouts/NavbarHeader", () => ({ default: () => null }));

const { default: RiwayatArsipManager } = await import("./manager/RiwayatArsipManager.jsx");

beforeEach(() => { vi.resetAllMocks(); api.reload.mockResolvedValue(undefined); });
afterEach(() => cleanup());

const open = () => render(<MemoryRouter><RiwayatArsipManager /></MemoryRouter>);

describe("Konfirmasi Tutup asesmen", () => {
  it("meminta konfirmasi dulu; Batal tidak menjalankan aksi", async () => {
    const confirmSpy = vi.spyOn(window, "confirm");
    open();
    fireEvent.click(screen.getByRole("button", { name: "Tutup asesmen" }));
    expect(await screen.findByText("Tutup asesmen ini?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Batal" }));
    expect(api.complete).not.toHaveBeenCalled();
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(screen.queryByText("Tutup asesmen ini?")).toBeNull();
  });

  it("konfirmasi menjalankan aksi sekali; kegagalan tampil sebagai Alert merah dan tetap ada", async () => {
    api.complete.mockRejectedValue({ response: { status: 422, data: { message: "Asesmen belum memenuhi syarat untuk ditutup." } } });
    open();
    fireEvent.click(screen.getByRole("button", { name: "Tutup asesmen" }));
    fireEvent.click(await screen.findByRole("button", { name: "Ya, tutup asesmen" }));
    await waitFor(() => expect(api.complete).toHaveBeenCalledTimes(1));
    const alert = await screen.findByRole("alert");
    expect(alert.className).toMatch(/app-alert--error/);
    expect(alert.textContent).toMatch(/Periksa kembali data yang diisi/);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(screen.getAllByRole("alert").length).toBe(1);
  });
});
