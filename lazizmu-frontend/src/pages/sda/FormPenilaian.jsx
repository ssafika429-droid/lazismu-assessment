import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import AssessmentQuestionnairePanel from "../../components/AssessmentQuestionnairePanel";
import PublishedQuestionBankPreview from "../../components/PublishedQuestionBankPreview";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";
import {
  assessmentService,
  employeeService,
  indicatorService,
  getApiErrorMessage,
  unwrapApiList,
  unwrapAssessmentScores,
} from "../../services/api";
import {
  buildAssessmentPayload,
  getAssessmentTypeCode,
  validateAssessmentForm,
} from "../../services/assessmentContract";
import { runExclusiveSubmission } from "../../services/submissionGuard.js";
import usePublishedQuestionBank from "../../hooks/usePublishedQuestionBank";

export default function FormPenilaian() {
  const navigate = useNavigate();
  const location = useLocation();

  const selectedAmilFromState = location.state?.amil || {};
  const initialEmployeeId =
    selectedAmilFromState.employee?.id ??
    selectedAmilFromState.employee_id ??
    selectedAmilFromState.databaseId ??
    selectedAmilFromState.id ??
    "";
  const initialEmployeeSearch = String(
    selectedAmilFromState.employee?.employee_code ||
      selectedAmilFromState.employee?.name ||
      selectedAmilFromState.uniqueId ||
      selectedAmilFromState.nama ||
      "",
  );
  // STATE WAJIB UNTUK TOMBOL GARIS TIGA (HAMBURGER)
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [employeeSearch, setEmployeeSearch] = useState(initialEmployeeSearch);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [assessmentMode, setAssessmentMode] = useState(null);
  const questionnaireRef = useRef(null);
  const requiresQuestionBankRef = useRef(false);
  const submissionLock = useRef(false);
  const [createdAssessmentId, setCreatedAssessmentId] = useState(null);

  const [pilihAmil, setPilihAmil] = useState(
    /^\d+$/.test(String(initialEmployeeId))
      ? String(initialEmployeeId)
      : "",
  );
  const requestedAssessmentType = location.state?.assessmentType;
  const [jenisAsesmen, setJenisAsesmen] = useState(
    requestedAssessmentType
      ? getAssessmentTypeCode(requestedAssessmentType)
      : "REKRUTMEN",
  );
  const returnTo = location.state?.from || (
    jenisAsesmen === "STUDI_KONTRAK"
      ? "/karyawan-kontrak"
      : jenisAsesmen === "PROMOSI_KADIV"
        ? "/promosi-kadiv"
        : "/rekrutmen"
  );
  const assessmentTypeCode = getAssessmentTypeCode(jenisAsesmen);
  const {
    configuration: publishedConfiguration,
    status: publishedConfigurationStatus,
    assessmentTypeId: publishedAssessmentTypeId,
    assessmentTypes,
    reload: reloadPublishedConfiguration,
  } = usePublishedQuestionBank(jenisAsesmen);
  const selectedAssessmentType = assessmentTypes.find(
    (type) => type.code === assessmentTypeCode,
  );
  const [indicatorQuery, setIndicatorQuery] = useState({
    assessmentTypeCode: null,
    isLoading: true,
    data: [],
    error: "",
  });
  const hasCurrentIndicatorQuery = indicatorQuery.assessmentTypeCode === assessmentTypeCode;
  const indicators = hasCurrentIndicatorQuery ? indicatorQuery.data : [];
  const indicatorsLoading = !hasCurrentIndicatorQuery || indicatorQuery.isLoading;
  const indicatorError = hasCurrentIndicatorQuery ? indicatorQuery.error : "";
  const [periodePenilaian, setPeriodePenilaian] = useState("");

  const [periodeAbsensi, setPeriodeAbsensi] = useState("");
  const [hariKerja, setHariKerja] = useState("");
  const [hadir, setHadir] = useState("");
  const [izin, setIzin] = useState("");
  const [sakit, setSakit] = useState("");
  const [cuti, setCuti] = useState("");
  const [alpa, setAlpa] = useState("");

  const [indicatorScores, setIndicatorScores] = useState({});

  const [wawancara, setWawancara] = useState({
    komitmenOrg: "",
    deskripsiDiri: "",
    prestasi: "",
    problemSolving: "",
    kerjasama: "",
    aik: ""
  });

  const [psikotes, setPsikotes] = useState({
    disc: "",
    kreaplin: "",
    aikTarjih: "",
    kognitif: ""
  });

  const [catatanSda, setCatatanSda] = useState("");

  const scoreValues = indicators.map((indicator) => indicatorScores[indicator.id]);
  const hasAllScores = indicators.length > 0 && scoreValues.every((score) => Number.isInteger(score));
  const avgSkor = hasAllScores ? (scoreValues.reduce((sum, score) => sum + score, 0) / scoreValues.length).toFixed(1) : "—";
  const persentaseSkor = hasAllScores ? (Number(avgSkor) * 10).toFixed(0) : "—";
  const totalIndicatorWeight = indicators.reduce(
    (sum, indicator) => sum + (Number.parseFloat(String(indicator.weight ?? indicator.bobot ?? "0").replace("%", "")) || 0),
    0,
  );
  const persentaseKehadiran = hariKerja > 0
    ? Math.round((Number(hadir) / Number(hariKerja)) * 100)
    : 0;
  const selectedEmployee = useMemo(
    () => employees.find((employee) => String(employee.id) === pilihAmil),
    [employees, pilihAmil],
  );
  const visibleFormError =
    formError || (assessmentMode === "LEGACY" ? indicatorError : "");

  const loadAssessmentMode = async (assessmentId) => {
    const response = await assessmentService.getQuestionnaire(assessmentId);
    const mode = response.data?.data?.questionnaire?.mode;

    if (!["QUESTION_BANK", "LEGACY"].includes(mode)) {
      throw new Error("Jenis questionnaire asesmen tidak dapat dikenali.");
    }
    if (requiresQuestionBankRef.current && mode !== "QUESTION_BANK") {
      throw new Error(
        "Asesmen baru tidak menerima snapshot Question Bank. Proses dihentikan tanpa fallback ke penilaian legacy.",
      );
    }

    setAssessmentMode(mode);
    return mode;
  };

  const handleQuestionnaireModeChange = (mode) => {
    if (requiresQuestionBankRef.current && mode !== "QUESTION_BANK") {
      setFormError(
        "Asesmen baru tidak menerima snapshot Question Bank. Penilaian legacy tidak diaktifkan.",
      );
      return;
    }
    setAssessmentMode(mode);
  };

  useEffect(() => {
    let active = true;
    employeeService.options({ search: employeeSearch.trim() || undefined, per_page: 100 })
      .then((employeeResponse) => {
        const list = unwrapApiList(employeeResponse.data).map((employee) => ({
          ...employee,
          name: employee.name || employee.nama || "",
          position: employee.position || "",
          division: employee.division?.name || employee.division_name || "",
        }));
        if (!active) return;
        setEmployees(list);
        const preferredId = String(initialEmployeeId);
        setPilihAmil((current) => {
          if (list.some((employee) => String(employee.id) === current)) {
            return current;
          }
          return list.some((employee) => String(employee.id) === preferredId)
            ? preferredId
            : "";
        });
      })
      .catch((error) => {
        if (active) setFormError(getApiErrorMessage(error, "Gagal memuat daftar karyawan."));
      })
      .finally(() => {
        if (active) setEmployeesLoading(false);
      });
    return () => { active = false; };
  }, [employeeSearch, initialEmployeeId]);

  useEffect(() => {
    let active = true;
    indicatorService.list({ assessment_type: assessmentTypeCode })
      .then((response) => {
        if (!active) return;
        setIndicatorScores({});
        setIndicatorQuery({
          assessmentTypeCode,
          isLoading: false,
          data: unwrapApiList(response.data),
          error: "",
        });
      })
      .catch((error) => {
        if (!active) return;
        setIndicatorScores({});
        setIndicatorQuery({
          assessmentTypeCode,
          isLoading: false,
          data: [],
          error: getApiErrorMessage(error, "Gagal memuat indikator untuk jenis asesmen ini."),
        });
      });

    return () => { active = false; };
  }, [assessmentTypeCode]);

  const persistAssessmentOnce = async (status) => {
    setFormError("");
    setFormSuccess("");
    let activeAssessmentId = createdAssessmentId;

    const employeeId = Number(pilihAmil);
    if (!Number.isInteger(employeeId) || employeeId <= 0) {
      setFormError("Pilih karyawan dengan ID database yang valid.");
      return;
    }
    if (!periodePenilaian.trim()) {
      setFormError("Periode penilaian wajib diisi.");
      return;
    }

    if (!activeAssessmentId) {
      if (employeesLoading) {
        setFormError("Tunggu sampai data karyawan selesai dimuat.");
        return;
      }

      setIsSaving(true);
      try {
        const draftResponse = await assessmentService.list({
          employee_id: employeeId,
          assessment_type: assessmentTypeCode,
          status: "DRAFT",
          per_page: 100,
        });
        const existingDrafts = unwrapApiList(draftResponse.data).filter(
          (item) =>
            item.status === "DRAFT" &&
            Number(item.employee?.id ?? item.employee_id) === employeeId &&
            (item.assessment_type?.code ?? item.assessment_type) ===
              assessmentTypeCode,
        );

        if (existingDrafts.length > 1) {
          throw new Error(
            "Ditemukan lebih dari satu draft untuk karyawan dan jenis asesmen ini. Minta administrator memeriksa data sebelum melanjutkan.",
          );
        }

        activeAssessmentId = existingDrafts[0]?.id;
        if (activeAssessmentId) {
          requiresQuestionBankRef.current = false;
          setCreatedAssessmentId(activeAssessmentId);
          await loadAssessmentMode(activeAssessmentId);
          setFormSuccess(
            `Draft asesmen #${activeAssessmentId} dimuat. Lanjutkan pengisian dan simpan kembali.`,
          );
          return;
        }

        if (publishedConfigurationStatus !== "ready") {
          setFormError(
            publishedConfigurationStatus === "missing"
              ? "Asesmen baru belum dapat dibuat karena konfigurasi PUBLISHED belum tersedia. Minta SDA menyiapkan konfigurasi Question Bank."
              : publishedConfigurationStatus === "unsupported"
                ? "Jenis asesmen ini belum didukung Question Bank. Asesmen baru tidak dapat dialihkan ke alur legacy."
                : "Konfigurasi Question Bank belum berhasil diperiksa. Coba lagi sebelum membuat asesmen.",
          );
          return;
        }

        const payload = buildAssessmentPayload({
          employeeId: pilihAmil,
          assessmentTypeId: publishedAssessmentTypeId,
          assessmentPeriodId: null,
        });
        const createResponse = await assessmentService.create(payload);
        const createdAssessment =
          createResponse?.data?.data ?? createResponse?.data;
        activeAssessmentId = createdAssessment?.id;

        if (!activeAssessmentId) {
          throw new Error("ID asesmen tidak ditemukan dari respons server.");
        }

        requiresQuestionBankRef.current = true;
        setCreatedAssessmentId(activeAssessmentId);
        await loadAssessmentMode(activeAssessmentId);
        setFormSuccess(
          `Draft asesmen #${activeAssessmentId} dibuat. Isi pertanyaan snapshot, lalu simpan atau kirim asesmen.`,
        );
      } catch (error) {
        const message =
          error.response?.status === 409
            ? "Asesmen tidak dapat dibuat karena konfigurasi PUBLISHED tidak tersedia atau berubah. Periksa kembali Question Bank."
            : error.response?.status === 404
              ? "Data yang diperlukan tidak ditemukan. Periksa kembali karyawan dan konfigurasi Question Bank."
              : error.response
                ? getApiErrorMessage(error, "Gagal memulai asesmen.")
                : error.message || "Gagal memulai asesmen.";
        setFormError(
          activeAssessmentId
            ? `Draft asesmen #${activeAssessmentId} belum dapat dimuat sepenuhnya: ${message}`
            : message,
        );
      } finally {
        setIsSaving(false);
      }
      return;
    }

    let activeMode = assessmentMode;
    if (!activeMode) {
      try {
        activeMode = await loadAssessmentMode(activeAssessmentId);
      } catch (error) {
        setFormError(
          error.response
            ? getApiErrorMessage(error, "Gagal memuat jenis asesmen.")
            : error.message || "Gagal memuat jenis asesmen.",
        );
        return;
      }
    }

    const scores = Object.fromEntries(
      indicators.map((indicator) => [String(indicator.id), indicatorScores[indicator.id]]),
    );
    const attendance = {
      workDays: hariKerja,
      period: periodeAbsensi.trim(),
      present: hadir,
      permission: izin,
      sick: sakit,
      leave: cuti,
      absent: alpa,
    };
    const validationMessage = validateAssessmentForm({
      employeeId: pilihAmil,
      period: periodePenilaian,
      attendance,
      scores,
      requireDatabaseId: true,
      requireScores:
        status !== "draft" && activeMode !== "QUESTION_BANK",
    });
    if (validationMessage) {
      setFormError(validationMessage);
      return;
    }
    if (
      employeesLoading ||
      (activeMode !== "QUESTION_BANK" && indicatorsLoading)
    ) {
      setFormError("Tunggu sampai data karyawan dan indikator selesai dimuat.");
      return;
    }
    if (
      status === "submitted" &&
      activeMode === "LEGACY" &&
      indicators.length === 0
    ) {
      setFormError("Indikator penilaian belum tersedia untuk jenis asesmen ini.");
      return;
    }
    if (
      status === "submitted" &&
      activeMode === "LEGACY" &&
      Math.abs(totalIndicatorWeight - 100) > 0.001
    ) {
      setFormError("Total bobot indikator harus 100% sebelum submit.");
      return;
    }

    const enteredScores =
      activeMode === "QUESTION_BANK"
        ? []
        : indicators
            .filter((indicator) => indicatorScores[indicator.id] !== undefined)
            .map((indicator) => ({
              indicatorId: Number(indicator.id),
              score: Number(indicatorScores[indicator.id]),
              scaleMin: Number(indicator.scale_min ?? 1),
              scaleMax: Number(indicator.scale_max ?? 10),
            }));
    if (
      enteredScores.some(
        ({ score, scaleMin, scaleMax }) =>
          !Number.isInteger(score) || score < scaleMin || score > scaleMax,
      )
    ) {
      setFormError("Ada nilai indikator yang berada di luar batas skala.");
      return;
    }

    const normalizedAttendance = Object.fromEntries(
      Object.entries(attendance).map(([key, value]) => [key, key === "period" ? value : Number(value)]),
    );
    if (uploadedFiles.length > 0 || catatanSda.trim()) {
      setFormError(
        "Lampiran dan catatan rekomendasi SDA belum didukung penyimpanan backend. Kosongkan bagian tersebut agar data tidak dianggap sudah tersimpan.",
      );
      return;
    }

    setIsSaving(true);
    try {
      if (activeMode === "QUESTION_BANK") {
        if (!questionnaireRef.current) {
          throw new Error("Panel pertanyaan asesmen belum siap.");
        }
        await questionnaireRef.current.saveAnswers({
          validateRequired: status === "submitted",
        });
      }

      await assessmentService.saveAttendance(activeAssessmentId, {
        work_days: normalizedAttendance.workDays,
        present_days: normalizedAttendance.present,
        permit_days: normalizedAttendance.permission,
        sick_days: normalizedAttendance.sick,
        business_trip_days: 0,
        period_name: normalizedAttendance.period || periodePenilaian.trim(),
        leave_days: normalizedAttendance.leave,
        alpha: normalizedAttendance.absent,
        late: 0,
      });

      const interviewPayload = {
        commitment: wawancara.komitmenOrg,
        self_description: wawancara.deskripsiDiri,
        achievements: wawancara.prestasi,
        problem_solving: wawancara.problemSolving,
        teamwork: wawancara.kerjasama,
        aik_knowledge: wawancara.aik,
      };
      if (Object.values(interviewPayload).some((value) => value.trim())) {
        await assessmentService.saveInterview(
          activeAssessmentId,
          interviewPayload,
        );
      }

      const testPayload = {
        disc_result: psikotes.disc,
        kreaplin_result: psikotes.kreaplin,
        aik_result: psikotes.aikTarjih,
        cognitive_result: psikotes.kognitif,
      };
      if (Object.values(testPayload).some((value) => value.trim())) {
        await assessmentService.saveTest(activeAssessmentId, testPayload);
      }

      if (enteredScores.length > 0) {
        const scoreResponse =
          await assessmentService.getScores(activeAssessmentId);
        const existingScores = unwrapAssessmentScores(scoreResponse.data);
        const existingScoreMap = new Map(
          existingScores.map((item) => [
            Number(item.indicator?.id ?? item.indicator_id),
            item,
          ]),
        );

        for (const item of enteredScores) {
          const previousScore = existingScoreMap.get(item.indicatorId);
          if (previousScore?.id != null && previousScore.score != null) {
            if (Math.abs(Number(previousScore.score) - item.score) > 0.0001) {
              await assessmentService.updateScore(
                activeAssessmentId,
                previousScore.id,
                { score: item.score, notes: null },
              );
            }
            continue;
          }

          await assessmentService.saveScore(activeAssessmentId, {
            indicator_id: item.indicatorId,
            score: item.score,
            notes: null,
          });
        }
      }

      if (status === "submitted") {
        await assessmentService.submit(activeAssessmentId);
      }

      if (status === "draft" && activeMode === "QUESTION_BANK") {
        setFormSuccess(
          `Draft asesmen #${activeAssessmentId} dan jawaban yang berubah berhasil disimpan.`,
        );
        return;
      }

      navigate(returnTo, {
        state: {
          message:
            status === "draft"
              ? `Draft asesmen #${activeAssessmentId} berhasil disimpan.`
              : `Penilaian #${activeAssessmentId} berhasil dikirim ke Kadiv.`,
        },
      });
    } catch (error) {
      const message = error.response
        ? error.response.status === 409
          ? "Data asesmen berubah atau tidak dapat disimpan pada status saat ini. Muat ulang asesmen dan coba lagi."
          : getApiErrorMessage(error, "Gagal menyimpan penilaian.")
        : error.message || "Gagal menyimpan penilaian.";
      setFormError(
        activeAssessmentId
          ? `Asesmen #${activeAssessmentId} sudah dibuat, tetapi penyimpanan belum selesai: ${message}`
          : message,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const persistAssessment = (e, status) => {
    e?.preventDefault();
    return runExclusiveSubmission(submissionLock, () =>
      persistAssessmentOnce(status),
    );
  };

  const handleSaveDraft = (e) => persistAssessment(e, "draft");
  const handleSubmitToKadiv = (e) => persistAssessment(e, "submitted");

  return (
    <>
      {/* CSS RESPONSIF KONTEN UTAMA */}
      <style>
        {`
          .main-content-area {
            margin-left: 230px;
            width: calc(100vw - 230px);
          }
          @media (max-width: 1024px) {
            .main-content-area {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
          .assessment-page-content,
          .assessment-form,
          .assessment-section {
            min-width: 0;
          }
          @media (max-width: 900px) {
            .assessment-page-content {
              padding: 18px 20px !important;
            }
            .assessment-top-actions {
              flex-wrap: wrap;
              gap: 10px;
            }
            .assessment-top-actions > button {
              min-height: 44px;
              touch-action: manipulation;
            }
            .assessment-top-buttons {
              flex-wrap: wrap;
              justify-content: flex-end;
            }
            .assessment-top-buttons button {
              min-height: 44px;
              touch-action: manipulation;
            }
            .assessment-employee-grid {
              grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            }
            .attendance-header {
              flex-wrap: wrap;
              align-items: flex-start !important;
              gap: 8px;
            }
            .attendance-grid-scroll {
              width: 100%;
              max-width: 100%;
              overflow-x: auto;
              overscroll-behavior-x: contain;
              -webkit-overflow-scrolling: touch;
            }
            .attendance-grid {
              min-width: 720px;
            }
            .assessment-indicator-heading {
              flex-wrap: wrap;
              align-items: flex-start !important;
              gap: 8px;
            }
            .assessment-score-summary {
              flex-wrap: wrap;
            }
            .assessment-form input:not([type="range"]),
            .assessment-form select,
            .assessment-form textarea {
              min-height: 44px;
              font-size: 14px !important;
            }
            .assessment-form input[type="range"] {
              min-height: 44px;
            }
            .assessment-form button,
            .file-upload-trigger {
              min-height: 44px;
              touch-action: manipulation;
            }
            .assessment-form label {
              overflow-wrap: anywhere;
            }
          }
          @media (max-width: 600px) {
            .assessment-page-content {
              padding: 12px !important;
            }
            .assessment-top-actions {
              align-items: stretch !important;
            }
            .assessment-top-actions > button,
            .assessment-top-buttons button {
              justify-content: center;
              white-space: normal !important;
            }
            .assessment-top-actions > button {
              width: 100%;
            }
            .assessment-top-buttons {
              width: 100%;
              display: grid !important;
              grid-template-columns: minmax(0, 1fr);
              gap: 8px !important;
            }
            .assessment-employee-grid,
            .assessment-interview-grid,
            .assessment-test-grid {
              grid-template-columns: minmax(0, 1fr) !important;
            }
            .assessment-employee-summary {
              overflow-wrap: anywhere;
            }
            .assessment-section {
              padding: 14px !important;
            }
            .assessment-attendance-header {
              width: 100%;
            }
            .attendance-rate-badge {
              max-width: 100%;
              white-space: normal;
              overflow-wrap: anywhere;
            }
            .attendance-grid-scroll {
              margin: 0 -2px;
            }
            .assessment-indicator-heading > div:first-child {
              min-width: 0;
              overflow-wrap: anywhere;
            }
            .assessment-score-summary {
              width: 100%;
            }
            .assessment-score-item {
              flex-direction: column;
              align-items: stretch !important;
              gap: 10px !important;
            }
            .assessment-score-description {
              min-width: 0;
              overflow-wrap: anywhere;
            }
            .assessment-score-title {
              min-width: 0;
              flex-wrap: wrap;
              overflow-wrap: anywhere;
            }
            .assessment-score-control {
              min-width: 0 !important;
              width: 100%;
            }
            .assessment-score-control input[type="range"] {
              min-width: 0;
            }
            .assessment-form input:not([type="range"]),
            .assessment-form select,
            .assessment-form textarea {
              font-size: 16px !important;
            }
            .assessment-form label {
              font-size: 11px !important;
            }
            .file-section-header {
              flex-wrap: wrap;
              align-items: flex-start !important;
            }
            .file-section-header > div {
              min-width: 0;
              overflow-wrap: anywhere;
            }
            .file-upload-trigger {
              display: inline-flex;
              align-items: center;
              justify-content: center;
            }
            .uploaded-file-item {
              gap: 10px;
              flex-wrap: wrap;
            }
            .uploaded-file-info {
              min-width: 0;
              flex: 1 1 180px;
              overflow-wrap: anywhere;
            }
            .assessment-bottom-actions {
              flex-direction: column;
              padding-bottom: 16px !important;
            }
            .assessment-bottom-actions button {
              width: 100%;
              min-height: 44px;
              touch-action: manipulation;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", margin: 0, padding: 0, boxSizing: "border-box" }}>

        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* AREA UTAMA */}
        <main className="main-content-area" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, boxSizing: "border-box" }}>

          {/* TOP HEADER */}
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Formulir Penilaian Asesmen</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />

          {/* KONTEN UTAMA FORMULIR */}
          <div className="assessment-page-content" style={{ padding: "24px 32px", maxWidth: "1100px", margin: "0 auto", width: "100%", boxSizing: "border-box" }}>

            {/* TOMBOL KEMBALI & AKSI ATAS */}
            <div className="assessment-top-actions" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <button onClick={() => navigate(-1)} style={{ background: "none", border: "none", color: "#64748b", fontSize: "12px", cursor: "pointer", fontWeight: "bold" }}>
                ← Kembali
              </button>
              <div className="assessment-top-buttons" style={{ display: "flex", gap: "10px" }}>
                <button type="button" disabled={isSaving} onClick={handleSaveDraft} style={{ backgroundColor: "white", border: "1px solid #cbd5e1", color: "#334155", padding: "6px 14px", borderRadius: "6px", fontWeight: "bold", fontSize: "11px", cursor: "pointer" }}>
                  {isSaving ? "Menyimpan..." : createdAssessmentId ? "💾 Simpan Draft" : "Buat / lanjutkan draft"}
                </button>
                <button type="button"                 disabled={isSaving || employeesLoading} onClick={handleSubmitToKadiv} style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "6px 16px", borderRadius: "6px", fontWeight: "bold", fontSize: "11px", cursor: "pointer" }}>
                  {isSaving ? "Memproses..." : createdAssessmentId ? "🚀 Submit ke Kadiv" : "Buat draft untuk mulai"}
                </button>
              </div>
            </div>

            {/* BANNER HEADER JUDUL */}
            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", marginBottom: "16px", textAlign: "left" }}>
              <h2 style={{ margin: 0, fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Formulir Penilaian &amp; Asesmen Amil</h2>
              <p style={{ margin: "4px 0 0 0", color: "#64748b", fontSize: "11px" }}>Asesmen baru menggunakan snapshot Question Bank; asesmen lama tetap mengikuti alur penilaian legacy.</p>
            </div>

            {visibleFormError && <p role="alert" style={{ color: "#b91c1c", margin: "0 0 12px" }}>{visibleFormError}</p>}
            {formSuccess && <p role="status" style={{ color: "#16735a", margin: "0 0 12px" }}>{formSuccess}</p>}

            <form className="assessment-form" onSubmit={handleSubmitToKadiv} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>

              {/* A. DATA KARYAWAN */}
              <div className="assessment-section" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <strong style={{ display: "block", color: "#0f172a", marginBottom: "2px", fontSize: "13px" }}>A. Data Karyawan / Calon Amil</strong>
                <span style={{ fontSize: "11px", color: "#64748b", display: "block", marginBottom: "14px" }}>Pilih amil dan tentukan jenis asesmen serta periode evaluasi</span>
                
                <div className="assessment-employee-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "12px", marginBottom: "14px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>PILIH AMIL *</label>
                    <input
                      type="search"
                      aria-label="Cari karyawan berdasarkan nama atau kode"
                      maxLength={100}
                      placeholder="Cari nama atau kode karyawan"
                      value={employeeSearch}
                      onChange={(e) => {
                        setEmployeeSearch(e.target.value);
                        setEmployees([]);
                        setEmployeesLoading(true);
                        setFormError("");
                        setPilihAmil("");
                      }}
                      disabled={isSaving || Boolean(createdAssessmentId)}
                      style={{ width: "100%", padding: "8px", marginBottom: "6px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11px", boxSizing: "border-box" }}
                    />
                    <select required disabled={employeesLoading || isSaving || Boolean(createdAssessmentId)} value={pilihAmil} onChange={(e) => { setPilihAmil(e.target.value); setAssessmentMode(null); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box" }}>
                      <option value="">{employeesLoading ? "Memuat karyawan..." : "Pilih karyawan dari hasil pencarian"}</option>
                      {employees.map((employee) => (
                        <option key={employee.id} value={String(employee.id)}>
                          {employee.employee_code ? `${employee.employee_code} - ` : ""}{employee.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>JENIS ASESMEN *</label>
                    <select disabled={isSaving || Boolean(createdAssessmentId)} value={jenisAsesmen} onChange={(e) => { setJenisAsesmen(e.target.value); setAssessmentMode(null); }} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box" }}>
                      {!assessmentTypes.some((type) => type.code === jenisAsesmen) && (
                        <option value={jenisAsesmen}>{jenisAsesmen}</option>
                      )}
                      {assessmentTypes.map((type) => (
                        <option value={type.code} key={type.id}>{type.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>PERIODE PENILAIAN *</label>
                    <input required type="text" value={periodePenilaian} onChange={(e) => setPeriodePenilaian(e.target.value)} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box" }} />
                  </div>
                </div>

                <div className="assessment-employee-summary" style={{ backgroundColor: "#fff7ed", border: "1px solid #ffedd5", padding: "10px 14px", borderRadius: "6px", fontSize: "11px", color: "#9a3412" }}>
                  {selectedEmployee ? (
                    <>
                      <strong>{selectedEmployee.employee_code || selectedEmployee.id}</strong> &nbsp; {selectedEmployee.name} ({selectedEmployee.position || "-"} • {selectedEmployee.division || "-"})<br />
                      <span style={{ color: "#7c2d12" }}>{selectedEmployee.education || ""}{selectedEmployee.status ? ` | Status: ${selectedEmployee.status}` : ""}</span>
                    </>
                  ) : "Pilih karyawan dari data yang tersedia."}
                </div>
              </div>

              {/* B. DATA ABSENSI */}
              <div className="assessment-section" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <div className="attendance-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                  <div>
                    <strong style={{ color: "#0f172a", fontSize: "13px" }}>B. Data Absensi &amp; Kedisiplinan</strong>
                    <span style={{ fontSize: "11px", color: "#64748b", display: "block" }}>Rekapitulasi kehadiran amil selama masa observasi / evaluasi kerja</span>
                  </div>
                  <span className="attendance-rate-badge" style={{ backgroundColor: "#f0fdf4", color: "#16a34a", border: "1px solid #bbf7d0", padding: "4px 10px", borderRadius: "8px", fontWeight: "bold", fontSize: "11px" }}>✓ Persentase Kehadiran: {persentaseKehadiran}%</span>
                </div>
                <div className="attendance-grid-scroll">
                <div className="attendance-grid" style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "8px", textAlign: "center" }}>
                  <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "9px", color: "#64748b", display: "block", fontWeight: "bold" }}>PERIODE</span>
                    <input type="text" value={periodeAbsensi} onChange={(e) => setPeriodeAbsensi(e.target.value)} style={{ width: "100%", padding: "4px", fontSize: "10px", textAlign: "center", border: "1px solid #cbd5e1", borderRadius: "4px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                  <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "9px", color: "#64748b", display: "block", fontWeight: "bold" }}>HARI KERJA</span>
                    <input required min="1" step="1" type="number" value={hariKerja} onChange={(e) => setHariKerja(e.target.value)} style={{ width: "100%", padding: "4px", fontSize: "11px", textAlign: "center", border: "1px solid #cbd5e1", borderRadius: "4px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                  <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "9px", color: "#64748b", display: "block", fontWeight: "bold" }}>HADIR</span>
                    <input required min="0" step="1" type="number" value={hadir} onChange={(e) => setHadir(e.target.value)} style={{ width: "100%", padding: "4px", fontSize: "11px", textAlign: "center", border: "1px solid #86efac", backgroundColor: "#f0fdf4", color: "#166534", fontWeight: "bold", borderRadius: "4px", boxSizing: "border-box" }} />
                  </div>
                  <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "9px", color: "#64748b", display: "block", fontWeight: "bold" }}>IZIN</span>
                    <input required min="0" step="1" type="number" value={izin} onChange={(e) => setIzin(e.target.value)} style={{ width: "100%", padding: "4px", fontSize: "11px", textAlign: "center", border: "1px solid #cbd5e1", borderRadius: "4px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                  <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "9px", color: "#64748b", display: "block", fontWeight: "bold" }}>SAKIT</span>
                    <input required min="0" step="1" type="number" value={sakit} onChange={(e) => setSakit(e.target.value)} style={{ width: "100%", padding: "4px", fontSize: "11px", textAlign: "center", border: "1px solid #cbd5e1", borderRadius: "4px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                  <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "9px", color: "#64748b", display: "block", fontWeight: "bold" }}>CUTI</span>
                    <input required min="0" step="1" type="number" value={cuti} onChange={(e) => setCuti(e.target.value)} style={{ width: "100%", padding: "4px", fontSize: "11px", textAlign: "center", border: "1px solid #cbd5e1", borderRadius: "4px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                  <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "9px", color: "#64748b", display: "block", fontWeight: "bold" }}>ALPA</span>
                    <input required min="0" step="1" type="number" value={alpa} onChange={(e) => setAlpa(e.target.value)} style={{ width: "100%", padding: "4px", fontSize: "11px", textAlign: "center", border: "1px solid #fca5a5", backgroundColor: "#fef2f2", color: "#991b1b", borderRadius: "4px", boxSizing: "border-box" }} />
                  </div>
                </div>
              </div>
              </div>

              {createdAssessmentId ? (
                <AssessmentQuestionnairePanel
                  ref={questionnaireRef}
                  assessmentId={createdAssessmentId}
                  status="DRAFT"
                  onModeChange={handleQuestionnaireModeChange}
                />
              ) : (
                <PublishedQuestionBankPreview
                  status={publishedConfigurationStatus}
                  configuration={publishedConfiguration}
                  assessmentTypeName={selectedAssessmentType?.name || jenisAsesmen}
                  onManage={() => navigate("/question-bank", {
                    state: {
                      assessmentTypeId: publishedAssessmentTypeId,
                      activeTab: "configurations",
                    },
                  })}
                  onRetry={reloadPublishedConfiguration}
                />
              )}

              {assessmentMode === "LEGACY" && (
              <>
              {/* C. PENILAIAN INDIKATOR */}
              <div className="assessment-section" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <div className="assessment-indicator-heading" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                  <div>
                    <strong style={{ color: "#0f172a", fontSize: "13px" }}>C. Penilaian Indikator</strong>
                    <span style={{ fontSize: "11px", color: "#64748b", display: "block" }}>Nilai diberikan secara objektif oleh SDA. Kadiv &amp; Manager tidak dapat mengubah nilai ini.</span>
                  </div>
                  <div className="assessment-score-summary" style={{ display: "flex", gap: "8px", fontSize: "11px" }}>
                    <span style={{ backgroundColor: "#fff7ed", color: "#c2410c", border: "1px solid #fdba74", padding: "4px 10px", borderRadius: "6px", fontWeight: "bold" }}>Rata-rata: {avgSkor} / 10</span>
                    <span style={{ backgroundColor: "#f0fdf4", color: "#16a34a", border: "1px solid #bbf7d0", padding: "4px 10px", borderRadius: "6px", fontWeight: "bold" }}>Persentase: {persentaseSkor}%</span>
                  </div>
                </div>
                <div style={{ height: "1px", backgroundColor: "#e2e8f0", margin: "12px 0" }}></div>
                {indicators.length > 0 && Math.abs(totalIndicatorWeight - 100) > 0.001 && (
                  <p role="status" style={{ color: "#92400e", fontSize: "10px", margin: "0 0 10px" }}>
                    Total bobot indikator adalah {totalIndicatorWeight}%; asesmen harus memiliki total bobot 100% sebelum diajukan.
                  </p>
                )}

                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {indicatorsLoading && <p role="status" style={{ color: "#64748b" }}>Memuat indikator untuk jenis asesmen ini...</p>}
                  {!indicatorsLoading && !formError && indicators.length === 0 && (
                    <p role="status" style={{ color: "#64748b" }}>Belum ada indikator aktif untuk jenis asesmen {selectedAssessmentType?.name || jenisAsesmen}.</p>
                  )}
                  {indicators.map((indicator, idx) => {
                    const score = indicatorScores[indicator.id];
                    const scaleMin = Number(indicator.scale_min ?? 1);
                    const scaleMax = Number(indicator.scale_max ?? 10);
                    return (
                    <div className="assessment-score-item" key={indicator.id} style={{ backgroundColor: "#f8fafc", padding: "12px 14px", borderRadius: "8px", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px" }}>
                      <div className="assessment-score-description" style={{ flex: 1 }}>
                        <div className="assessment-score-title" style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "2px" }}>
                          <strong style={{ color: "#0f172a", fontSize: "11px" }}>{idx + 1}. {indicator.name || indicator.title}</strong>
                          <span style={{ backgroundColor: "#e2e8f0", color: "#334155", padding: "1px 6px", borderRadius: "4px", fontSize: "9px", fontWeight: "bold" }}>Bobot: {indicator.weight ?? indicator.bobot ?? "—"}</span>
                        </div>
                        <span style={{ fontSize: "10px", color: "#64748b" }}>{indicator.description || indicator.deskripsi || ""}</span>
                        <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Skala: {scaleMin}–{scaleMax}</span>
                      </div>
                      <div className="assessment-score-control" style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: "180px" }}>
                        <input type="range" min={scaleMin} max={scaleMax} value={score ?? scaleMin} onChange={(e) => setIndicatorScores((current) => ({ ...current, [indicator.id]: Number(e.target.value) }))} style={{ flex: 1, accentColor: "#ff5722", cursor: "pointer" }} />
                        <span style={{ fontWeight: "bold", color: "#ff5722", fontSize: "12px", minWidth: "35px", textAlign: "right" }}>{score ?? "—"} / {scaleMax}</span>
                      </div>
                    </div>
                    );
                  })}
                </div>
              </div>
              </>
              )}

              {/* D. CATATAN WAWANCARA */}
              <div className="assessment-section" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <strong style={{ display: "block", color: "#0f172a", marginBottom: "2px", fontSize: "13px" }}>D. Catatan Hasil Wawancara Deskriptif</strong>
                <span style={{ fontSize: "11px", color: "#64748b", display: "block", marginBottom: "14px" }}>Uraian wawancara mendalam mencakup integritas, nilai AIK, dan kompetensi</span>

                <div className="assessment-interview-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>KOMITMEN TERHADAP ORGANISASI</label>
                    <textarea rows="2" placeholder="Kesediaan waktu, loyalitas, dan dedikasi..." value={wawancara.komitmenOrg} onChange={(e) => setWawancara({ ...wawancara, komitmenOrg: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>DESKRIPSI DIRI &amp; MOTIVASI AMIL</label>
                    <textarea rows="2" placeholder="Kepribadian, karakter, dan motivasi berkhidmat di Lazismu..." value={wawancara.deskripsiDiri} onChange={(e) => setWawancara({ ...wawancara, deskripsiDiri: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>PRESTASI, BAKAT &amp; MINAT</label>
                    <textarea rows="2" placeholder="Pencapaian sebelumnya, keahlian khusus..." value={wawancara.prestasi} onChange={(e) => setWawancara({ ...wawancara, prestasi: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>CARA MENYELESAIKAN MASALAH (PROBLEM SOLVING)</label>
                    <textarea rows="2" placeholder="Pendekatan dalam menghadapi tekanan atau kendala kerja..." value={wawancara.problemSolving} onChange={(e) => setWawancara({ ...wawancara, problemSolving: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>KERJASAMA TIM &amp; KOMUNIKASI</label>
                    <textarea rows="2" placeholder="Kemampuan berkoordinasi dengan sesama amil..." value={wawancara.kerjasama} onChange={(e) => setWawancara({ ...wawancara, kerjasama: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>PENGETAHUAN AIK, ZISKA &amp; LAZISMU</label>
                    <textarea rows="2" placeholder="Pemahaman fiqih zakat, Al-Islam Kemuhammadiyahan, pilar Lazismu..." value={wawancara.aik} onChange={(e) => setWawancara({ ...wawancara, aik: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit" }} />
                  </div>
                </div>
              </div>

              {/* E. PSIKOTES & KOGNITIF */}
              <div className="assessment-section" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <strong style={{ display: "block", color: "#0f172a", marginBottom: "2px", fontSize: "13px" }}>E. Hasil Tes Psikotes &amp; Kognitif</strong>
                <span style={{ fontSize: "11px", color: "#64748b", display: "block", marginBottom: "14px" }}>Ringkasan hasil evaluasi psikotes, kognitif, dan Al-Islam</span>

                <div className="assessment-test-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>DISC PROFILE</label>
                    <input type="text" placeholder="Dominance – Influence" onChange={(e) => setPsikotes({ ...psikotes, disc: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>TES KREAPLIN / KETELITIAN</label>
                    <input type="text" placeholder="Kategori Baik, Ketelitian 88%" onChange={(e) => setPsikotes({ ...psikotes, kreaplin: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>TES PENGETAHUAN AIK &amp; TARJIH</label>
                    <input type="text" placeholder="Nilai 85 (Lulus Memuaskan)" onChange={(e) => setPsikotes({ ...psikotes, aikTarjih: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>TES KOGNITIF &amp; ANALITIS</label>
                    <input type="text" placeholder="Nilai 82 (Logika & Analitis Teruji)" onChange={(e) => setPsikotes({ ...psikotes, kognitif: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box" }} />
                  </div>
                </div>
              </div>

              {/* F. BUKTI DOKUMEN PENDUKUNG */}
              <div className="assessment-section" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <div className="file-section-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                  <div>
                    <strong style={{ color: "#0f172a", fontSize: "13px" }}>F. Bukti / Dokumen Pendukung — draft lokal ({uploadedFiles.length})</strong>
                    <span style={{ fontSize: "11px", color: "#64748b", display: "block" }}>Pilihan berkas hanya ditampilkan di browser dan belum tersimpan di server.</span>
                  </div>
                  <label className="file-upload-trigger" htmlFor="file-upload-input" style={{ backgroundColor: "white", border: "1px solid #cbd5e1", padding: "5px 12px", borderRadius: "6px", fontWeight: "bold", fontSize: "11px", cursor: "pointer", color: "#334155" }}>
                    Pilih Berkas (Draft Lokal)
                  </label>
                  <input
                    id="file-upload-input"
                    type="file"
                    multiple
                    onChange={(e) => {
                      const files = Array.from(e.target.files);
                      const newFileList = files.map(f => ({ name: f.name, size: (f.size / (1024 * 1024)).toFixed(1) + " MB", date: new Date().toISOString().split("T")[0] }));
                      setUploadedFiles([...uploadedFiles, ...newFileList]);
                    }}
                    style={{ display: "none" }}
                  />
                </div>

                {uploadedFiles.length === 0 ? (
                  <div style={{ border: "2px dashed #cbd5e1", borderRadius: "8px", padding: "20px", textAlign: "center", backgroundColor: "#f8fafc", color: "#64748b", fontSize: "11px" }}>
                    Belum ada berkas draft lokal. Lampiran belum dapat disimpan bersama asesmen.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {uploadedFiles.map((file, idx) => (
                      <div className="uploaded-file-item" key={idx} style={{ border: "1px solid #e2e8f0", padding: "10px 14px", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#f8fafc" }}>
                        <div className="uploaded-file-info">
                          <strong style={{ fontSize: "12px", color: "#0f172a", display: "block" }}>📄 {file.name}</strong>
                          <span style={{ fontSize: "10px", color: "#64748b" }}>{file.size} • {file.date}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setUploadedFiles(uploadedFiles.filter((_, i) => i !== idx))}
                          style={{ backgroundColor: "#fef2f2", border: "none", color: "#ef4444", borderRadius: "6px", padding: "4px 8px", fontSize: "11px", cursor: "pointer", fontWeight: "bold" }}
                        >
                          🗑 Hapus
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* G. CATATAN KESIMPULAN REKOMENDASI */}
              <div className="assessment-section" style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <strong style={{ display: "block", color: "#0f172a", marginBottom: "2px", fontSize: "13px" }}>G. Catatan Kesimpulan &amp; Rekomendasi SDA</strong>
                <span style={{ fontSize: "11px", color: "#64748b", display: "block", marginBottom: "10px" }}>Uraian argumen dan rekomendasi resmi untuk pertimbangan Kepala Divisi dan Manager Eksekutif</span>
                <textarea 
                  rows="3" 
                  placeholder="Tuliskan catatan pertimbangan SDA, potensi pengembangan, atau rekomendasi kelulusan/promosi amil..." 
                  value={catatanSda} 
                  onChange={(e) => setCatatanSda(e.target.value)} 
                  style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit" }} 
                />
              </div>

              {/* TOMBOL AKSI BAWAH */}
              <div className="assessment-bottom-actions" style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingBottom: "30px" }}>
                <button 
                  type="button" 
                  onClick={() => navigate(-1)} 
                  style={{ backgroundColor: "white", border: "1px solid #cbd5e1", color: "#475569", padding: "8px 20px", borderRadius: "20px", fontWeight: "bold", cursor: "pointer", fontSize: "11px" }}
                >
                  Batal
                </button>
                <button 
                  type="button" 
                  onClick={handleSaveDraft}
                  disabled={isSaving}
                  style={{ backgroundColor: "white", border: "1px solid #cbd5e1", color: "#334155", padding: "8px 20px", borderRadius: "20px", fontWeight: "bold", cursor: "pointer", fontSize: "11px" }}
                >
                  {isSaving ? "Menyimpan..." : createdAssessmentId ? "Simpan Sebagai Draft" : "Buat / lanjutkan draft"}
                </button>
                <button 
                  type="button"
                  onClick={handleSubmitToKadiv}
                  disabled={isSaving || employeesLoading}
                  style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "8px 24px", borderRadius: "20px", fontWeight: "bold", cursor: "pointer", fontSize: "11px" }}
                >
                  {isSaving ? "Memproses..." : createdAssessmentId ? "Submit Penilaian ke Kadiv" : "Buat draft untuk mulai"}
                </button>
              </div>

            </form>

          </div>
        </main>

      </div>
    </>
  );
}