import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { AuthContext } from "../auth/auth";

// Kelola Akun: identitas dipilih dari data karyawan, konfirmasi sebelum tindakan,
// password sementara hanya tampil sekali, dan akun dengan password sementara dipaksa ganti password.

const api = vi.hoisted(() => ({
  list: vi.fn(),
  searchEmployees: vi.fn(),
  create: vi.fn(),
  link: vi.fn(),
  unlink: vi.fn(),
  updateRole: vi.fn(),
  resetAccess: vi.fn(),
  deactivate: vi.fn(),
  activate: vi.fn(),
  changePassword: vi.fn(),
}));

vi.mock("../services/api", async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    accountService: {
      list: api.list,
      searchEmployees: api.searchEmployees,
      create: api.create,
      link: api.link,
      unlink: api.unlink,
      updateRole: api.updateRole,
      resetAccess: api.resetAccess,
      deactivate: api.deactivate,
      activate: api.activate,
    },
    authService: { ...original.authService, changePassword: api.changePassword },
  };
});

vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8011");

const { default: ProtectedRoute } = await import("../components/ProtectedRoute.jsx");
const { default: KelolaAkun } = await import("./sda/KelolaAkun.jsx");
const { default: GantiPassword } = await import("./auth/GantiPassword.jsx");

const account = (overrides = {}) => ({
  id: 10,
  username: "manajer1",
  name: "Manajer Satu",
  email: null,
  is_active: true,
  must_change_password: false,
  last_login_at: null,
  role: { name: "manager", display_name: "Manager" },
  division: null,
  employee: null,
  ...overrides,
});

const employee = (overrides = {}) => ({
  id: 7,
  employee_code: "EMP-007",
  name: "Gita Lestari",
  position: "Staf SDM",
  status: "Karyawan Tetap",
  division: { id: 1, name: "SDM" },
  account: null,
  ...overrides,
});

const LocationProbe = () => <output data-testid="path">{useLocation().pathname}</output>;

function renderPage(ui, { user = { id: 1, role: "sda", name: "SDA Utama" }, entry = "/kelola-akun", refreshSession = vi.fn() } = {}) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <AuthContext.Provider value={{ user, status: "authenticated", logout: vi.fn(), refreshSession }}>
        {ui}
        <LocationProbe />
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

const respond = (data, meta) => Promise.resolve({ data: { data, meta: meta ?? { current_page: 1, last_page: 1, per_page: 15, total: data.length } } });

