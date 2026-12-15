import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// Tahap 4 — skor resmi (persentase berbobot), tampilan jawaban asesmen untuk reviewer,
// dan keputusan Manager yang tidak mengubah status karyawan.

const api = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock("../services/api", async (importOriginal) => {
  vi.stubEnv("VITE_API_BASE_URL", "http://localhost:8000");
  const original = await importOriginal();
  return { ...original, assessmentService: { ...original.assessmentService, get: api.get } };
});
vi.mock("../components/AssessmentFilesPanel", () => ({ default: () => <div>panel-dokumen</div> }));

let AssessmentAnswersView;
let QuestionAnswerList;
let normalizeAssessmentRecord;
let normalizeReportRecord;

beforeAll(async () => {
  vi.stubEnv("VITE_API_BASE_URL", "http://localhost:8000");
  ({ default: AssessmentAnswersView, QuestionAnswerList } = await import("../components/AssessmentAnswersView"));
  ({ normalizeAssessmentRecord, normalizeReportRecord } = await import("../services/useApiList"));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const questionnaire = {
  items: [
    { snapshot_id: 1, prompt: "Seberapa disiplin?", response_type: "SCORE", display_order: 1, question_scale_min: "1.00", question_scale_max: "10.00", indicator: { id: 7, name: "Disiplin", weight: "60.00" }, answer: { score: "9.00" } },
    { snapshot_id: 2, prompt: "Contoh tindakan nyata", response_type: "TEXT", display_order: 2, indicator: { id: 7, name: "Disiplin", weight: "60.00" }, answer: { text: "Datang tepat waktu setiap hari." } },
    { snapshot_id: 3, prompt: "Pertanyaan kosong", response_type: "SCORE", display_order: 3, question_scale_min: "1.00", question_scale_max: "10.00", indicator: { id: 8, name: "Integritas", weight: "40.00" }, answer: null },
  ],
};

describe("Tahap 4 — skor resmi", () => {
  it("memakai persentase berbobot sebagai skor dan memisahkan total serta rata-rata", () => {
    const row = normalizeAssessmentRecord({ id: 1, total_score: "15.00", average_score: "7.50", score_percentage: "80.00" });
    expect(row.skor).toBe("80.00%");
    expect([row.skorNumerik, row.totalMentah, row.rataRata]).toEqual([80, 15, 7.5]);

    const report = normalizeReportRecord({ id: 1, assessment_code: "ASM-1", total_score: "15.00", average_score: "7.50", score_percentage: "80.00", final_result: "Disetujui" });
    expect(report.skor).toBe("80.00%");
    expect(report.hasilAkhir).toBe("Disetujui");
  });

  it("tidak mengarang skor saat persentase belum ada", () => {
    const row = normalizeAssessmentRecord({ id: 2, total_score: "5.00", average_score: "5.00", score_percentage: null });
    expect(row.skor).toBe("");
    expect(row.skorNumerik).toBeNull();
  });
});

describe("Tahap 4 — jawaban asesmen untuk reviewer", () => {
  it("menampilkan pertanyaan, nilai, jawaban teks, dan yang belum dijawab per indikator", () => {
    render(<QuestionAnswerList questionnaire={questionnaire} />);
    expect(screen.getByText("Seberapa disiplin?")).toBeTruthy();
    expect(screen.getByText("Nilai: 9 (skala 1–10)")).toBeTruthy();
    expect(screen.getByText("Datang tepat waktu setiap hari.")).toBeTruthy();
    expect(screen.getByText("Belum dijawab")).toBeTruthy();
    expect(screen.getByText(/Disiplin · bobot 60%/)).toBeTruthy();
  });

  it("memuat detail asesmen, menampilkan jabatan tujuan, kesimpulan SDA, dan panel dokumen", async () => {
    api.get.mockResolvedValue({ data: { data: { questionnaire, sda_conclusion: "Layak dipromosikan.", promotion_detail: { current_position: "Staf", proposed_position: "Kepala Divisi Keuangan" } } } });
    render(<AssessmentAnswersView assessmentId={5} />);
    expect(await screen.findByText("Kepala Divisi Keuangan")).toBeTruthy();
    expect(screen.getByText("Layak dipromosikan.")).toBeTruthy();
    expect(screen.getByText("panel-dokumen")).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith(5);
  });

  it("menampilkan pesan galat saat detail gagal dimuat", async () => {
    api.get.mockRejectedValue(new Error("gagal"));
    render(<AssessmentAnswersView assessmentId={6} />);
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  });
});
