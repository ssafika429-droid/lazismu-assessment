import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import AssessmentQuestionnairePanel from "../../components/AssessmentQuestionnairePanel";
import AssessmentFilesPanel from "../../components/AssessmentFilesPanel";
import PenilaianSections from "../../components/PenilaianSections";
import { FormToc } from "./kelola/shared";
import PenilaianLanding from "./PenilaianLanding";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import { getApiErrorItems } from "../../services/apiErrors";
import Alert from "../../components/Alert";
import "../../styles/global.css";
import "../../styles/question-bank.css";
import "../../styles/kelola-asesmen.css";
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
import { findAssessmentObjectByCode, kelolaPathFor } from "../../services/assessmentObjects";
import { getParticipantScope } from "../../services/participantScope";
import { getEmployeeStatusLabel, uniqueStatusLabels } from "../../services/employeeStatus";
import {
  buildAttendancePayload,
  calculateAttendancePercentage,
  formatAttendancePercentage,
  isAttendanceRequired,
  readSavedAttendance,
  shouldSkipAttendance,
  validateAttendancePercentage,
} from "../../services/attendance";
import {
  SDA_CONCLUSION_MAX_LENGTH,
  buildConclusionSaveFailureMessage,
  formatConclusionLength,
  hasConclusionChanged,
  normalizeConclusion,
  readSavedConclusion,
} from "../../services/sdaConclusion";

// Halaman /penilaian: mulai dari layar pemilihan tindakan. Komponen formulir (beserta seluruh
// pemuatan data dan state-nya) baru dirender setelah pengguna memilih tindakan.
export default function FormPenilaian() {
  const [action, setAction] = useState(null);
  if (!action) return <PenilaianLanding onChoose={setAction} />;
  return <PenilaianForm action={action} />;
}

