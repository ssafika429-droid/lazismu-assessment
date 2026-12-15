import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { remove } = vi.hoisted(() => {
  vi.stubEnv("VITE_API_BASE_URL", "http://localhost:8000");
  return { remove: vi.fn() };
});
vi.mock("../services/api", () => ({ assessmentService: { remove } }));

import DeleteDraftAction from "./DeleteDraftAction";

const draft = { id: 9, assessmentCode: "ASM-1", nama: "Siti", is_deletable: true };

describe("DeleteDraftAction", () => {
  beforeEach(() => { remove.mockReset(); });
  afterEach(cleanup);

  it("tidak menampilkan tombol Hapus untuk asesmen yang dilindungi dan menjelaskan alasannya", () => {
    render(<DeleteDraftAction item={{ id: 1, is_deletable: false, delete_block_reason: "Sudah pernah dikirim." }} />);
    expect(screen.queryByRole("button", { name: /Hapus/ })).toBeNull();
    expect(screen.getByText("Tidak dapat dihapus").getAttribute("title")).toBe("Sudah pernah dikirim.");
  });

  it("meminta konfirmasi dan batal tidak memanggil server", async () => {
    render(<DeleteDraftAction item={draft} />);
    fireEvent.click(screen.getByRole("button", { name: "Hapus draft ASM-1" }));
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Batal" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(remove).not.toHaveBeenCalled();
  });

  it("menghapus setelah konfirmasi dan melaporkan keberhasilan", async () => {
    remove.mockResolvedValue({ data: {} });
    const onDeleted = vi.fn();
    render(<DeleteDraftAction item={draft} onDeleted={onDeleted} />);
    fireEvent.click(screen.getByRole("button", { name: "Hapus draft ASM-1" }));
    fireEvent.click(screen.getByRole("button", { name: "Hapus draft" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
    expect(remove).toHaveBeenCalledWith(9);
    expect(onDeleted.mock.calls[0][0]).toContain("berhasil dihapus");
  });

  it("menampilkan alasan penolakan server tanpa menutup dialog", async () => {
    remove.mockImplementation(async () => { throw Object.assign(new Error("Request failed"), { response: { data: { message: "Sudah pernah dikirim." } } }); });
    const onDeleted = vi.fn();
    render(<DeleteDraftAction item={draft} onDeleted={onDeleted} />);
    fireEvent.click(screen.getByRole("button", { name: "Hapus draft ASM-1" }));
    fireEvent.click(screen.getByRole("button", { name: "Hapus draft" }));
    await waitFor(() => expect(screen.getByText("Sudah pernah dikirim.")).toBeTruthy());
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