beforeEach(() => {
  window.scrollTo = vi.fn();
  api.list.mockResolvedValue({ data: { data: [account(), account({ id: 1, username: "sda1", name: "SDA Utama", role: { name: "sda", display_name: "SDA" } })], meta: { current_page: 1, last_page: 1, per_page: 15, total: 2 } } });
  api.searchEmployees.mockImplementation(() => respond([employee()]));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const findRow = async (username) => within(await screen.findByTestId(`akun-${username}`));

describe("Kelola Akun", () => {
  it("lists accounts and marks accounts that are not linked to an employee", async () => {
    renderPage(<KelolaAkun />);
    const row = await findRow("manajer1");
    expect(row.getByText("Belum tertaut")).toBeTruthy();
    expect(row.getByText("Aktif")).toBeTruthy();
    expect(row.getByRole("button", { name: "Tautkan karyawan" })).toBeTruthy();
  });

  it("creates an account only after confirming name and code, and shows the temporary password once", async () => {
    api.create.mockResolvedValue({ data: { message: "Akun berhasil dibuat.", data: account({ id: 20, username: "EMP-007", name: "Gita Lestari" }), temporary_password: "Rahasia-Sekali-77!", email_copied: true } });
    renderPage(<KelolaAkun />);

    fireEvent.change(screen.getByLabelText("Cari karyawan (kode atau nama)"), { target: { value: "gita" } });
    fireEvent.click(screen.getByRole("button", { name: "Cari karyawan" }));
    expect(await screen.findByText("Gita Lestari")).toBeTruthy();
    expect(api.searchEmployees).toHaveBeenCalledWith({ search: "gita", per_page: 10 });

    const createButton = screen.getByRole("button", { name: "Buat akun untuk Gita Lestari" });
    expect(createButton.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Peran akun Gita Lestari"), { target: { value: "kadiv" } });
    fireEvent.click(createButton);

    const dialog = await screen.findByRole("dialog", { name: "Buat akun" });
    expect(dialog.textContent).toContain("Gita Lestari");
    expect(dialog.textContent).toContain("EMP-007");
    expect(dialog.textContent).toContain("Kadiv");
    expect(api.create).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Buat akun" }));
    await waitFor(() => expect(api.create).toHaveBeenCalledWith({ employee_id: 7, role: "kadiv" }));

    const secret = await screen.findByRole("dialog", { name: "Password sementara" });
    expect(within(secret).getByTestId("temporary-password").textContent).toBe("Rahasia-Sekali-77!");
    fireEvent.click(within(secret).getByRole("button", { name: "Sudah dicatat, tutup" }));
    expect(screen.queryByText("Rahasia-Sekali-77!")).toBeNull();
  });

  it("does not offer to create a second account for an employee who already has one", async () => {
    api.searchEmployees.mockImplementation(() => respond([employee({ account: { id: 3, username: "EMP-007", is_active: true, role: "Manager" } })]));
    renderPage(<KelolaAkun />);

    fireEvent.change(screen.getByLabelText("Cari karyawan (kode atau nama)"), { target: { value: "EMP-007" } });
    fireEvent.click(screen.getByRole("button", { name: "Cari karyawan" }));

    expect(await screen.findByText("Sudah punya akun: EMP-007")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Buat akun untuk/ })).toBeNull();
  });

  it("shows a server conflict message and no password when creation is rejected", async () => {
    api.create.mockRejectedValue({ response: { status: 409, data: { message: "Karyawan ini sudah memiliki akun (EMP-007). Satu karyawan hanya boleh memiliki satu akun." } } });
    renderPage(<KelolaAkun />);

    fireEvent.click(screen.getByRole("button", { name: "Cari karyawan" }));
    await screen.findByText("Gita Lestari");
    fireEvent.change(screen.getByLabelText("Peran akun Gita Lestari"), { target: { value: "manager" } });
    fireEvent.click(screen.getByRole("button", { name: "Buat akun untuk Gita Lestari" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "Buat akun" })).getByRole("button", { name: "Buat akun" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Satu karyawan hanya boleh memiliki satu akun");
    expect(screen.queryByRole("dialog", { name: "Password sementara" })).toBeNull();
  });

  it("links a legacy account only after the SDA picks the employee and confirms name and code", async () => {
    api.link.mockResolvedValue({ data: { message: "Akun berhasil ditautkan ke data karyawan.", data: account({ employee: { id: 7, employee_code: "EMP-007", name: "Gita Lestari" } }) } });
    renderPage(<KelolaAkun />);

    fireEvent.click((await findRow("manajer1")).getByRole("button", { name: "Tautkan karyawan" }));
    expect(api.searchEmployees).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Cari karyawan (kode atau nama)"), { target: { value: "gita" } });
    fireEvent.click(screen.getByRole("button", { name: "Cari karyawan" }));
    fireEvent.click(await screen.findByRole("button", { name: "Pilih Gita Lestari untuk ditautkan" }));

    const dialog = await screen.findByRole("dialog", { name: "Tautkan akun ke karyawan" });
    expect(dialog.textContent).toContain("manajer1");
    expect(dialog.textContent).toContain("Gita Lestari");
    expect(dialog.textContent).toContain("EMP-007");
    expect(api.link).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Tautkan" }));
    await waitFor(() => expect(api.link).toHaveBeenCalledWith(10, { employee_id: 7 }));
  });

  it("does nothing when a confirmation is cancelled", async () => {
    renderPage(<KelolaAkun />);

    fireEvent.click((await findRow("manajer1")).getByRole("button", { name: "Nonaktifkan" }));
    const dialog = await screen.findByRole("dialog", { name: "Nonaktifkan akun" });
    expect(dialog.textContent).toContain("Riwayat asesmen tetap tersimpan");
    fireEvent.click(within(dialog).getByRole("button", { name: "Batal" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api.deactivate).not.toHaveBeenCalled();
  });

  it("deactivates, resets access (new one-time password), and changes role after confirmation", async () => {
    api.deactivate.mockResolvedValue({ data: { message: "Akun dinonaktifkan. Riwayat asesmen tetap tersimpan.", data: account({ is_active: false }) } });
    api.resetAccess.mockResolvedValue({ data: { message: "Akses direset.", data: account({ must_change_password: true }), temporary_password: "Baru-Reset-55!" } });
    api.updateRole.mockResolvedValue({ data: { message: "Peran akun diperbarui.", data: account({ role: { name: "kadiv", display_name: "Kadiv" } }) } });
    renderPage(<KelolaAkun />);

    const row = await findRow("manajer1");
    fireEvent.change(row.getByLabelText("Ubah peran manajer1"), { target: { value: "kadiv" } });
    fireEvent.click(within(await screen.findByRole("dialog", { name: "Ubah peran" })).getByRole("button", { name: "Ubah peran" }));
    await waitFor(() => expect(api.updateRole).toHaveBeenCalledWith(10, { role: "kadiv" }));

    fireEvent.click(row.getByRole("button", { name: "Reset akses" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "Reset akses" })).getByRole("button", { name: "Reset akses" }));
    await waitFor(() => expect(api.resetAccess).toHaveBeenCalledWith(10));
    expect((await screen.findByTestId("temporary-password")).textContent).toBe("Baru-Reset-55!");
    fireEvent.click(screen.getByRole("button", { name: "Sudah dicatat, tutup" }));

    fireEvent.click(row.getByRole("button", { name: "Nonaktifkan" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "Nonaktifkan akun" })).getByRole("button", { name: "Nonaktifkan" }));
    await waitFor(() => expect(api.deactivate).toHaveBeenCalledWith(10));
  });

  it("does not let an SDA reset, deactivate, or change the role of their own account", async () => {
    renderPage(<KelolaAkun />);
    const row = await findRow("sda1");

    expect(row.getByRole("button", { name: "Reset akses" }).disabled).toBe(true);
    expect(row.getByRole("button", { name: "Nonaktifkan" }).disabled).toBe(true);
    expect(row.getByLabelText("Ubah peran sda1").disabled).toBe(true);
  });

  it("filters the list through the server", async () => {
    renderPage(<KelolaAkun />);
    await findRow("manajer1");

    fireEvent.change(screen.getByLabelText("Filter peran"), { target: { value: "kadiv" } });
    fireEvent.change(screen.getByLabelText("Filter penautan"), { target: { value: "no" } });
    fireEvent.click(screen.getByRole("button", { name: "Terapkan" }));

    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith({ page: 1, per_page: 15, role: "kadiv", linked: "no" }));
  });
});

describe("Password sementara wajib diganti", () => {
  const routes = (
    <Routes>
      <Route path="/ganti-password" element={<ProtectedRoute><GantiPassword /></ProtectedRoute>} />
      <Route path="/dashboard" element={<ProtectedRoute allowedRoles={["sda"]}><p>Dashboard SDA</p></ProtectedRoute>} />
      <Route path="/kelola-akun" element={<ProtectedRoute allowedRoles={["sda"]}><p>Kelola Akun Isi</p></ProtectedRoute>} />
    </Routes>
  );

  it("redirects an account with a temporary password away from every other page", async () => {
    renderPage(routes, { user: { id: 5, role: "manager", must_change_password: true }, entry: "/kelola-akun" });
    expect(await screen.findByRole("heading", { name: "Ganti password" })).toBeTruthy();
    expect(screen.getByTestId("path").textContent).toBe("/ganti-password");
    expect(screen.queryByText("Kelola Akun Isi")).toBeNull();
  });

  it("lets a normal account open pages without being redirected", async () => {
    renderPage(routes, { user: { id: 1, role: "sda", must_change_password: false }, entry: "/dashboard" });
    expect(await screen.findByText("Dashboard SDA")).toBeTruthy();
  });

  it("validates locally, then saves the new password and goes to the role dashboard", async () => {
    api.changePassword.mockResolvedValue({ data: { message: "Password berhasil diganti." } });
    const refreshSession = vi.fn().mockResolvedValue({ id: 1, role: "sda", must_change_password: false });
    renderPage(routes, { user: { id: 1, role: "sda", must_change_password: true }, entry: "/ganti-password", refreshSession });

    fireEvent.change(await screen.findByLabelText("Password sementara"), { target: { value: "Sementara-1!" } });
    fireEvent.change(screen.getByLabelText("Password baru"), { target: { value: "Password-Baru-9!" } });
    fireEvent.change(screen.getByLabelText("Ulangi password baru"), { target: { value: "Beda-Sekali-9!" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan password baru" }));
    expect((await screen.findByRole("alert")).textContent).toContain("tidak sama");
    expect(api.changePassword).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Ulangi password baru"), { target: { value: "Password-Baru-9!" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan password baru" }));

    await waitFor(() => expect(api.changePassword).toHaveBeenCalledWith({ current_password: "Sementara-1!", password: "Password-Baru-9!", password_confirmation: "Password-Baru-9!" }));
    await waitFor(() => expect(screen.getByTestId("path").textContent).toBe("/dashboard"));
    expect(refreshSession).toHaveBeenCalled();
  });
});
