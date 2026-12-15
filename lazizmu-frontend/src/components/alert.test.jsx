import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Alert from "./Alert";

afterEach(cleanup);

describe("Alert", () => {
  it.each([
    ["error", "alert"],
    ["warning", "alert"],
    ["success", "status"],
    ["info", "status"],
  ])("varian %s memakai role %s dan kelas varian", (variant, role) => {
    render(<Alert variant={variant}>Pesan {variant}</Alert>);
    const node = screen.getByRole(role);
    expect(node.className).toContain(`app-alert--${variant}`);
    expect(node.textContent).toContain(`Pesan ${variant}`);
  });

  it("menampilkan judul dan daftar bagian yang perlu dilengkapi", () => {
    render(
      <Alert variant="warning" title="Penilaian belum dapat dikirim." items={["Identitas peserta.", "Kesimpulan SDA."]}>
        Masih ada 2 bagian yang perlu dilengkapi.
      </Alert>,
    );
    expect(screen.getByText("Penilaian belum dapat dikirim.")).toBeTruthy();
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Identitas peserta.", "Kesimpulan SDA."]);
  });

  it("item dengan onClick menjadi tombol yang mengarahkan pengguna", () => {
    const go = vi.fn();
    render(<Alert variant="warning" items={[{ label: "Kesimpulan SDA.", onClick: go }]} />);
    fireEvent.click(screen.getByRole("button", { name: "Kesimpulan SDA." }));
    expect(go).toHaveBeenCalledOnce();
  });

  it("tidak punya tombol tutup kecuali diminta, dan tidak hilang sendiri", () => {
    vi.useFakeTimers();
    render(<Alert variant="error">Gagal menyimpan.</Alert>);
    expect(screen.queryByRole("button", { name: "Tutup pemberitahuan" })).toBeNull();
    vi.advanceTimersByTime(60_000);
    expect(screen.getByRole("alert")).toBeTruthy();
    vi.useRealTimers();
  });

  it("dapat ditutup pengguna bila onClose diberikan", () => {
    const onClose = vi.fn();
    render(<Alert variant="success" onClose={onClose}>Berhasil disimpan.</Alert>);
    fireEvent.click(screen.getByRole("button", { name: "Tutup pemberitahuan" }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("pesan baru muncul lagi setelah pesan sebelumnya ditutup", () => {
    const { rerender } = render(<Alert variant="success" onClose={() => {}}>Draft A dihapus.</Alert>);
    fireEvent.click(screen.getByRole("button", { name: "Tutup pemberitahuan" }));
    expect(screen.queryByRole("status")).toBeNull();
    rerender(<Alert variant="success" onClose={() => {}}>Draft B dihapus.</Alert>);
    expect(screen.getByRole("status").textContent).toContain("Draft B dihapus.");
  });

  it("focusOnShow memindahkan fokus ke alert", () => {
    const scroll = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scroll;
    render(<Alert variant="error" focusOnShow>Validasi gagal.</Alert>);
    expect(document.activeElement).toBe(screen.getByRole("alert"));
    expect(scroll).toHaveBeenCalled();
  });
});
