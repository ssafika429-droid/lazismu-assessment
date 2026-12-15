import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

// Pemberitahuan global di halaman masuk: peringatan logout (kuning) dan pesan sukses (hijau)
// tampil sebagai Alert yang tidak hilang sendiri.

vi.hoisted(() => { globalThis.process.env.VITE_API_BASE_URL = "http://127.0.0.1:8011"; });
vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8011");
vi.mock("../auth/auth", async (importOriginal) => ({
  ...(await importOriginal()),
  useAuth: () => ({ user: null, login: vi.fn(), logout: vi.fn(), loading: false }),
}));

const { default: Home } = await import("./Home.jsx");
afterEach(() => cleanup());

const renderWith = (state) => render(
  <MemoryRouter initialEntries={[{ pathname: "/login", state }]}><Home /></MemoryRouter>,
);

describe("Pemberitahuan di halaman masuk", () => {
  it("peringatan logout tampil sebagai Alert kuning (role alert) dan tetap ada", async () => {
    renderWith({ warning: "Sesi lokal dihapus, tetapi server gagal memproses logout." });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/server gagal memproses logout/);
    expect(alert.className).toMatch(/app-alert--warning/);
  });

  it("pesan sukses tampil sebagai Alert hijau (role status)", async () => {
    renderWith({ message: "Password berhasil diubah. Silakan masuk kembali." });
    const status = await screen.findByText(/Password berhasil diubah/);
    expect(status.closest(".app-alert").className).toMatch(/app-alert--success/);
  });
});