function PenilaianForm({ action }) {
  const navigate = useNavigate();
  const location = useLocation();

  const selectedAmilFromState = action.record || {};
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
  // Asesmen yang sudah ada (Edit/Lanjutkan/Perbaiki) memakai peserta dari datanya sendiri:
  // daftar karyawan tidak perlu diambil dari server dan tidak ada yang perlu ditunggu.
  const isNewAction = action.kind === "new";
  const openedEmployee = !isNewAction ? action.record?.employee : null;
  const [employees, setEmployees] = useState(() => (openedEmployee?.id != null ? [{
    ...openedEmployee,
    name: openedEmployee.name || openedEmployee.nama || "",
    position: openedEmployee.position || "",
    division: openedEmployee.division?.name || openedEmployee.division_name || "",
  }] : []));
  const [employeesLoading, setEmployeesLoading] = useState(() => isNewAction || openedEmployee?.id == null);
  const [employeeSearch, setEmployeeSearch] = useState(initialEmployeeSearch);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [formIssues, setFormIssues] = useState([]);
  // Bagian yang bermasalah setelah validasi; dipakai untuk penanda merah (aria-invalid) pada field.
  const [issueKeys, setIssueKeys] = useState([]);
  // Beberapa pesan validasi (HTTP 422) dari server, ditampilkan sebagai daftar.
  const [serverErrorItems, setServerErrorItems] = useState([]);
  const [assessmentMode, setAssessmentMode] = useState(null);
  const questionnaireRef = useRef(null);
  const requiresQuestionBankRef = useRef(false);
  const submissionLock = useRef(false);
  const prefetchedAssessmentRef = useRef(null);
  const [createdAssessmentId, setCreatedAssessmentId] = useState(null);
  // Status asesmen yang sedang diisi (DRAFT atau PERLU_REVISI); menentukan kewajiban "Alasan revisi".
  const [editableStatus, setEditableStatus] = useState("DRAFT");
  // Asesmen DRAFT/PERLU_REVISI yang sudah ada untuk peserta+jenis terpilih (menentukan label tombol awal).
  const [existingLookup, setExistingLookup] = useState({ key: "", value: null });
  const [loadedAssessment, setLoadedAssessment] = useState(null);
  const [editLoadState, setEditLoadState] = useState(
    ["DRAFT", "PERLU_REVISI"].includes(selectedAmilFromState.status) && selectedAmilFromState.assessment_code ? "loading" : "idle",
  );

  const [pilihAmil, setPilihAmil] = useState(
    /^\d+$/.test(String(initialEmployeeId))
      ? String(initialEmployeeId)
      : "",
  );
  const requestedAssessmentType = action.typeLocked ? action.typeCode : undefined;
  const [jenisAsesmen, setJenisAsesmen] = useState(getAssessmentTypeCode(action.typeCode));
  const returnTo = location.state?.from || (
    jenisAsesmen === "STUDI_KONTRAK"
      ? "/karyawan-kontrak"
      : jenisAsesmen === "PROMOSI_KADIV"
        ? "/promosi-kadiv"
        : jenisAsesmen === "PROMOSI_MANAGER"
          ? "/promosi-manager"
          : "/rekrutmen"
  );
  const assessmentTypeCode = getAssessmentTypeCode(jenisAsesmen);
  const employeeScope = getParticipantScope(assessmentTypeCode);
  const {
    configuration: publishedConfiguration,
    status: publishedConfigurationStatus,
    assessmentTypeId: publishedAssessmentTypeId,
    assessmentTypes,
    httpStatus: publishedConfigurationHttpStatus,
    reload: reloadPublishedConfiguration,
  } = usePublishedQuestionBank(jenisAsesmen, { enabled: isNewAction });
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

  const [hariKerja, setHariKerja] = useState("");
  const [hadir, setHadir] = useState("");
  const [izin, setIzin] = useState("");
  const [sakit, setSakit] = useState("");
  const [cuti, setCuti] = useState("");
  const [alpa, setAlpa] = useState("");
  // Dinas Luar tidak punya isian di formulir; nilainya dibaca dari data absensi yang
  // sudah tersimpan agar ikut dihitung dan tidak tertimpa 0 saat disimpan ulang.
  const [savedBusinessTripDays, setSavedBusinessTripDays] = useState(0);

  const [indicatorScores, setIndicatorScores] = useState({});

  const [wawancara, setWawancara] = useState({
    komitmenOrg: "",
    deskripsiDiri: "",
    prestasi: "",
    problemSolving: "",
    kerjasama: "",
    aik: ""
  });

  // Catatan wawancara bawaan lama hanya ditampilkan bila asesmen ini sudah punya isi tersimpan.
  const [hasLegacyInterview, setHasLegacyInterview] = useState(false);

  const [psikotes, setPsikotes] = useState({
    disc: "",
    kreaplin: "",
    aikTarjih: "",
    kognitif: ""
  });

  const [catatanSda, setCatatanSda] = useState("");
  const [conclusionState, setConclusionState] = useState({ status: "idle", saved: "" });
  const [targetPosition, setTargetPosition] = useState("");
  const [savedTargetPosition, setSavedTargetPosition] = useState("");

  const scoreValues = indicators.map((indicator) => indicatorScores[indicator.id]);
  const hasAllScores = indicators.length > 0 && scoreValues.every((score) => Number.isInteger(score));
  const avgSkor = hasAllScores ? (scoreValues.reduce((sum, score) => sum + score, 0) / scoreValues.length).toFixed(1) : "—";
  const persentaseSkor = hasAllScores ? (Number(avgSkor) * 10).toFixed(0) : "—";
  const totalIndicatorWeight = indicators.reduce(
    (sum, indicator) => sum + (Number.parseFloat(String(indicator.weight ?? indicator.bobot ?? "0").replace("%", "")) || 0),
    0,
  );
  const persentaseKehadiran = calculateAttendancePercentage({
    workDays: hariKerja,
    present: hadir,
    permit: izin,
    sick: sakit,
    businessTrip: savedBusinessTripDays,
  });
  const selectedEmployee = useMemo(
    () => employees.find((employee) => String(employee.id) === pilihAmil),
    [employees, pilihAmil],
  );
  const visibleFormError =
    formError || (assessmentMode === "LEGACY" ? indicatorError : "");

  // Isi ulang periode dan absensi dari data yang sudah tersimpan. Hanya kolom yang masih
  // kosong yang diisi, sehingga ketikan pengguna tidak tertimpa.
  const fillSavedAttendance = useCallback((responseBody) => {
    const saved = responseBody?.data;
    if (!saved || typeof saved !== "object") return;
    const keep = (value) => (current) => {
      if (String(current ?? "").trim() !== "") return current;
      return value === null || value === undefined ? current : String(value);
    };
    setPeriodePenilaian(keep(saved.period_name));
    setHariKerja(keep(saved.work_days));
    setHadir(keep(saved.present_days));
    setIzin(keep(saved.permit_days));
    setSakit(keep(saved.sick_days));
    setCuti(keep(saved.leave_days));
    setAlpa(keep(saved.alpha));
  }, []);

  // Draft dibuka lewat tombol Edit: muat periode dan absensinya agar tidak perlu diketik ulang.
  const editedDraftId = ["DRAFT", "PERLU_REVISI"].includes(selectedAmilFromState.status) && selectedAmilFromState.assessment_code
    ? Number(selectedAmilFromState.id)
    : null;
  useEffect(() => {
    if (!Number.isInteger(editedDraftId) || editedDraftId <= 0) return undefined;
    let active = true;
    assessmentService
      .getAttendance(editedDraftId)
      .then((response) => {
        if (!active) return;
        setSavedBusinessTripDays(readSavedAttendance(response?.data)?.businessTripDays ?? 0);
        fillSavedAttendance(response?.data);
      })
      .catch(() => {
        // Belum ada absensi tersimpan: formulir tetap kosong dan diisi manual.
      });
    return () => {
      active = false;
    };
  }, [editedDraftId, fillSavedAttendance]);

  useEffect(() => {
    // Asesmen yang dibuka lewat Edit sudah dimuat absensinya oleh efek di atas (tanpa request ganda).
    if (!createdAssessmentId || createdAssessmentId === editedDraftId) return undefined;
    let active = true;
    assessmentService
      .getAttendance(createdAssessmentId)
      .then((response) => {
        if (active) {
          setSavedBusinessTripDays(readSavedAttendance(response?.data)?.businessTripDays ?? 0);
          fillSavedAttendance(response?.data);
        }
      })
      .catch(() => {
        // Pratinjau tetap memakai 0. Saat menyimpan, nilai dibaca ulang dari server.
      });
    return () => {
      active = false;
    };
  }, [createdAssessmentId, editedDraftId, fillSavedAttendance]);

  // Hasil psikotes dan catatan wawancara yang sudah tersimpan dimuat saat draft dilanjutkan.
  // Hanya kolom yang masih kosong diisi, agar ketikan pengguna tidak tertimpa dan nilai lama tidak terhapus saat disimpan ulang.
  useEffect(() => {
    if (!createdAssessmentId) return undefined;
    let active = true;
    const fillBlank = (setter, mapping, source) => {
      if (!source || typeof source !== "object") return;
      setter((current) => {
        const next = { ...current };
        Object.entries(mapping).forEach(([field, apiKey]) => {
          const value = source[apiKey];
          if (!String(current[field] ?? "").trim() && value !== null && value !== undefined) next[field] = String(value);
        });
        return next;
      });
    };
    assessmentService
      .getTest(createdAssessmentId)
      .then((response) => {
        if (!active) return;
        fillBlank(setPsikotes, { disc: "disc_result", kreaplin: "kreaplin_result", aikTarjih: "aik_result", kognitif: "cognitive_result" }, response?.data?.data);
      })
      .catch(() => {});
    assessmentService
      .getInterview(createdAssessmentId)
      .then((response) => {
        if (!active) return;
        const saved = response?.data?.data;
        if (saved && ["commitment", "self_description", "achievements", "problem_solving", "teamwork", "aik_knowledge"].some((key) => String(saved[key] ?? "").trim())) {
          setHasLegacyInterview(true);
        }
        fillBlank(setWawancara, { komitmenOrg: "commitment", deskripsiDiri: "self_description", prestasi: "achievements", problemSolving: "problem_solving", kerjasama: "teamwork", aik: "aik_knowledge" }, saved);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [createdAssessmentId]);

  // G. Catatan kesimpulan SDA yang sudah tersimpan dimuat dulu. Sampai selesai dimuat,
  // kotak catatan dikunci dan catatan tidak dikirim, agar catatan lama tidak terhapus.
  useEffect(() => {
    if (!createdAssessmentId) return undefined;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setConclusionState({ status: "loading", saved: "" });
      setCatatanSda("");
    });
    // Asesmen yang dibuka lewat Edit sudah diambil sekali oleh pemuat di bawah: pakai ulang, tanpa request ganda.
    const prefetched = prefetchedAssessmentRef.current;
    const source = prefetched?.id === createdAssessmentId
      ? Promise.resolve({ data: { data: prefetched } })
      : assessmentService.get(createdAssessmentId);
    source
      .then((response) => {
        if (!active) return;
        const saved = readSavedConclusion(response?.data);
        if (!saved.ok) {
          setConclusionState({ status: "error", saved: "" });
          return;
        }
        setConclusionState({ status: "ready", saved: saved.value });
        const savedTarget = response?.data?.data?.promotion_detail?.proposed_position ?? "";
        setTargetPosition(savedTarget);
        setSavedTargetPosition(savedTarget);
        // Kotak catatan terkunci sampai tahap ini, jadi isi server selalu menjadi isi awal.
        setCatatanSda(saved.value);
      })
      .catch(() => {
        if (active) setConclusionState({ status: "error", saved: "" });
      });
    return () => {
      active = false;
    };
  }, [createdAssessmentId]);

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

  // Tombol Edit pada DRAFT/PERLU_REVISI: langsung memuat asesmen lama (ID, snapshot, jawaban,
  // dokumen, catatan revisi) tanpa menunggu tombol apa pun dan tanpa pernah membuat asesmen baru.
  useEffect(() => {
    if (!editedDraftId || editedDraftId <= 0) return undefined;
    let active = true;
    (async () => {
      try {
        const detail = await assessmentService.get(editedDraftId);
        const data = detail?.data?.data ?? {};
        if (!["DRAFT", "PERLU_REVISI"].includes(data.status)) {
          throw Object.assign(new Error(
            `Asesmen ${data.assessment_code ?? `#${editedDraftId}`} berstatus ${data.status ?? "tidak diketahui"} dan tidak dapat diedit lagi. Gunakan Lihat detail.`,
          ), { notEditable: true });
        }
        requiresQuestionBankRef.current = false;
        // Mode questionnaire dilaporkan oleh panel pertanyaan sendiri (onModeChange): tidak perlu request tambahan.
        if (!active) return;
        prefetchedAssessmentRef.current = data;
        setLoadedAssessment(data);
        setEditableStatus(data.status);
        setCreatedAssessmentId(editedDraftId);
        setEditLoadState("ready");
      } catch (error) {
        if (!active) return;
        setEditLoadState("error");
        setFormError(
          error.notEditable
            ? error.message
            : error.response
              ? getApiErrorMessage(error, "Asesmen yang akan diedit belum dapat dimuat.")
              : (error.message || "Asesmen yang akan diedit belum dapat dimuat."),
        );
      }
    })();
    return () => { active = false; };
  }, [editedDraftId]);

  // Label tombol awal mengikuti asesmen yang sudah ada: Buat draft / Lanjutkan draft / Perbaiki asesmen.
  useEffect(() => {
    const employeeId = Number(pilihAmil);
    if (!isNewAction || createdAssessmentId || !Number.isInteger(employeeId) || employeeId <= 0) return undefined;
    const key = `${employeeId}:${assessmentTypeCode}`;
    let active = true;
    Promise.all(
      ["DRAFT", "PERLU_REVISI"].map((status) => assessmentService.list({
        employee_id: employeeId, assessment_type: assessmentTypeCode, status, per_page: 100,
      })),
    )
      .then((responses) => {
        if (!active) return;
        const found = responses.flatMap((response) => unwrapApiList(response?.data))
          .filter((item) => ["DRAFT", "PERLU_REVISI"].includes(item.status)
            && Number(item.employee?.id ?? item.employee_id) === employeeId);
        setExistingLookup({ key, value: found[0] ? { id: found[0].id, status: found[0].status } : null });
      })
      .catch(() => { if (active) setExistingLookup({ key, value: null }); });
    return () => { active = false; };
  }, [pilihAmil, assessmentTypeCode, createdAssessmentId, isNewAction]);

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
    if (!isNewAction && openedEmployee?.id != null) return undefined;
    let active = true;
    // Hanya karyawan yang statusnya masuk cakupan jenis asesmen terpilih yang ditampilkan.
    employeeService.options({
      search: employeeSearch.trim() || undefined,
      assessment_type: employeeScope ? employeeScope.code : undefined,
      per_page: 100,
    })
      .then((employeeResponse) => {
        const list = unwrapApiList(employeeResponse.data).map((employee) => ({
          ...employee,
          name: employee.name || employee.nama || "",
          position: employee.position || "",
          division: employee.division?.name || employee.division_name || "",
        }));
        if (!active) return;
        const editedEmployee = selectedAmilFromState.employee;
        if (
          editedDraftId
          && editedEmployee?.id != null
          && !list.some((employee) => String(employee.id) === String(editedEmployee.id))
        ) {
          // Peserta asesmen yang sedang diedit tetap tampil walau status karyawannya sudah di luar cakupan daftar.
          list.unshift({
            ...editedEmployee,
            name: editedEmployee.name || editedEmployee.nama || "",
            position: editedEmployee.position || "",
            division: editedEmployee.division?.name || editedEmployee.division_name || "",
          });
        }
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
  }, [employeeSearch, initialEmployeeId, employeeScope, editedDraftId, selectedAmilFromState.employee, isNewAction, openedEmployee?.id]);

  // Indikator hanya dipakai untuk pratinjau formulir baru dan alur lama (LEGACY); asesmen berbasis
  // snapshot Question Bank yang dibuka kembali tidak membutuhkannya.
  const needsIndicators = isNewAction || assessmentMode === "LEGACY";
  useEffect(() => {
    if (!needsIndicators) return undefined;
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
  }, [assessmentTypeCode, needsIndicators]);

  // Satu pesan 422 tampil apa adanya; beberapa pesan tampil sebagai daftar terstruktur.
  const serverValidationMessage = (error, fallback) => {
    const items = getApiErrorItems(error);
    if (items.length > 1) {
      setServerErrorItems(items);
      return "Penilaian belum berhasil disimpan. Server menemukan beberapa isian yang perlu diperbaiki:";
    }
    return getApiErrorMessage(error, fallback);
  };

  const focusField = (id) => {
    const element = document.getElementById(id);
    if (!element) return;
    element.scrollIntoView?.({ block: "center", behavior: "smooth" });
    element.focus?.({ preventScroll: true });
  };
  const isFieldInvalid = (key, empty) => issueKeys.includes(key) && empty;

  const persistAssessmentOnce = async (status) => {
    setFormError("");
    setFormSuccess("");
    setFormIssues([]);
    setIssueKeys([]);
    setServerErrorItems([]);
    let activeAssessmentId = createdAssessmentId;

    // Kumpulkan semua bagian yang belum lengkap sekaligus agar pengguna tidak memperbaiki satu per satu.
    // Bila hanya satu masalah, pesan tunggal yang sudah ada tetap dipakai di bawah.
    {
      const issues = [];
      const employeeCheck = Number(pilihAmil);
      if (!Number.isInteger(employeeCheck) || employeeCheck <= 0) {
        issues.push({ key: "employee", label: "Identitas peserta: pilih karyawan yang dinilai.", target: "pn-field-employee" });
      }
      const skipPeriod = Boolean(createdAssessmentId)
        && shouldSkipAttendance(assessmentTypeCode, [hariKerja, hadir, izin, sakit, cuti, alpa]);
      if (!periodePenilaian.trim() && !skipPeriod) {
        issues.push({ key: "period", label: "Periode penilaian wajib diisi.", target: "pn-field-period" });
      }
      if (!shouldSkipAttendance(assessmentTypeCode, [hariKerja, hadir, izin, sakit, cuti, alpa])) {
        const attendanceMessage = validateAssessmentForm({
          employeeId: 1,
          period: "-",
          attendance: { workDays: hariKerja, present: hadir, permission: izin, sick: sakit, leave: cuti, absent: alpa },
          scores: {},
          requireDatabaseId: true,
          requireScores: false,
          attendanceRequired: isAttendanceRequired(assessmentTypeCode),
        });
        if (attendanceMessage) issues.push({ key: "attendance", label: `Data kehadiran: ${attendanceMessage}`, target: "pn-field-att-0" });
      }
      const promotionType = assessmentTypeCode === "PROMOSI_KADIV" || assessmentTypeCode === "PROMOSI_MANAGER";
      if (promotionType && status === "submitted" && targetPosition.trim() === "") {
        issues.push({ key: "target", label: "Jabatan tujuan promosi wajib diisi.", target: "jabatan-tujuan" });
      }
      if (issues.length >= 1) {
        setIssueKeys(issues.map((issue) => issue.key));
        setFormIssues(issues);
        return;
      }
    }

    const employeeId = Number(pilihAmil);
    if (!Number.isInteger(employeeId) || employeeId <= 0) {
      setFormError("Pilih karyawan dengan ID database yang valid.");
      return;
    }
    // Periode hanya tersimpan bersama data absensi. Pada asesmen yang sudah ada dan tanpa absensi
    // (Rekrutmen), periode tidak ada yang dimuat ulang sehingga tidak boleh menghalangi simpan/ajukan.
    const periodOptional = Boolean(createdAssessmentId)
      && shouldSkipAttendance(assessmentTypeCode, [hariKerja, hadir, izin, sakit, cuti, alpa]);
    if (!periodePenilaian.trim() && !periodOptional) {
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
        // Asesmen yang dikembalikan reviewer (PERLU_REVISI) harus dilanjutkan, bukan dibuatkan asesmen baru.
        const editableResponses = await Promise.all(
          ["DRAFT", "PERLU_REVISI"].map((status) =>
            assessmentService.list({
              employee_id: employeeId,
              assessment_type: assessmentTypeCode,
              status,
              per_page: 100,
            }),
          ),
        );
        const existingDrafts = [...new Map(editableResponses.flatMap((response) => unwrapApiList(response.data)).map((item) => [item.id, item])).values()].filter(
          (item) =>
            ["DRAFT", "PERLU_REVISI"].includes(item.status) &&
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
          setEditableStatus(existingDrafts[0].status === "PERLU_REVISI" ? "PERLU_REVISI" : "DRAFT");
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
              ? "Asesmen baru belum dapat dibuat karena formulir objek ini belum diterbitkan. Terbitkan formulirnya di Kelola Asesmen."
              : publishedConfigurationStatus === "unsupported"
                ? "Jenis asesmen ini belum terdaftar di database. Asesmen baru tidak dapat dialihkan ke alur legacy."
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
                ? serverValidationMessage(error, "Gagal memulai asesmen.")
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
      present: hadir,
      permission: izin,
      sick: sakit,
      leave: cuti,
      absent: alpa,
    };
    const validationMessage = validateAssessmentForm({
      employeeId: pilihAmil,
      period: periodePenilaian.trim() ? periodePenilaian : (periodOptional ? "-" : ""),
      attendance,
      scores,
      requireDatabaseId: true,
      requireScores:
        status !== "draft" && activeMode !== "QUESTION_BANK",
      attendanceRequired: isAttendanceRequired(assessmentTypeCode),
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

    const isPromotion = assessmentTypeCode === "PROMOSI_KADIV" || assessmentTypeCode === "PROMOSI_MANAGER";
    const trimmedTarget = targetPosition.trim();
    if (isPromotion && status === "submitted" && trimmedTarget === "") {
      setFormError("Jabatan tujuan wajib diisi sebelum pengajuan Promosi dikirim.");
      return;
    }

    const conclusionChanged = hasConclusionChanged(catatanSda, conclusionState.saved);
    if (conclusionChanged && conclusionState.status !== "ready") {
      setFormError(
        conclusionState.status === "loading"
          ? "Catatan kesimpulan SDA yang tersimpan masih dimuat. Tunggu sebentar, lalu simpan lagi."
          : "Catatan kesimpulan SDA yang tersimpan belum berhasil dimuat. Muat ulang halaman sebelum menyimpan catatan.",
      );
      return;
    }

    setIsSaving(true);
    try {
      // B. Absensi: baca data yang sudah tersimpan dulu (Dinas Luar), lalu periksa
      // batas 100% dengan rumus backend sebelum ada data yang disimpan.
      // Rekrutmen: absensi tidak wajib; bila kosong seluruhnya, bagian ini dilewati.
      let attendancePayload = null;
      if (!shouldSkipAttendance(assessmentTypeCode, [hariKerja, hadir, izin, sakit, cuti, alpa])) {
        const savedAttendance = readSavedAttendance(
          (await assessmentService.getAttendance(activeAssessmentId))?.data,
        );
        setSavedBusinessTripDays(savedAttendance?.businessTripDays ?? 0);
        const attendanceLimitMessage = validateAttendancePercentage({
          workDays: hariKerja,
          present: hadir,
          permit: izin,
          sick: sakit,
          businessTrip: savedAttendance?.businessTripDays ?? 0,
        });
        if (attendanceLimitMessage) {
          setFormError(attendanceLimitMessage);
          return;
        }
        attendancePayload = buildAttendancePayload({
          workDays: hariKerja,
          present: hadir,
          permit: izin,
          sick: sakit,
          leave: cuti,
          absent: alpa,
          periodName: periodePenilaian,
          saved: savedAttendance,
        });
      }

      if (activeMode === "QUESTION_BANK") {
        if (!questionnaireRef.current) {
          throw new Error("Panel pertanyaan asesmen belum siap.");
        }
        await questionnaireRef.current.saveAnswers({
          validateRequired: status === "submitted",
        });
      }

      if (attendancePayload) {
        await assessmentService.saveAttendance(activeAssessmentId, attendancePayload);
      }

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

      // Jabatan tujuan promosi (tanpa isian otomatis; hanya yang diketik SDA).
      if (isPromotion && trimmedTarget !== "" && trimmedTarget !== savedTargetPosition) {
        await assessmentService.savePromotion(activeAssessmentId, trimmedTarget);
        setSavedTargetPosition(trimmedTarget);
      }

      // G. Catatan Kesimpulan SDA disimpan paling akhir, setelah data asesmen dan absensi
      // tersimpan dan sebelum asesmen dikirim. Jika hanya catatan yang gagal, sebutkan
      // dengan jelas bagian yang sudah tersimpan, dan jangan kirim asesmen ke Kadiv.
      if (conclusionChanged) {
        const conclusion = normalizeConclusion(catatanSda);
        try {
          await assessmentService.saveConclusion(activeAssessmentId, conclusion);
        } catch (error) {
          setFormError(
            buildConclusionSaveFailureMessage({
              assessmentId: activeAssessmentId,
              reason: error.response
                ? getApiErrorMessage(error, "Gagal menyimpan Catatan Kesimpulan SDA.")
                : error.message,
              submitting: status === "submitted",
            }),
          );
          return;
        }
        setConclusionState({ status: "ready", saved: conclusion ?? "" });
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
              : editableStatus === "PERLU_REVISI"
                ? `Penilaian #${activeAssessmentId} berhasil diajukan ulang ke Kadiv.`
                : `Penilaian #${activeAssessmentId} berhasil dikirim ke Kadiv.`,
        },
      });
    } catch (error) {
      const message = error.response
        ? error.response.status === 409
          ? "Data asesmen berubah atau tidak dapat disimpan pada status saat ini. Muat ulang asesmen dan coba lagi."
          : serverValidationMessage(error, "Gagal menyimpan penilaian.")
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

  const assessmentObject = findAssessmentObjectByCode(assessmentTypeCode);
  const objectName = assessmentObject?.name ?? selectedAssessmentType?.name ?? jenisAsesmen;
  const typeLocked = Boolean(requestedAssessmentType);
  const formUnavailable = !createdAssessmentId
    && ["missing", "unsupported"].includes(publishedConfigurationStatus);
  const publishedOn = publishedConfiguration?.published_at
    ? new Date(publishedConfiguration.published_at).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })
    : null;
  const previewPoints = (() => {
    const items = publishedConfiguration?.items ?? [];
    const map = new Map();
    items
      .filter((item) => item.question_version?.response_type === "SCORE")
      .forEach((item) => {
        const indicatorId = item.indicator_id ?? item.indicator?.id ?? "none";
        const indicator = indicators.find((entry) => String(entry.id) === String(indicatorId)) ?? item.indicator;
        if (!map.has(indicatorId)) {
          map.set(indicatorId, { key: String(indicatorId), name: indicator?.name ?? "Tanpa poin", weight: indicator?.weight ?? null, questions: [] });
        }
        map.get(indicatorId).questions.push({
          id: item.id,
          prompt: item.question_version?.prompt,
          required: Boolean(item.is_required),
          min: item.question_version?.scale_min,
          max: item.question_version?.scale_max,
          value: "",
        });
      });
    return [...map.values()];
  })();
  const previewEssays = (publishedConfiguration?.items ?? [])
    .filter((item) => item.question_version?.response_type === "TEXT")
    .map((item) => ({ id: item.id, prompt: item.question_version?.prompt, required: Boolean(item.is_required), value: "" }));

  const existingEditable = !createdAssessmentId && existingLookup.key === `${Number(pilihAmil)}:${assessmentTypeCode}`
    ? existingLookup.value
    : null;
  const isRevision = Boolean(createdAssessmentId) && editableStatus === "PERLU_REVISI";
  const isEditing = Boolean(createdAssessmentId) && editedDraftId === createdAssessmentId;
  const isContinuing = isEditing && !isRevision && action.kind === "continue";
  const startLabel = existingEditable?.status === "PERLU_REVISI"
    ? "Perbaiki asesmen"
    : existingEditable ? "Lanjutkan draft" : "Buat draft";
  const saveLabel = !createdAssessmentId
    ? startLabel
    : isRevision || (isEditing && !isContinuing) ? "💾 Simpan perubahan" : "💾 Simpan Draft";
  const submitLabel = isRevision ? "Ajukan ulang ke Kadiv" : "Submit Penilaian ke Kadiv";
  const assessmentRef = loadedAssessment?.assessment_code ?? selectedAmilFromState.assessment_code;
  const revisionReview = [loadedAssessment?.division_review, loadedAssessment?.manager_decision]
    .filter((review) => review?.decision === "REVISION")
    .sort((a, b) => String(a.reviewed_at ?? "").localeCompare(String(b.reviewed_at ?? "")))
    .pop();
  const showDetail = () => navigate("/detail-asesmen", {
    state: { amil: { ...selectedAmilFromState, id: createdAssessmentId }, from: returnTo },
  });

  const actionButtons = (
    <>
      <button type="button" className="btn" disabled={isSaving || editLoadState === "loading"} onClick={handleSaveDraft}>
        {isSaving ? "Menyimpan..." : saveLabel}
      </button>
      <button type="button" className="btn primary" disabled={isSaving || employeesLoading || editLoadState === "loading"} onClick={handleSubmitToKadiv}>
        {isSaving ? "Memproses..." : createdAssessmentId ? submitLabel : "Buat draft untuk mulai"}
      </button>
    </>
  );

  return (
    <div className="qb-shell">
      <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <main className="qb-main">
        <NavbarHeader
          breadcrumbText={<>Lazismu &gt; SDA / Penilai &gt; Penilaian SDA &gt; <strong>{objectName}</strong></>}
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
        />
        <div className="ka">
          <div className="obj-head">
            <div>
              <span className="obj-badge">Objek: {objectName}</span>
              <h1 style={{ marginTop: 8 }}>Penilaian SDA {objectName}</h1>
              <p>
                Diisi SDA. Struktur poin, bobot, dan pertanyaan <b>tidak dapat diubah dari halaman ini</b>; formulir hanya
                diambil dari Formulir Asesmen {objectName} yang diterbitkan.
              </p>
            </div>
            <div className="row" aria-label="Pilih peserta">
              <button type="button" className="btn small" onClick={() => navigate(-1)}>← Kembali</button>
            </div>
          </div>

          {formIssues.length > 0 && (
            <Alert
              variant="warning"
              focusOnShow
              title={`Penilaian belum dapat disimpan atau dikirim. Masih ada ${formIssues.length} bagian yang perlu dilengkapi:`}
              items={formIssues.map((issue) => ({ label: issue.label, onClick: () => focusField(issue.target) }))}
            >
              Silakan lengkapi bagian tersebut, lalu simpan atau kirim kembali.
            </Alert>
          )}
          {visibleFormError && (
            <Alert
              variant={/gagal|belum selesai|tidak dapat disimpan|berubah|belum berhasil/i.test(visibleFormError) ? "error" : "warning"}
              items={serverErrorItems}
              focusOnShow
            >
              {visibleFormError}
            </Alert>
          )}
          {formSuccess && <Alert variant="success" focusOnShow onClose={() => setFormSuccess("")}>{formSuccess}</Alert>}

          {!createdAssessmentId && publishedConfigurationStatus === "ready" && (
            <Alert variant="info" role="note">
              Memakai <b>Formulir Asesmen {objectName} versi {publishedConfiguration?.version_number}</b>
              {publishedOn ? ` (terbit ${publishedOn})` : ""}. Saat draft dibuat, isi formulir disalin sebagai snapshot dan tidak
              berubah walau ada versi baru. Perubahan struktur hanya melalui <b>Kelola Asesmen › {objectName}</b>.
            </Alert>
          )}
          {editLoadState === "loading" && !createdAssessmentId && (
            <p className="sub" role="status" style={{ marginBottom: 14 }}>Memuat asesmen {assessmentRef ?? ""}…</p>
          )}
          {createdAssessmentId && (isRevision || isEditing) && (
            <Alert variant={isRevision ? "warning" : "info"} role="note" aria-label="Konteks asesmen">
              <span>
                <b>{isRevision ? "Perbaiki asesmen" : isContinuing ? "Lanjutkan draft" : "Edit asesmen"} {assessmentRef ?? ""} (#{createdAssessmentId})</b>
                {periodePenilaian ? ` — periode ${periodePenilaian}` : ""}.
                {isRevision && revisionReview && (
                  <>
                    {" "}Catatan revisi{revisionReview.reviewer_name ? ` dari ${revisionReview.reviewer_name}` : ""}: <i>{revisionReview.note || "(tanpa catatan)"}</i>.
                  </>
                )}
                {isRevision && " Setelah diperbaiki, pengajuan ulang masuk kembali ke review Kadiv, lalu Manager."}
                {" "}
                <button type="button" className="btn small" onClick={showDetail}>Lihat detail</button>
              </span>
            </Alert>
          )}
          {createdAssessmentId && (
            <Alert variant="info" role="note">
              Asesmen #{createdAssessmentId} memakai <b>snapshot Formulir Asesmen {objectName}</b> yang disalin saat asesmen
              dibuat. Versi formulir yang terbit kemudian tidak mengubah asesmen ini.
            </Alert>
          )}
          {!createdAssessmentId && publishedConfigurationStatus === "loading" && (
            <p className="sub" role="status" style={{ marginBottom: 14 }}>Memeriksa Formulir Asesmen {objectName}…</p>
          )}
          {!createdAssessmentId && publishedConfigurationStatus === "forbidden" && (
            <Alert variant="warning">Akun yang sedang masuk tidak berhak mengisi penilaian (hanya SDA yang aktif), sehingga formulir tidak dapat dimuat.
                Keluar lalu masuk kembali dengan akun SDA, atau hubungi administrator.</Alert>
          )}
          {!createdAssessmentId && publishedConfigurationStatus === "error" && (
            <Alert variant="warning">{publishedConfigurationHttpStatus >= 500
                  ? `Server sedang bermasalah saat memeriksa Formulir Asesmen ${objectName}.`
                  : `Formulir Asesmen ${objectName} belum dapat diperiksa (koneksi atau respons server).`}{" "}
                <button type="button" className="btn small" onClick={reloadPublishedConfiguration}>Coba lagi</button></Alert>
          )}
          {formUnavailable && (
            <div className="card empty-state" role="alert" aria-label={`Formulir ${objectName} belum tersedia`} style={{ marginBottom: 14 }}>
              <h2>Formulir Asesmen {objectName} belum tersedia</h2>
              <p>
                {publishedConfigurationStatus === "missing"
                  ? <>Formulir untuk {objectName} belum pernah diterbitkan. Penilaian tidak memakai formulir objek lain sebagai pengganti. Susun dan terbitkan dulu di Kelola Asesmen {objectName}.</>
                  : <>Jenis asesmen {objectName} belum terdaftar di database. Administrator perlu menjalankan migrasi data jenis asesmen ini.</>}
                {" "}Draft lama peserta tetap dapat dilanjutkan: pilih peserta dan periode lalu klik “{startLabel}”.
              </p>
              <button type="button" className="btn primary" onClick={() => navigate(kelolaPathFor(assessmentTypeCode, "terbit"))}>
                Buka Kelola Asesmen {objectName} →
              </button>
            </div>
          )}

          <div className="grid-2">
            <form className="assessment-form" onSubmit={handleSubmitToKadiv}>
              <section className="card form-sec" id="pn-sec-a" aria-label="A. Data peserta">
                <div className="spread">
                  <h2><span className="sec-letter">A</span>Data {assessmentObject?.subject ?? "Karyawan / Calon"}</h2>
                </div>
                <div className="fields">
                  <div style={{ gridColumn: "span 2" }}>
                    <span className="f">Peserta *</span>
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
                    />
                    <select
                      required
                      id="pn-field-employee"
                      aria-invalid={isFieldInvalid("employee", !pilihAmil) || undefined}
                      aria-label="Pilih peserta"
                      style={{ marginTop: 6 }}
                      disabled={employeesLoading || isSaving || Boolean(createdAssessmentId)}
                      value={pilihAmil}
                      onChange={(e) => { setPilihAmil(e.target.value); setAssessmentMode(null); }}
                    >
                      <option value="">{employeesLoading ? "Memuat karyawan..." : "Pilih karyawan dari hasil pencarian"}</option>
                      {employees.map((employee) => (
                        <option key={employee.id} value={String(employee.id)}>
                          {employee.employee_code ? `${employee.employee_code} - ` : ""}{employee.name}
                        </option>
                      ))}
                    </select>
                    {employeeScope && (
                      <p className="sub">Hanya menampilkan karyawan berstatus {uniqueStatusLabels(employeeScope.statuses).join(" / ")}.</p>
                    )}
                  </div>
                  <div>
                    <span className="f">Jenis asesmen *</span>
                    {typeLocked ? (
                      <div className="ro">{objectName}</div>
                    ) : (
                      <select aria-label="Jenis asesmen" disabled={isSaving || Boolean(createdAssessmentId)} value={jenisAsesmen} onChange={(e) => { setJenisAsesmen(e.target.value); setAssessmentMode(null); setEmployeesLoading(true); }}>
                        {!assessmentTypes.some((type) => type.code === jenisAsesmen) && <option value={jenisAsesmen}>{jenisAsesmen}</option>}
                        {assessmentTypes.map((type) => <option value={type.code} key={type.id}>{type.name}</option>)}
                      </select>
                    )}
                  </div>
                  <div>
                    <span className="f">PERIODE PENILAIAN *</span>
                    <input required id="pn-field-period" aria-invalid={isFieldInvalid("period", !periodePenilaian.trim()) || undefined} type="text" value={periodePenilaian} onChange={(e) => setPeriodePenilaian(e.target.value)} placeholder="mis. Oktober – Desember 2026" />
                  </div>
                  <div><span className="f">Nama</span><div className="ro">{selectedEmployee?.name ?? "—"}</div></div>
                  <div><span className="f">ID Karyawan</span><div className="ro">{selectedEmployee?.employee_code ?? selectedEmployee?.id ?? "—"}</div></div>
                  <div><span className="f">Divisi / Jabatan</span><div className="ro">{selectedEmployee ? `${selectedEmployee.division || "-"} · ${selectedEmployee.position || "-"}` : "—"}</div></div>
                  <div><span className="f">Status</span><div className="ro">{selectedEmployee?.status ? getEmployeeStatusLabel(selectedEmployee.status) : "—"}</div></div>
                  {(assessmentTypeCode === "PROMOSI_KADIV" || assessmentTypeCode === "PROMOSI_MANAGER") && (
                    <div>
                      <label className="f" htmlFor="jabatan-tujuan">JABATAN TUJUAN *</label>
                      <input
                        id="jabatan-tujuan"
                        aria-invalid={isFieldInvalid("target", !targetPosition.trim()) || undefined}
                        type="text"
                        maxLength={150}
                        value={targetPosition}
                        disabled={!createdAssessmentId || isSaving}
                        onChange={(e) => setTargetPosition(e.target.value)}
                        placeholder={createdAssessmentId ? "mis. Kepala Divisi Keuangan" : "Buat draft terlebih dahulu"}
                      />
                    </div>
                  )}
                </div>
              </section>

              <section className="card form-sec" id="pn-sec-b" aria-label="B. Data Absensi & Kedisiplinan">
                <div className="spread">
                  <h2><span className="sec-letter">B</span>Data Absensi &amp; Kedisiplinan</h2>
                  <span className="chip ok attendance-rate-badge">✓ Persentase Kehadiran: {formatAttendancePercentage(persentaseKehadiran)}</span>
                </div>
                <div className="att-grid">
                  {[
                    ["HARI KERJA", hariKerja, setHariKerja, "1"],
                    ["HADIR", hadir, setHadir, "0"],
                    ["IZIN", izin, setIzin, "0"],
                    ["SAKIT", sakit, setSakit, "0"],
                    ["CUTI", cuti, setCuti, "0"],
                    ["ALPA", alpa, setAlpa, "0"],
                  ].map(([label, value, setValue, min], attIndex) => (
                    <div key={label}>
                      <span className="f">{label}</span>
                      <input id={`pn-field-att-${attIndex}`} aria-invalid={isFieldInvalid("attendance", String(value).trim() === "") || undefined} required={isAttendanceRequired(assessmentTypeCode)} min={min} step="1" type="number" aria-label={label} value={value} onChange={(e) => setValue(e.target.value)} />
                    </div>
                  ))}
                </div>
                {!isAttendanceRequired(assessmentTypeCode) && (
                  <p className="sub" style={{ marginTop: 8 }}>Absensi tidak wajib diisi untuk asesmen Rekrutmen. Jika diisi, semua isian harus lengkap dan valid.</p>
                )}
                <p className="sub attendance-rate-note" style={{ marginTop: 8 }}>
                  Persentase dihitung otomatis: hadir, izin, sakit, dan dinas luar dihitung masuk.
                  {savedBusinessTripDays > 0 ? ` Termasuk dinas luar ${savedBusinessTripDays} hari yang sudah tersimpan.` : ""}
                </p>
              </section>

              {createdAssessmentId ? (
                <AssessmentQuestionnairePanel
                  ref={questionnaireRef}
                  assessmentId={createdAssessmentId}
                  status={editableStatus}
                  layout="mockup"
                  onModeChange={handleQuestionnaireModeChange}
                />
              ) : publishedConfigurationStatus === "ready" ? (
                <PenilaianSections
                  prefix="pv"
                  points={previewPoints}
                  essays={previewEssays}
                  disabled
                  footer={<p className="sub" style={{ marginTop: 10 }}>Pratinjau formulir terbit. Pilih peserta dan periode, lalu klik “{startLabel}” untuk mulai mengisi.</p>}
                />
              ) : null}

              {assessmentMode === "LEGACY" && (
                <section className="card form-sec" aria-label="C. Penilaian Indikator (alur lama)">
                  <div className="spread">
                    <h2><span className="sec-letter">C</span>Penilaian Indikator (alur lama)</h2>
                    <span className="chip">Rata-rata: {avgSkor} / 10 · {persentaseSkor}%</span>
                  </div>
                  {indicators.length > 0 && Math.abs(totalIndicatorWeight - 100) > 0.001 && (
                    <p role="status" className="sub" style={{ color: "var(--bad)" }}>
                      Total bobot indikator adalah {totalIndicatorWeight}%; asesmen harus memiliki total bobot 100% sebelum diajukan.
                    </p>
                  )}
                  {indicatorsLoading && <p role="status" className="sub">Memuat indikator untuk jenis asesmen ini...</p>}
                  {!indicatorsLoading && !formError && indicators.length === 0 && (
                    <p role="status" className="sub">Belum ada indikator aktif untuk jenis asesmen {objectName}.</p>
                  )}
                  {indicators.map((indicator, idx) => {
                    const score = indicatorScores[indicator.id];
                    const scaleMin = Number(indicator.scale_min ?? 1);
                    const scaleMax = Number(indicator.scale_max ?? 10);
                    return (
                      <div className="score-point" key={indicator.id}>
                        <div className="sp-head">
                          <b>{idx + 1}. {indicator.name || indicator.title}</b>
                          <span className="chip orange">Bobot {indicator.weight ?? indicator.bobot ?? "—"}</span>
                        </div>
                        <div className="score-q">
                          <div className="sq-text">{indicator.description || indicator.deskripsi || ""}</div>
                          <div className="weight" style={{ minWidth: 220 }}>
                            <input type="range" aria-label={`Nilai ${indicator.name}`} min={scaleMin} max={scaleMax} value={score ?? scaleMin} onChange={(e) => setIndicatorScores((current) => ({ ...current, [indicator.id]: Number(e.target.value) }))} />
                            <b>{score ?? "—"} / {scaleMax}</b>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}

              {hasLegacyInterview && (
              <details className="card" style={{ marginTop: 14 }} open={Object.values(wawancara).some((value) => value.trim())}>
                <summary style={{ cursor: "pointer", fontWeight: 700 }}>Catatan wawancara umum (opsional, tersimpan seperti sebelumnya)</summary>
                <div className="fields" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
                  {[
                    ["komitmenOrg", "Komitmen terhadap organisasi"],
                    ["deskripsiDiri", "Deskripsi diri & motivasi"],
                    ["prestasi", "Prestasi, bakat & minat"],
                    ["problemSolving", "Cara menyelesaikan masalah"],
                    ["kerjasama", "Kerja sama tim & komunikasi"],
                    ["aik", "Pengetahuan AIK, ZISKA & Lazismu"],
                  ].map(([key, label]) => (
                    <div key={key}>
                      <label className="f" htmlFor={`interview-${key}`}>{label}</label>
                      <textarea id={`interview-${key}`} rows="2" value={wawancara[key]} onChange={(e) => setWawancara({ ...wawancara, [key]: e.target.value })} />
                    </div>
                  ))}
                </div>
              </details>
              )}

              <section className="card" style={{ marginTop: 14 }} aria-label="Hasil Psikotes & Kognitif">
                <h2>Hasil Psikotes &amp; Kognitif</h2>
                <div className="fields">
                  {[
                    ["disc", "DISC profile", "Dominance – Influence"],
                    ["kreaplin", "Tes Kreaplin / ketelitian", "Kategori Baik, Ketelitian 88%"],
                    ["aikTarjih", "Tes AIK & Tarjih", "Nilai 85"],
                    ["kognitif", "Tes kognitif & analitis", "Nilai 82"],
                  ].map(([key, label, placeholder]) => (
                    <div key={key}>
                      <label className="f" htmlFor={`test-${key}`}>{label}</label>
                      <input id={`test-${key}`} type="text" placeholder={placeholder} value={psikotes[key]} onChange={(e) => setPsikotes({ ...psikotes, [key]: e.target.value })} />
                    </div>
                  ))}
                </div>
              </section>

              <section className="card form-sec" id="pn-sec-e" aria-label="E. Dokumen Pendukung">
                <div className="spread"><h2><span className="sec-letter">E</span>Dokumen Pendukung</h2></div>
                <AssessmentFilesPanel assessmentId={createdAssessmentId} title="📎 Berkas asesmen" />
              </section>

              <section className="card form-sec" id="pn-sec-f" aria-label="F. Rekomendasi & Kesimpulan SDA">
                <div className="spread">
                  <h2><span className="sec-letter">F</span>Rekomendasi &amp; Kesimpulan SDA</h2>
                  <span className="sub" style={{ margin: 0 }}>{formatConclusionLength(catatanSda)}</span>
                </div>
                <p className="sub">Uraian argumen dan rekomendasi resmi untuk pertimbangan Kepala Divisi dan Manager Eksekutif.</p>
                <textarea
                  rows="4"
                  style={{ marginTop: 8 }}
                  aria-label="Catatan Kesimpulan & Rekomendasi SDA"
                  placeholder="Tuliskan pertimbangan SDA, potensi pengembangan, dan rekomendasi…"
                  value={catatanSda}
                  maxLength={SDA_CONCLUSION_MAX_LENGTH}
                  disabled={conclusionState.status !== "ready" || isSaving}
                  onChange={(e) => setCatatanSda(e.target.value)}
                />
                <p className="sub" role={conclusionState.status === "error" ? "alert" : undefined} style={conclusionState.status === "error" ? { color: "var(--bad)" } : undefined}>
                  {conclusionState.status === "idle"
                    ? "Buat atau lanjutkan draft terlebih dahulu untuk mengisi catatan."
                    : conclusionState.status === "loading"
                      ? "Memuat catatan yang tersimpan..."
                      : conclusionState.status === "error"
                        ? "Catatan yang tersimpan belum berhasil dimuat. Muat ulang halaman sebelum mengubah catatan."
                        : "Catatan tersimpan saat Anda menyimpan draft atau mengirim ke Kadiv."}
                </p>
              </section>

              <div className="form-actions">
                <button type="button" className="btn" onClick={() => navigate(-1)}>Batal</button>
                {actionButtons}
              </div>
            </form>

            <aside className="card sticky" aria-label="Ringkasan formulir">
              <FormToc prefix={createdAssessmentId || publishedConfigurationStatus !== "ready" ? "pn" : "pv"} />
              <div className="row" style={{ marginTop: 12 }}>{actionButtons}</div>
              <div className="note info" style={{ marginTop: 12 }}>
                <span>Struktur dikunci. Ubah di <b>Kelola Asesmen › {objectName}</b>, lalu terbitkan versi baru.</span>
              </div>
              <button type="button" className="btn ghost small" style={{ marginTop: 6 }} onClick={() => navigate(kelolaPathFor(assessmentTypeCode, "terbit"))}>
                Buka Kelola Asesmen {objectName} →
              </button>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}
