import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// Regresi bug C: pesan validasi menyebut nama pertanyaan, jawaban terisi/tersimpan dikenali,
// dan galat tidak menyembunyikan seluruh pertanyaan.

vi.hoisted(() => { globalThis.process.env.VITE_API_BASE_URL = "http://127.0.0.1:8011"; });
vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8011");

const api = vi.hoisted(() => ({ getQuestionnaire: vi.fn(), saveQuestionAnswers: vi.fn() }));

vi.mock("../services/api", async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    assessmentService: {
      ...original.assessmentService,
      getQuestionnaire: api.getQuestionnaire,
      saveQuestionAnswers: api.saveQuestionAnswers,
    },
  };
});

import AssessmentQuestionnairePanel from "../components/AssessmentQuestionnairePanel";

const question = (id, type, extra = {}) => ({
  snapshot_id: id,
  response_type: type,
  required: true,
  prompt: type === "SCORE" ? `Skor ${id}` : `Uraian ${id}`,
  scale: type === "SCORE" ? { min: 1, max: 10 } : null,
  indicator: null,
  answer: null,
  ...extra,
});

const load = (questions) => api.getQuestionnaire.mockResolvedValue({
  data: { data: { questionnaire: { mode: "QUESTION_BANK", assessment_id: 1, questions, items: [] } } },
});

async function mountPanel() {
  const ref = createRef();
  render(<AssessmentQuestionnairePanel ref={ref} assessmentId={1} status="DRAFT" layout="mockup" />);
  await waitFor(() => expect(ref.current?.getMode()).toBe("QUESTION_BANK"));
  return ref;
}

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("validasi kuesioner Question Bank", () => {
  it("menyebut nama pertanyaan wajib yang kosong dan tetap menampilkan seluruh pertanyaan", async () => {
    load([
      question(1, "SCORE", { answer: { score: 8 } }),
      question(2, "TEXT", { prompt: "Catatan wawancara calon" }),
    ]);
    const ref = await mountPanel();

    let thrown;
    await act(async () => {
      try { await ref.current.saveAnswers({ validateRequired: true }); } catch (error) { thrown = error; }
    });

    expect(thrown?.message).toMatch(/Catatan wawancara calon/);
    expect(thrown?.message).not.toMatch(/Lengkapi semua pertanyaan wajib/);
    expect((await screen.findByRole("alert")).textContent).toMatch(/Catatan wawancara calon/);
    // pertanyaan tidak disembunyikan oleh galat
    expect(screen.getAllByText(/Catatan wawancara calon/).length).toBeGreaterThan(1);
  });

  it("jawaban tersimpan (skor 1-10 dan uraian) dikenali sehingga pengiriman tidak diblokir", async () => {
    load([
      question(1, "SCORE", { answer: { score: 10 } }),
      question(2, "SCORE", { answer: { score: 1 } }),
      question(3, "TEXT", { answer: { text: "Sudah diisi" } }),
    ]);
    const ref = await mountPanel();

    await act(async () => {
      await expect(ref.current.saveAnswers({ validateRequired: true })).resolves.toMatchObject({ mode: "QUESTION_BANK" });
    });
    expect(api.saveQuestionAnswers).not.toHaveBeenCalled();
  });
});
