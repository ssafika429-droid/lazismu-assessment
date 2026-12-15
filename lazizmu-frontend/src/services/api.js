
import axios from "axios";
export {
  getApiErrorMessage,
  getQuestionBankErrorMessage,
} from "./apiErrors.js";

const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL;

if (
  typeof configuredBaseUrl !== "string" ||
  !configuredBaseUrl.trim()
) {
  throw new Error(
    "VITE_API_BASE_URL is required. Set it in the active Vite environment file.",
  );
}

const normalizedBaseUrl = configuredBaseUrl
  .trim()
  .replace(/\/+$/, "");

export const API_BASE_URL = /\/api$/i.test(normalizedBaseUrl)
  ? normalizedBaseUrl
  : `${normalizedBaseUrl}/api`;

export const API_ORIGIN = API_BASE_URL.replace(/\/api$/i, "");

const endpoint = (environmentKey, fallback) =>
  (import.meta.env[environmentKey] || fallback).replace(/^\/+/, "");

export const API_ENDPOINTS = {
  login: endpoint("VITE_API_LOGIN_PATH", "login"),
  logout: endpoint("VITE_API_LOGOUT_PATH", "logout"),
  currentUser: endpoint("VITE_API_USER_PATH", "user"),
  changePassword: endpoint("VITE_API_CHANGE_PASSWORD_PATH", "change-password"),
  accounts: endpoint("VITE_API_ACCOUNTS_PATH", "accounts"),
  assessmentTypes: endpoint(
    "VITE_API_ASSESSMENT_TYPES_PATH",
    "assessment-types",
  ),
  employees: endpoint("VITE_API_EMPLOYEES_PATH", "employees"),
  assessmentParticipants: endpoint(
    "VITE_API_ASSESSMENT_PARTICIPANTS_PATH",
    "assessment-participants",
  ),
  divisions: endpoint("VITE_API_DIVISIONS_PATH", "divisions"),
  indicators: endpoint("VITE_API_INDICATORS_PATH", "indicators"),
  assessments: endpoint("VITE_API_ASSESSMENTS_PATH", "assessments"),
  reports: endpoint("VITE_API_REPORTS_PATH", "reports"),
  managerDashboardSummary: endpoint(
    "VITE_API_MANAGER_DASHBOARD_SUMMARY_PATH",
    "manager/dashboard-summary",
  ),
  notifications: endpoint(
    "VITE_API_NOTIFICATIONS_PATH",
    "notifications",
  ),
  passwordEmail: endpoint(
    "VITE_API_PASSWORD_EMAIL_PATH",
    "forgot-password",
  ),
  passwordReset: endpoint(
    "VITE_API_PASSWORD_RESET_PATH",
    "reset-password",
  ),
};

const API = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: "XSRF-TOKEN",
  xsrfHeaderName: "X-XSRF-TOKEN",
  headers: {
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
  },
});

export const requestCsrfCookie = () =>
  axios.get(`${API_ORIGIN}/sanctum/csrf-cookie`, {
    withCredentials: true,
    withXSRFToken: true,
  });

export const authService = {
  login: (credentials) =>
    API.post(`/${API_ENDPOINTS.login}`, credentials),

  me: () =>
    API.get(`/${API_ENDPOINTS.currentUser}`),

  logout: () =>
    API.post(`/${API_ENDPOINTS.logout}`),

  changePassword: (payload) =>
    API.post(`/${API_ENDPOINTS.changePassword}`, payload),
};

// Kelola Akun (khusus SDA). Identitas orang selalu dari tabel employees; password
// sementara hanya ada di respons create/resetAccess dan tidak boleh disimpan di frontend.
export const accountService = {
  list: (params) =>
    API.get(`/${API_ENDPOINTS.accounts}`, { params }),

  searchEmployees: (params) =>
    API.get(`/${API_ENDPOINTS.accounts}/employees`, { params }),

  create: (payload) =>
    API.post(`/${API_ENDPOINTS.accounts}`, payload),

  link: (id, payload) =>
    API.post(`/${API_ENDPOINTS.accounts}/${encodeURIComponent(id)}/link`, payload),

  unlink: (id) =>
    API.delete(`/${API_ENDPOINTS.accounts}/${encodeURIComponent(id)}/link`),

  updateRole: (id, payload) =>
    API.patch(`/${API_ENDPOINTS.accounts}/${encodeURIComponent(id)}/role`, payload),

  resetAccess: (id) =>
    API.post(`/${API_ENDPOINTS.accounts}/${encodeURIComponent(id)}/reset-access`),

  deactivate: (id) =>
    API.post(`/${API_ENDPOINTS.accounts}/${encodeURIComponent(id)}/deactivate`),

  activate: (id) =>
    API.post(`/${API_ENDPOINTS.accounts}/${encodeURIComponent(id)}/activate`),
};

