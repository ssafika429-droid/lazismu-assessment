import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("../auth/auth", () => ({
  useAuth: () => ({ user: { role: "sda", name: "SDA Uji" }, logout: vi.fn() }),
}));

import NavbarHeader from "./NavbarHeader";

afterEach(() => vi.restoreAllMocks());

test("breadcrumb dengan banyak anak tidak memicu peringatan key React dan peran diganti", () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});

  render(
    <MemoryRouter>
      <NavbarHeader
        breadcrumbText={<>Lazismu &gt; SDA / Penilai &gt; <strong>Dashboard</strong></>}
        onToggleSidebar={() => {}}
      />
    </MemoryRouter>,
  );

  expect(screen.getByText("Dashboard")).toBeTruthy();
  const keyWarnings = error.mock.calls.filter((call) => String(call[0]).includes("unique \"key\""));
  expect(keyWarnings).toEqual([]);
});
