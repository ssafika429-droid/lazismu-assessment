import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => { globalThis.process.env.VITE_API_BASE_URL = "http://127.0.0.1:8011"; });
vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8011");

const api = vi.hoisted(() => ({ listTypes: vi.fn(), getPublished: vi.fn() }));
vi.mock("../services/api", async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    assessmentTypeService: { ...original.assessmentTypeService, list: api.listTypes },
    questionBankService: { ...original.questionBankService, getPublishedConfiguration: api.getPublished },
  };
});

const { default: usePublishedQuestionBank } = await import("./usePublishedQuestionBank.js");

beforeEach(() => {
  vi.resetAllMocks();
  api.listTypes.mockResolvedValue({ data: { data: [{ id: 1, code: "REKRUTMEN", name: "Rekrutmen" }] } });
});

describe("usePublishedQuestionBank — pemetaan galat", () => {
  it("404 = formulir belum terbit (missing)", async () => {
    api.getPublished.mockRejectedValue({ response: { status: 404 } });
    const { result } = renderHook(() => usePublishedQuestionBank("REKRUTMEN"));
    await waitFor(() => expect(result.current.status).toBe("missing"));
  });

  it("403 (bukan SDA / akun nonaktif) menjadi status 'forbidden', bukan kegagalan memuat umum", async () => {
    api.getPublished.mockRejectedValue({ response: { status: 403 } });
    const { result } = renderHook(() => usePublishedQuestionBank("REKRUTMEN"));
    await waitFor(() => expect(result.current.status).toBe("forbidden"));
  });

  it("403 saat memuat daftar jenis asesmen juga 'forbidden'", async () => {
    api.listTypes.mockRejectedValue({ response: { status: 403 } });
    const { result } = renderHook(() => usePublishedQuestionBank("REKRUTMEN"));
    await waitFor(() => expect(result.current.status).toBe("forbidden"));
  });

  it("500 tetap 'error' dan membawa kode HTTP", async () => {
    api.getPublished.mockRejectedValue({ response: { status: 500 } });
    const { result } = renderHook(() => usePublishedQuestionBank("REKRUTMEN"));
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.httpStatus).toBe(500);
  });
});