export const employeeService = {
  list: (params) =>
    API.get(`/${API_ENDPOINTS.employees}`, { params }),

  count: () =>
    API.get(`/${API_ENDPOINTS.employees}/count`),

  options: (params) =>
    API.get(`/${API_ENDPOINTS.employees}/options`, { params }),

  create: (payload) =>
    API.post(`/${API_ENDPOINTS.employees}`, payload),

  update: (id, payload) =>
    API.put(
      `/${API_ENDPOINTS.employees}/${encodeURIComponent(id)}`,
      payload,
    ),
};

export const assessmentParticipantService = {
  list: (params) =>
    API.get(`/${API_ENDPOINTS.assessmentParticipants}`, { params }),
};

export const divisionService = {
  list: (params) =>
    API.get(`/${API_ENDPOINTS.divisions}`, { params }),
};

export const assessmentTypeService = {
  list: () =>
    API.get(`/${API_ENDPOINTS.assessmentTypes}`),
};

export const indicatorService = {
  list: (params) =>
    API.get(`/${API_ENDPOINTS.indicators}`, { params }),

  create: (payload) =>
    API.post(`/${API_ENDPOINTS.indicators}`, payload),

  update: (id, payload) =>
    API.put(
      `/${API_ENDPOINTS.indicators}/${encodeURIComponent(id)}`,
      payload,
    ),

  remove: (id) =>
    API.delete(
      `/${API_ENDPOINTS.indicators}/${encodeURIComponent(id)}`,
    ),
};

export const assessmentService = {
  // Daftar asesmen
  list: (params) =>
    API.get(`/${API_ENDPOINTS.assessments}`, { params }),

  // Ringkasan jumlah asesmen (total, per status, per jenis) dalam satu permintaan
  summary: () =>
    API.get(`/${API_ENDPOINTS.assessments}/summary`),

  // Hapus draft asesmen yang belum pernah dikirim (selain itu ditolak server)
  remove: (id) =>
    API.delete(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}`,
    ),

  // Detail asesmen
  get: (id) =>
    API.get(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}`,
    ),

  getQuestionnaire: (id) =>
    API.get(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/questionnaire`,
    ),

  saveQuestionAnswers: (id, payload) =>
    API.patch(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/question-answers`,
      payload,
    ),

  // Membuat asesmen
  create: (payload) =>
    API.post(`/${API_ENDPOINTS.assessments}`, payload),

  // Mengambil attendance
  getAttendance: (id) =>
    API.get(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/attendance`,
    ),

  // Membuat atau mengganti attendance
  saveAttendance: (id, payload) =>
    API.put(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/attendance`,
      payload,
    ),

  // Memperbarui sebagian data attendance
  updateAttendance: (id, payload) =>
    API.patch(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/attendance`,
      payload,
    ),

  // Mengambil data interview
  getInterview: (id) =>
    API.get(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/interview`,
    ),

  // Bagian G: Catatan Kesimpulan & Rekomendasi SDA (hanya SDA, saat asesmen masih bisa diedit)
  saveConclusion: (id, sdaConclusion) =>
    API.put(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/conclusion`,
      { sda_conclusion: sdaConclusion },
    ),

  // Jabatan tujuan Promosi Kadiv / Promosi Manager (hanya SDA, saat asesmen bisa diedit)
  savePromotion: (id, proposedPosition) =>
    API.put(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/promotion`,
      { proposed_position: proposedPosition },
    ),

  // Bagian F: Bukti / Dokumen Pendukung (tersimpan di server, private)
  listFiles: (id) =>
    API.get(`/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/files`),

  uploadFile: (id, file, { onUploadProgress } = {}) => {
    const formData = new FormData();
    formData.append("file", file);
    return API.post(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/files`,
      formData,
      { onUploadProgress },
    );
  },

  downloadFile: (id, fileId) =>
    API.get(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/files/${encodeURIComponent(fileId)}/download`,
      { responseType: "blob" },
    ),

  deleteFile: (id, fileId) =>
    API.delete(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/files/${encodeURIComponent(fileId)}`,
    ),

  // Memperbarui data interview
  saveInterview: (id, payload) =>
    API.patch(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/interview`,
      payload,
    ),

  // Mengambil hasil tes
  getTest: (id) =>
    API.get(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/test`,
    ),

  // Memperbarui hasil tes
  saveTest: (id, payload) =>
    API.patch(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/test`,
      payload,
    ),

  // Mengambil nilai indikator
  getScores: (id) =>
    API.get(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/scores`,
    ),

  // Menyimpan nilai indikator untuk mode Legacy
  saveScore: (id, payload) =>
    API.post(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/scores`,
      payload,
    ),

  // Mengoreksi nilai indikator
  updateScore: (id, scoreId, payload) =>
    API.patch(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/scores/${encodeURIComponent(scoreId)}`,
      payload,
    ),

  // Mengirim asesmen
  submit: (id) =>
    API.post(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/submit`,
    ),
};

