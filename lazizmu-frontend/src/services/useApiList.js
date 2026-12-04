import { useEffect, useRef, useState } from "react";
import { getApiErrorMessage, unwrapApiList } from "./api";

const identity = (item) => item;

export const normalizeAssessmentRecord = (record) => {
  const employee = record.employee || record.candidate || {};
  const assessmentType = record.assessment_type;
  const period = record.assessment_period ?? record.period;
  const promotion = record.promotion_detail || {};
  const score = record.score ?? record.total_score ?? record.skor ?? "";
  const attendance = record.attendance || {};
  const assessmentTypeName = typeof assessmentType === "object"
    ? assessmentType?.name || assessmentType?.code || ""
    : assessmentType || record.jenis || "";
  const periodName = typeof period === "object"
    ? period?.name || ""
    : period || record.periode || "";

  return {
    ...record,
    assessmentCode: record.assessment_code || "",
    nama: record.employee_name || record.candidate_name || record.nama || record.kandidat || employee.name || "",
    uniqueId: record.employee_code || record.unique_id || employee.employee_code || employee.id || record.employee_id || "",
    posisi: record.employee_position || employee.position || record.position || "",
    posisiLama: promotion.current_position || record.previous_position || record.employee_position || employee.position || record.position || "",
    posisiBaru: promotion.proposed_position || record.target_position || record.position_target || "",
    divisi: promotion.current_division?.name || record.division?.name || record.division_name || employee.division?.name || "",
    jenis: assessmentTypeName,
    jenisAsesmen: assessmentTypeName || record.jenisAsesmen || "",
    periode: periodName,
    skor: typeof score === "object" ? score.value ?? score.total ?? "" : score,
    status: record.status || "",
    kehadiran: record.attendance_rate ?? attendance.attendance_percentage ?? attendance.rate ?? "",
    masaStudi: record.study_period || periodName,
    tglSubmit: record.submitted_at || record.created_at || record.tglSubmit || "",
    review_status: record.review_status || record.review?.status || "",
    approval_status: record.approval_status || record.approval?.status || "",
  };
};

export const normalizeReportRecord = (record) => {
  const assessmentType = record.assessment_type;
  const status = String(record.status || "");
  const percentage = record.score_percentage;
  const attendance = record.attendance_percentage;

  return {
    ...normalizeAssessmentRecord({
      ...record,
      id: record.assessment_code ?? record.id,
      assessment_type: assessmentType?.name ?? assessmentType ?? "",
      employee_code: record.employee?.employee_code,
      employee_name: record.employee?.name,
      employee_position: record.employee?.position,
      division: record.employee?.division,
    }),
    assessmentId: record.id,
    id: String(record.assessment_code ?? record.id ?? ""),
    skor: record.average_score ?? record.total_score ?? "",
    nilaiSkor: record.average_score ?? record.total_score ?? "",
    persentase: percentage == null ? "" : `${percentage}%`,
    persenSkor: percentage == null ? "" : `${percentage}%`,
    kehadiran: attendance == null ? "—" : `${attendance}%`,
    reviewKadiv: record.kadiv_review?.action ?? "—",
    approvalManager: record.manager_review?.action ?? "—",
    hasilAkhir: record.final_result || "—",
    status,
    statusType: ["DISETUJUI", "SELESAI"].includes(status)
      ? "disetujui"
      : ["PERLU_REVISI", "DITOLAK"].includes(status)
        ? "perlu_revisi"
        : "proses",
  };
};

export const normalizeAssessmentReportRecord = (record) => {
  const normalized = normalizeReportRecord(record);
  const promotion = record.promotion_detail || {};
  const kadivReview = record.kadiv_review || {};
  const managerReview = record.manager_review || {};

  return {
    ...normalized,
    id: record.id,
    assessmentCode: record.assessment_code || "",
    posisiSaatIni: promotion.current_position || record.employee?.position || "",
    posisiLama: promotion.current_position || record.employee?.position || "",
    posisiBaru: promotion.proposed_position || "",
    divisi: promotion.current_division?.name || record.employee?.division?.name || "",
    tglPengajuan: record.submitted_at || record.created_at || "",
    review_status: kadivReview.action || "",
    approval_status: managerReview.action || "",
    reviewKadiv: kadivReview.action || "—",
    approvalManager: managerReview.action || "—",
  };
};

export const normalizeNotificationRecord = (record) => ({
  ...record,
  judul: record.title || record.judul || "",
  pesan: record.message || record.pesan || "",
  waktu: record.created_at || record.waktu || "",
  dibaca: record.read_at ? true : Boolean(record.is_read ?? record.dibaca),
  unread: !(record.read_at || record.is_read || record.dibaca),
  targetRoute: record.target_url || record.target_route || record.targetRoute || record.route || record.link || "",
  link: record.target_url || record.target_route || record.link || "",
  route: record.target_url || record.target_route || record.route || "",
});

export async function fetchApiListTotal(request, params = {}) {
  const response = await request({ ...params, page: 1, per_page: 1 });
  const total = Number(response.data?.meta?.total);
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new Error("Respons paginator tidak memiliki total yang valid.");
  }
  return total;
}

export default function useApiList(request, params = {}, mapItem = identity) {
  const [data, setData] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reloadVersion = useRef(0);
  const reloadWaiters = useRef([]);
  const serializedParams = JSON.stringify(params);
  const requestKey = `${serializedParams}:${reloadKey}`;
  const [requestState, setRequestState] = useState({ requestKey: "", error: "", isLoading: true });

  useEffect(() => {
    let active = true;
    request(JSON.parse(serializedParams))
      .then((response) => {
        if (active) {
          setData(unwrapApiList(response.data).map(mapItem));
          setPagination(
            response.data?.meta && typeof response.data.meta === "object"
              ? response.data.meta
              : null,
          );
          setRequestState({ requestKey, error: "", isLoading: false });
        }
      })
      .catch((requestError) => {
        if (active) {
          setData([]);
          setPagination(null);
          setRequestState({
            requestKey,
            error: getApiErrorMessage(requestError, "Gagal memuat data dari server."),
            isLoading: false,
          });
        }
      })
      .finally(() => {
        if (active) {
          reloadWaiters.current = reloadWaiters.current.filter(({ version, resolve }) => {
            if (version <= reloadKey) {
              resolve();
              return false;
            }
            return true;
          });
        }
      });

    return () => {
      active = false;
    };
  }, [request, serializedParams, mapItem, requestKey, reloadKey]);

  const reload = () => {
    const version = reloadVersion.current + 1;
    reloadVersion.current = version;
    const reloadPromise = new Promise((resolve) => {
      reloadWaiters.current.push({ version, resolve });
    });
    setReloadKey(version);
    return reloadPromise;
  };

  return {
    data,
    pagination,
    setData,
    isLoading: requestState.requestKey !== requestKey || requestState.isLoading,
    error: requestState.requestKey === requestKey ? requestState.error : "",
    reload,
  };
}
