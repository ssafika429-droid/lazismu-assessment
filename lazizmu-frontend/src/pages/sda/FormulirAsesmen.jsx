
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "../../styles/global.css";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import { FiLogOut } from "react-icons/fi";
import { useAuth } from "../../auth/auth";
import AssessmentQuestionnairePanel from "../../components/AssessmentQuestionnairePanel";
import PublishedQuestionBankPreview from "../../components/PublishedQuestionBankPreview";
import usePublishedQuestionBank from "../../hooks/usePublishedQuestionBank";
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
} from "../../services/assessmentContract";
import { runExclusiveSubmission } from "../../services/submissionGuard.js";

export default function FormulirAsesmen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();

  const selectedAmilFromState = location.state?.amil || {};
  const originPage = location.state?.from || "/dashboard";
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

  // Menyimpan ID asesmen agar tidak membuat asesmen baru setiap kali mencoba menyimpan ulang
  const [createdAssessmentId, setCreatedAssessmentId] = useState(null);

  const [pilihAmil, setPilihAmil] = useState(
    /^\d+$/.test(String(initialEmployeeId))
      ? String(initialEmployeeId)
      : "",
  );

  const [jenisAsesmen, setJenisAsesmen] = useState(
    "PROMOSI_KADIV",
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

  const hasCurrentIndicatorQuery =
    indicatorQuery.assessmentTypeCode === assessmentTypeCode;

  const indicators = hasCurrentIndicatorQuery ? indicatorQuery.data : [];
  const indicatorsLoading =
    !hasCurrentIndicatorQuery || indicatorQuery.isLoading;

  const indicatorError = hasCurrentIndicatorQuery
    ? indicatorQuery.error
    : "";

  const [periodePenilaian, setPeriodePenilaian] = useState("");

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
    aik: "",
  });

  const [psikotes, setPsikotes] = useState({
    disc: "",
    kreaplin: "",
    aikTarjih: "",
    kognitif: "",
  });

  const [catatanSda, setCatatanSda] = useState("");

  const handleSliderChange = (id, val) => {
    setIndicatorScores((values) => ({
      ...values,
      [id]: Number(val),
    }));
  };

  const totalNilai = Object.values(indicatorScores).reduce(
    (a, b) => a + b,
    0,
  );

  const nilaiLengkap =
    indicators.length > 0 &&
    indicators.every((indicator) =>
      Number.isInteger(indicatorScores[indicator.id]),
    );

  const rataRata = nilaiLengkap
    ? (totalNilai / indicators.length).toFixed(1)
    : "—";

  const persentase = nilaiLengkap
    ? Math.round((Number(rataRata) / 10) * 100)
    : "—";

  const totalIndicatorWeight = indicators.reduce(
    (sum, indicator) =>
      sum +
      (Number.parseFloat(
        String(indicator.weight ?? indicator.bobot ?? "0").replace("%", ""),
      ) || 0),
    0,
  );

  const persentaseKehadiran =
    hariKerja > 0 ? Math.round((hadir / hariKerja) * 100) : 0;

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

  // Memuat data karyawan
  useEffect(() => {
    let active = true;

    employeeService
      .options({ search: employeeSearch.trim() || undefined, per_page: 100 })
      .then((employeeResponse) => {
        const list = unwrapApiList(employeeResponse.data).map(
          (employee) => ({
            ...employee,
            name: employee.name || employee.nama || "",
            position: employee.position || "",
            division:
              employee.division?.name || employee.division_name || "",
          }),
        );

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
        if (active) {
          setFormError(
            getApiErrorMessage(
              error,
              "Gagal memuat daftar karyawan.",
            ),
          );
        }
      })
      .finally(() => {
        if (active) setEmployeesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [employeeSearch, initialEmployeeId]);

  // Memuat indikator sesuai jenis asesmen
  useEffect(() => {
    let active = true;

    indicatorService
      .list({ assessment_type: assessmentTypeCode })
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
          error: getApiErrorMessage(
            error,
            "Gagal memuat indikator untuk jenis asesmen ini.",
          ),
        });
      });

    return () => {
      active = false;
    };
  }, [assessmentTypeCode]);

  // Menyimpan asesmen
  const persistAssessmentOnce = async (status) => {
    setFormError("");
    setFormSuccess("");

    let activeAssessmentId = createdAssessmentId;

    // Validasi karyawan
    const employeeId = Number(pilihAmil);

    if (!Number.isInteger(employeeId) || employeeId <= 0) {
      setFormError("Silakan pilih karyawan terlebih dahulu.");
      return;
    }

    // Validasi periode
    if (!periodePenilaian.trim()) {
      setFormError("Periode penilaian wajib diisi.");
      return;
    }

    if (periodePenilaian.trim().length > 150) {
      setFormError("Periode penilaian maksimal 150 karakter.");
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

    if (
      employeesLoading ||
      (activeMode !== "QUESTION_BANK" && indicatorsLoading)
    ) {
      setFormError(
        "Tunggu sampai data karyawan dan indikator selesai dimuat.",
      );
      return;
    }

    if (
      status === "submitted" &&
      activeMode === "LEGACY" &&
      indicators.length === 0
    ) {
      setFormError("Indikator penilaian belum tersedia.");
      return;
    }

    // Validasi absensi
    if (
      [hariKerja, hadir, izin, sakit].some(
        (value) => String(value).trim() === "",
      )
    ) {
      setFormError(
        "Hari kerja, hadir, izin, dan sakit wajib diisi.",
      );
      return;
    }

    const attendanceValues = {
      work_days: Number(hariKerja),
      present_days: Number(hadir),
      permit_days: Number(izin),
      sick_days: Number(sakit),
      business_trip_days: 0,
      period_name: periodePenilaian.trim(),
      leave_days: cuti === "" ? 0 : Number(cuti),
      alpha: alpa === "" ? 0 : Number(alpa),
    };

    const attendanceNumbers = [
      attendanceValues.work_days,
      attendanceValues.present_days,
      attendanceValues.permit_days,
      attendanceValues.sick_days,
      attendanceValues.leave_days,
      attendanceValues.alpha,
    ];

    if (
      attendanceNumbers.some(
        (value) => !Number.isInteger(value) || value < 0,
      ) ||
      attendanceValues.work_days < 1
    ) {
      setFormError(
        "Data absensi harus berupa angka bulat yang valid.",
      );
      return;
    }

    // Mengambil nilai indikator yang sudah diisi
    const enteredScores =
      activeMode === "QUESTION_BANK"
        ? []
        : indicators
            .filter(
              (indicator) =>
                indicatorScores[indicator.id] !== undefined,
            )
            .map((indicator) => ({
              indicator_id: Number(indicator.id),
              score: Number(indicatorScores[indicator.id]),
              scale_min: Number(indicator.scale_min ?? 1),
              scale_max: Number(indicator.scale_max ?? 10),
            }));

    for (const item of enteredScores) {
      if (
        !Number.isFinite(item.score) ||
        item.score < item.scale_min ||
        item.score > item.scale_max
      ) {
        setFormError(
          "Ada nilai indikator yang berada di luar batas skala.",
        );
        return;
      }
    }

    // Validasi khusus ketika submit ke Kadiv
    if (status === "submitted" && activeMode === "LEGACY") {
      if (enteredScores.length !== indicators.length) {
        setFormError(
          "Semua indikator wajib diberi nilai sebelum submit.",
        );
        return;
      }

      if (Math.abs(totalIndicatorWeight - 100) > 0.001) {
        setFormError(
          "Total bobot indikator harus 100% sebelum submit.",
        );
        return;
      }
    }

    // Backend saat ini belum menyediakan endpoint lampiran dan catatan SDA
    if (uploadedFiles.length > 0 || catatanSda.trim()) {
      setFormError(
        "Lampiran dan catatan rekomendasi SDA belum didukung penyimpanan backend. Kosongkan bagian lampiran dan catatan SDA terlebih dahulu agar data tidak dianggap sudah tersimpan.",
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

      // Menyimpan data absensi
      await assessmentService.saveAttendance(
        activeAssessmentId,
        attendanceValues,
      );

      // 3. Menyimpan data wawancara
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

      // 4. Menyimpan hasil psikotes
      const testPayload = {
        disc_result: psikotes.disc,
        kreaplin_result: psikotes.kreaplin,
        aik_result: psikotes.aikTarjih,
        cognitive_result: psikotes.kognitif,
      };
      if (Object.values(testPayload).some((value) => value.trim())) {
        await assessmentService.saveTest(activeAssessmentId, testPayload);
      }

      // 5. Memeriksa nilai indikator yang sudah tersimpan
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

        // 6. Menyimpan nilai indikator
        for (const item of enteredScores) {
          const previousScore = existingScoreMap.get(item.indicator_id);

          if (previousScore?.id != null && previousScore.score != null) {
            if (
              Math.abs(Number(previousScore.score) - item.score) > 0.0001
            ) {
              await assessmentService.updateScore(
                activeAssessmentId,
                previousScore.id,
                { score: item.score, notes: null },
              );
            }

            continue;
          }

          await assessmentService.saveScore(
            activeAssessmentId,
            {
              indicator_id: item.indicator_id,
              score: item.score,
              notes: null,
            },
          );
        }
      }

      // 7. Submit asesmen jika tombol Submit digunakan
      if (status === "submitted") {
        await assessmentService.submit(activeAssessmentId);
      }

      if (status === "draft" && activeMode === "QUESTION_BANK") {
        setFormSuccess(
          `Draft asesmen #${activeAssessmentId} dan jawaban yang berubah berhasil disimpan.`,
        );
        return;
      }

      // Kembali ke halaman sebelumnya setelah penyimpanan berhasil
      navigate(originPage, {
        state: {
          message:
            status === "draft"
              ? `Draft asesmen #${activeAssessmentId} berhasil disimpan.`
              : `Asesmen #${activeAssessmentId} berhasil dikirim ke Kadiv.`,
        },
      });
    } catch (error) {
      const message = error.response
        ? error.response.status === 409
          ? "Data asesmen berubah atau tidak dapat disimpan pada status saat ini. Muat ulang asesmen dan coba lagi."
          : getApiErrorMessage(error, "Gagal menyimpan asesmen.")
        : error.message || "Gagal menyimpan asesmen.";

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

  const handleSimpanDraft = (e) =>
    persistAssessment(e, "draft");

  const handleSubmitKeKadiv = (e) =>
    persistAssessment(e, "submitted");

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      window.alert(
        error.response?.data?.message ||
          "Logout server gagal; sesi lokal sudah dibersihkan.",
      );
    } finally {
      navigate("/login", { replace: true });
    }
  };

  return (
    <>
      <style>
        {`
          .main-form-area {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          @media (max-width: 1024px) {
            .main-form-area {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0, overflowX: "hidden", boxSizing: "border-box" }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="main-form-area" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, boxSizing: "border-box", overflowX: "hidden" }}>
          
          {/* HEADER TOP */}
          <header style={{ backgroundColor: "white", height: "54px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 24px", width: "100%", boxSizing: "border-box" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <button onClick={() => setSidebarOpen(!sidebarOpen)} style={{ background: "none", border: "1px solid #cbd5e1", borderRadius: "6px", padding: "4px 8px", cursor: "pointer", display: "flex", alignItems: "center" }}>
                ☰
              </button>
              <div style={{ fontSize: "12px", color: "#64748b" }}>
                Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Formulir Penilaian</strong>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div style={{ backgroundColor: "#0b1329", color: "white", width: "28px", height: "28px", borderRadius: "50%", display: "flex", justifyContent: "center", alignItems: "center", fontWeight: "bold", fontSize: "11px" }}>FA</div>
              <div>
                <p style={{ margin: 0, fontSize: "11px", fontWeight: "bold", color: "#0f172a", lineHeight: "1.2", marginTop: "10px" }}>{user?.name || user?.full_name || user?.email || "Pengguna"}</p>
                <p style={{ margin: 0, fontSize: "10px", color: "#ff5722", fontWeight: "500", lineHeight: "1.3", marginTop: "2px" }}>SDA / Penilai</p>
              </div>
              <button onClick={handleLogout} style={{ backgroundColor: "white", border: "1px solid #cbd5e1", padding: "4px 10px", borderRadius: "5px", fontSize: "11px", cursor: "pointer", color: "#334155", fontWeight: "bold" }}>Logout  <FiLogOut size={14} aria-hidden="true" /></button>
            </div>
          </header>

          {/* KONTEN UTAMA FORMULIR */}
          <div style={{ padding: "20px 24px", maxWidth: "1100px", margin: "0 auto", width: "100%", boxSizing: "border-box" }}>
            
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "10px" }}>
              <button type="button" onClick={() => navigate("/dashboard")} style={{ background: "none", border: "none", color: "#64748b", fontSize: "12px", cursor: "pointer", fontWeight: "bold" }}>
                ← Kembali
              </button>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button type="button" disabled={isSaving} onClick={handleSimpanDraft} style={{ backgroundColor: "white", border: "1px solid #cbd5e1", color: "#334155", padding: "6px 14px", borderRadius: "6px", fontWeight: "bold", fontSize: "11px", cursor: "pointer" }}>
                  {isSaving ? "Menyimpan..." : createdAssessmentId ? "💾 Simpan Draft" : "Buat / lanjutkan draft"}
                </button>
                <button type="button" disabled={isSaving || employeesLoading} onClick={handleSubmitKeKadiv} style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "6px 16px", borderRadius: "6px", fontWeight: "bold", fontSize: "11px", cursor: "pointer" }}>
                  {isSaving ? "Memproses..." : createdAssessmentId ? "🚀 Submit ke Kadiv" : "Buat draft untuk mulai"}
                </button>
              </div>
            </div>

            <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", marginBottom: "16px", textAlign: "left" }}>
              <h2 style={{ margin: 0, fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>Formulir Penilaian &amp; Asesmen Amil</h2>
              <p style={{ margin: "4px 0 0 0", color: "#64748b", fontSize: "11px" }}>Asesmen baru menggunakan snapshot Question Bank; asesmen lama tetap mengikuti alur penilaian legacy.</p>
            </div>

            {visibleFormError && <p role="alert" style={{ color: "#b91c1c", margin: "0 0 12px" }}>{visibleFormError}</p>}
            {formSuccess && <p role="status" style={{ color: "#16735a", margin: "0 0 12px" }}>{formSuccess}</p>}

            <form onSubmit={handleSubmitKeKadiv} style={{ display: "flex", flexDirection: "column", gap: "16px", width: "100%", boxSizing: "border-box" }}>
              
              {/* A. DATA KARYAWAN */}
              <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <strong style={{ display: "block", color: "#0f172a", marginBottom: "2px", fontSize: "13px" }}>A. Data Karyawan / Calon Amil</strong>
                <span style={{ fontSize: "11px", color: "#64748b", display: "block", marginBottom: "14px" }}>Pilih amil dan tentukan jenis asesmen serta periode evaluasi</span>
                
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px", marginBottom: "14px" }}>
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

                <div style={{ backgroundColor: "#fff7ed", border: "1px solid #ffedd5", padding: "10px 14px", borderRadius: "6px", fontSize: "11px", color: "#9a3412" }}>
                  {selectedEmployee ? (
                    <>
                      <strong>{selectedEmployee.employee_code || selectedEmployee.id}</strong> &nbsp; {selectedEmployee.name} ({selectedEmployee.position || "-"} • {selectedEmployee.division || "-"})<br />
                      <span style={{ color: "#7c2d12" }}>{selectedEmployee.education || ""}{selectedEmployee.status ? ` | Status: ${selectedEmployee.status}` : ""}</span>
                    </>
                  ) : "Pilih karyawan dari data yang tersedia."}
                </div>
              </div>

              {/* B. DATA ABSENSI */}
              <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
                  <div>
                    <strong style={{ color: "#0f172a", fontSize: "13px" }}>B. Data Absensi &amp; Kedisiplinan</strong>
                    <span style={{ fontSize: "11px", color: "#64748b", display: "block" }}>Rekapitulasi kehadiran amil selama masa observasi / evaluasi kerja</span>
                  </div>
                  <span style={{ backgroundColor: "#f0fdf4", color: "#16a34a", border: "1px solid #bbf7d0", padding: "4px 10px", borderRadius: "8px", fontWeight: "bold", fontSize: "11px" }}>
                    ✓ Persentase Kehadiran: {persentaseKehadiran}%
                  </span>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(90px, 1fr))", gap: "8px", textAlign: "center" }}>
                  <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "9px", color: "#64748b", display: "block", fontWeight: "bold", marginBottom: "4px" }}>HARI KERJA</span>
                    <input required min="1" step="1" type="number" value={hariKerja} onChange={(e) => setHariKerja(e.target.value)} style={{ width: "100%", padding: "4px", fontSize: "11px", textAlign: "center", border: "1px solid #cbd5e1", borderRadius: "4px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                  <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "9px", color: "#64748b", display: "block", fontWeight: "bold", marginBottom: "4px" }}>HADIR</span>
                    <input required min="0" step="1" type="number" value={hadir} onChange={(e) => setHadir(e.target.value)} style={{ width: "100%", padding: "4px", fontSize: "11px", textAlign: "center", border: "1px solid #86efac", backgroundColor: "#f0fdf4", color: "#166534", fontWeight: "bold", borderRadius: "4px", boxSizing: "border-box" }} />
                  </div>
                  <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "9px", color: "#64748b", display: "block", fontWeight: "bold", marginBottom: "4px" }}>IZIN</span>
                    <input required min="0" step="1" type="number" value={izin} onChange={(e) => setIzin(e.target.value)} style={{ width: "100%", padding: "4px", fontSize: "11px", textAlign: "center", border: "1px solid #cbd5e1", borderRadius: "4px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                  <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "9px", color: "#64748b", display: "block", fontWeight: "bold", marginBottom: "4px" }}>SAKIT</span>
                    <input required min="0" step="1" type="number" value={sakit} onChange={(e) => setSakit(e.target.value)} style={{ width: "100%", padding: "4px", fontSize: "11px", textAlign: "center", border: "1px solid #cbd5e1", borderRadius: "4px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                  <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "9px", color: "#64748b", display: "block", fontWeight: "bold", marginBottom: "4px" }}>CUTI</span>
                    <input required min="0" step="1" type="number" value={cuti} onChange={(e) => setCuti(e.target.value)} style={{ width: "100%", padding: "4px", fontSize: "11px", textAlign: "center", border: "1px solid #cbd5e1", borderRadius: "4px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} />
                  </div>
                  <div style={{ backgroundColor: "#f8fafc", padding: "8px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "9px", color: "#64748b", display: "block", fontWeight: "bold", marginBottom: "4px" }}>ALPA</span>
                    <input required min="0" step="1" type="number" value={alpa} onChange={(e) => setAlpa(e.target.value)} style={{ width: "100%", padding: "4px", fontSize: "11px", textAlign: "center", border: "1px solid #fca5a5", backgroundColor: "#fef2f2", color: "#991b1b", borderRadius: "4px", boxSizing: "border-box" }} />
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
              <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px", flexWrap: "wrap", gap: "8px" }}>
                  <div>
                    <strong style={{ color: "#0f172a", fontSize: "13px" }}>C. Penilaian Indikator</strong>
                    <span style={{ fontSize: "11px", color: "#64748b", display: "block" }}>Nilai diberikan secara objektif oleh SDA.</span>
                  </div>
                  <div style={{ display: "flex", gap: "8px", fontSize: "11px", flexWrap: "wrap" }}>
                    <span style={{ backgroundColor: "#fff7ed", color: "#c2410c", border: "1px solid #fdba74", padding: "4px 10px", borderRadius: "6px", fontWeight: "bold" }}>Rata-rata: {rataRata} / 10</span>
                    <span style={{ backgroundColor: "#f0fdf4", color: "#16a34a", border: "1px solid #bbf7d0", padding: "4px 10px", borderRadius: "6px", fontWeight: "bold" }}>Persentase: {persentase}%</span>
                  </div>
                </div>
                <div style={{ height: "1px", backgroundColor: "#e2e8f0", margin: "12px 0" }}></div>
                {indicators.length > 0 && Math.abs(totalIndicatorWeight - 100) > 0.001 && (
                  <p style={{ color: "#92400e", fontSize: "10px", margin: "0 0 10px" }}>
                    Total bobot indikator dari server adalah {totalIndicatorWeight}%; asesmen harus memiliki total bobot 100% sebelum diajukan.
                  </p>
                )}

                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {indicatorsLoading && <p role="status" style={{ color: "#64748b" }}>Memuat indikator untuk jenis asesmen ini...</p>}
                  {!indicatorsLoading && !formError && indicators.length === 0 && (
                    <p role="status" style={{ color: "#64748b" }}>Belum ada indikator aktif untuk jenis asesmen {selectedAssessmentType?.name || jenisAsesmen}.</p>
                  )}
                  {indicators.map((indicator, index) => {
                    const score = indicatorScores[indicator.id];
                    const scaleMin = Number(indicator.scale_min ?? 1);
                    const scaleMax = Number(indicator.scale_max ?? 10);

                    return (
                      <div key={indicator.id} style={{ backgroundColor: "#f8fafc", padding: "12px 14px", borderRadius: "8px", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
                        <div style={{ flex: 1, minWidth: "200px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "2px", flexWrap: "wrap" }}>
                            <strong style={{ color: "#0f172a", fontSize: "11px" }}>{index + 1}. {indicator.name || indicator.title}</strong>
                            <span style={{ backgroundColor: "#e2e8f0", color: "#334155", padding: "1px 6px", borderRadius: "4px", fontSize: "9px", fontWeight: "bold" }}>Bobot: {indicator.weight ?? indicator.bobot ?? "—"}</span>
                          </div>
                          <span style={{ fontSize: "10px", color: "#64748b" }}>{indicator.description || indicator.deskripsi || ""}</span>
                          <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Skala: {scaleMin}–{scaleMax}</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: "160px", width: "100%", maxWidth: "220px" }}>
                          <input type="range" min={scaleMin} max={scaleMax} value={score ?? scaleMin} onChange={(e) => handleSliderChange(indicator.id, e.target.value)} style={{ flex: 1, accentColor: "#ff5722", cursor: "pointer" }} />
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
              <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <strong style={{ display: "block", color: "#0f172a", marginBottom: "2px", fontSize: "13px" }}>D. Catatan Hasil Wawancara Deskriptif</strong>
                <span style={{ fontSize: "11px", color: "#64748b", display: "block", marginBottom: "14px" }}>Uraian wawancara mendalam mencakup integritas, nilai AIK, dan kompetensi</span>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "12px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>KOMITMEN TERHADAP ORGANISASI</label>
                    <textarea rows="2" placeholder="Kesediaan waktu, loyalitas, dan dedikasi..." value={wawancara.komitmenOrg} onChange={(e) => setWawancara({ ...wawancara, komitmenOrg: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>DESKRIPSI DIRI &amp; MOTIVASI AMIL</label>
                    <textarea rows="2" placeholder="Kepribadian, karakter, dan motivasi berkhidmat..." value={wawancara.deskripsiDiri} onChange={(e) => setWawancara({ ...wawancara, deskripsiDiri: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>PRESTASI, BAKAT &amp; MINAT</label>
                    <textarea rows="2" placeholder="Pencapaian sebelumnya, keahlian khusus..." value={wawancara.prestasi} onChange={(e) => setWawancara({ ...wawancara, prestasi: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>CARA MENYELESAIKAN MASALAH (PROBLEM SOLVING)</label>
                    <textarea rows="2" placeholder="Pendekatan dalam menghadapi tekanan kerja..." value={wawancara.problemSolving} onChange={(e) => setWawancara({ ...wawancara, problemSolving: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>KERJASAMA TIM &amp; KOMUNIKASI</label>
                    <textarea rows="2" placeholder="Kemampuan berkoordinasi dengan sesama amil..." value={wawancara.kerjasama} onChange={(e) => setWawancara({ ...wawancara, kerjasama: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>PENGETAHUAN AIK, ZISKA &amp; LAZISMU</label>
                    <textarea rows="2" placeholder="Pemahaman fiqih zakat dan Kemuhammadiyahan..." value={wawancara.aik} onChange={(e) => setWawancara({ ...wawancara, aik: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit" }} />
                  </div>
                </div>
              </div>

              {/* E. PSIKOTES & KOGNITIF */}
              <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <strong style={{ display: "block", color: "#0f172a", marginBottom: "2px", fontSize: "13px" }}>E. Hasil Tes Psikotes &amp; Kognitif</strong>
                <span style={{ fontSize: "11px", color: "#64748b", display: "block", marginBottom: "14px" }}>Ringkasan hasil evaluasi psikotes, kognitif, dan Al-Islam</span>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "12px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>DISC PROFILE</label>
                    <input type="text" placeholder="Dominance – Influence" value={psikotes.disc} onChange={(e) => setPsikotes({ ...psikotes, disc: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>TES KREAPLIN / KETELITIAN</label>
                    <input type="text" placeholder="Kategori Baik, Ketelitian 88%" value={psikotes.kreaplin} onChange={(e) => setPsikotes({ ...psikotes, kreaplin: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>TES PENGETAHUAN AIK &amp; TARJIH</label>
                    <input type="text" placeholder="Nilai 85 (Lulus Memuaskan)" value={psikotes.aikTarjih} onChange={(e) => setPsikotes({ ...psikotes, aikTarjih: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box" }} />
                  </div>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", fontSize: "10px" }}>TES KOGNITIF &amp; ANALITIS</label>
                    <input type="text" placeholder="Nilai 82 (Logika Teruji)" value={psikotes.kognitif} onChange={(e) => setPsikotes({ ...psikotes, kognitif: e.target.value })} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box" }} />
                  </div>
                </div>
              </div>

              {/* F. BUKTI DOKUMEN PENDUKUNG */}
              <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
                  <div>
                    <strong style={{ color: "#0f172a", fontSize: "13px" }}>F. Bukti / Dokumen Pendukung — draft lokal ({uploadedFiles.length})</strong>
                    <span style={{ fontSize: "11px", color: "#64748b", display: "block" }}>Pilihan berkas hanya ditampilkan di browser dan belum tersimpan di server.</span>
                  </div>
                  <label htmlFor="file-upload-input" style={{ backgroundColor: "white", border: "1px solid #cbd5e1", padding: "5px 12px", borderRadius: "6px", fontWeight: "bold", fontSize: "11px", cursor: "pointer", color: "#334155" }}>
                    Pilih Berkas (Draft Lokal)
                  </label>
                  <input
                    id="file-upload-input"
                    type="file"
                    multiple
                    onChange={(e) => {
                      const files = Array.from(e.target.files);
                      const newFileList = files.map((f) => ({
                        name: f.name,
                        size: (f.size / (1024 * 1024)).toFixed(1) + " MB",
                        date: new Date().toISOString().split("T")[0],
                      }));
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
                      <div key={idx} style={{ border: "1px solid #e2e8f0", padding: "10px 14px", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#f8fafc", flexWrap: "wrap", gap: "8px" }}>
                        <div>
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
              <div style={{ backgroundColor: "white", borderRadius: "10px", padding: "18px 20px", border: "1px solid #e2e8f0", textAlign: "left" }}>
                <strong style={{ display: "block", color: "#0f172a", marginBottom: "2px", fontSize: "13px" }}>G. Catatan Kesimpulan &amp; Rekomendasi SDA</strong>
                <span style={{ fontSize: "11px", color: "#64748b", display: "block", marginBottom: "10px" }}>Uraian argumen dan rekomendasi resmi untuk pertimbangan Kepala Divisi dan Manager Eksekutif</span>
                <textarea rows="3" placeholder="Tuliskan catatan pertimbangan SDA..." value={catatanSda} onChange={(e) => setCatatanSda(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "11px", boxSizing: "border-box", fontFamily: "inherit" }} />
              </div>

              {/* TOMBOL AKSI BAWAH */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingBottom: "30px", flexWrap: "wrap" }}>
                <button type="button" onClick={() => navigate("/dashboard")} style={{ backgroundColor: "white", border: "1px solid #cbd5e1", color: "#475569", padding: "8px 20px", borderRadius: "20px", fontWeight: "bold", cursor: "pointer", fontSize: "11px" }}>
                  Batal
                </button>
                <button type="button" disabled={isSaving} onClick={handleSimpanDraft} style={{ backgroundColor: "white", border: "1px solid #cbd5e1", color: "#334155", padding: "8px 20px", borderRadius: "20px", fontWeight: "bold", cursor: "pointer", fontSize: "11px" }}>
                  {isSaving ? "Menyimpan..." : createdAssessmentId ? "Simpan Sebagai Draft" : "Buat / lanjutkan draft"}
                </button>
                <button type="button" onClick={handleSubmitKeKadiv} disabled={isSaving || employeesLoading} style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "8px 24px", borderRadius: "20px", fontWeight: "bold", cursor: "pointer", fontSize: "11px" }}>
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