export const questionBankService = {
    listQuestions: (params) =>
      API.get("/question-bank/questions", { params }),

    createQuestion: (payload) =>
      API.post("/question-bank/questions", payload),

    listVersions: (questionId, params) =>
      API.get(
        `/question-bank/questions/${encodeURIComponent(questionId)}/versions`,
        { params },
      ),

    createVersion: (questionId, payload) =>
      API.post(
        `/question-bank/questions/${encodeURIComponent(questionId)}/versions`,
        payload,
      ),

    archiveQuestion: (questionId) =>
      API.post(
        `/question-bank/questions/${encodeURIComponent(questionId)}/archive`,
      ),

    deleteQuestion: (questionId) =>
      API.delete(
        `/question-bank/questions/${encodeURIComponent(questionId)}`,
      ),

    restoreQuestion: (questionId) =>
      API.post(
        `/question-bank/questions/${encodeURIComponent(questionId)}/restore`,
      ),

    listConfigurations: (params) =>
      API.get("/question-bank/configurations", { params }),

    getPublishedConfiguration: (assessmentTypeId) =>
      API.get("/question-bank/configurations/published", {
        params: { assessment_type_id: assessmentTypeId },
      }),

    getConfiguration: (configurationId) =>
      API.get(
        `/question-bank/configurations/${encodeURIComponent(configurationId)}`,
      ),

    createConfiguration: (payload) =>
      API.post("/question-bank/configurations", payload),

    addConfigurationItem: (configurationId, payload) =>
      API.post(
        `/question-bank/configurations/${encodeURIComponent(configurationId)}/items`,
        payload,
      ),

    updateConfigurationItem: (configurationId, itemId, payload) =>
      API.patch(
        `/question-bank/configurations/${encodeURIComponent(configurationId)}/items/${encodeURIComponent(itemId)}`,
        payload,
      ),

    removeConfigurationItem: (configurationId, itemId) =>
      API.delete(
        `/question-bank/configurations/${encodeURIComponent(configurationId)}/items/${encodeURIComponent(itemId)}`,
      ),

    reorderConfigurationItems: (configurationId, itemIds) =>
      API.put(
        `/question-bank/configurations/${encodeURIComponent(configurationId)}/items/order`,
        { item_ids: itemIds },
      ),

    publishConfiguration: (configurationId) =>
      API.post(
        `/question-bank/configurations/${encodeURIComponent(configurationId)}/publish`,
      ),

    activateConfiguration: (configurationId) =>
      API.post(
        `/question-bank/configurations/${encodeURIComponent(configurationId)}/activate`,
      ),
};

export const reportService = {
  list: (params) =>
    API.get(`/${API_ENDPOINTS.reports}`, { params }),

  listAll: async (params = {}) => {
    const records = [];
    let page = 1;
    let lastPage;

    do {
      const response = await API.get(`/${API_ENDPOINTS.reports}`, {
        params: { ...params, page, per_page: 100 },
      });
      const pageData = response.data?.data;
      const meta = response.data?.meta;
      const currentPage = Number(meta?.current_page);
      lastPage = Number(meta?.last_page);

      if (
        !Array.isArray(pageData) ||
        !Number.isSafeInteger(currentPage) ||
        !Number.isSafeInteger(lastPage) ||
        currentPage !== page ||
        lastPage < currentPage
      ) {
        throw new Error("Format pagination laporan dari server tidak valid.");
      }

      records.push(...pageData);
      page = currentPage + 1;
    } while (page <= lastPage);

    return records;
  },

};

export const managerDashboardService = {
  summary: () =>
    API.get(`/${API_ENDPOINTS.managerDashboardSummary}`),
};

export const notificationService = {
  list: (params) =>
    API.get(`/${API_ENDPOINTS.notifications}`, { params }),

  markAsRead: (id) =>
    API.patch(
      `/${API_ENDPOINTS.notifications}/${encodeURIComponent(id)}/read`,
    ),
};

export const passwordService = {
  requestReset: (payload) =>
    API.post(`/${API_ENDPOINTS.passwordEmail}`, payload),

  reset: (payload) =>
    API.post(`/${API_ENDPOINTS.passwordReset}`, payload),
};

export const approvalService = {
  kadivReview: (id, payload) =>
    API.post(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/kadiv-review`,
      payload,
    ),

  managerReview: (id, payload) =>
    API.post(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/manager-review`,
      payload,
    ),

  requestRevision: (id, payload) =>
    API.post(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/request-revision`,
      payload,
    ),

  approve: (id, payload) =>
    API.post(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/approve`,
      payload,
    ),

  reject: (id, payload) =>
    API.post(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/reject`,
      payload,
    ),

  complete: (id) =>
    API.post(
      `/${API_ENDPOINTS.assessments}/${encodeURIComponent(id)}/complete`,
    ),
};

export const unwrapApiData = (responseData) =>
  responseData?.data ?? responseData;

export const unwrapApiList = (responseData) => {
  const data = unwrapApiData(responseData);

  if (Array.isArray(data)) return data;

  if (Array.isArray(data?.data)) return data.data;

  throw new Error(
    "Format respons daftar API tidak valid; expected array or paginated data.",
  );
};

export const unwrapAssessmentScores = (responseData) => {
  const data = unwrapApiData(responseData);

  if (Array.isArray(data?.indicators)) return data.indicators;

  return unwrapApiList(responseData);
};

export default API;
