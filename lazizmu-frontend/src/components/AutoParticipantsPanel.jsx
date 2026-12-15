import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiSearch, FiUsers } from "react-icons/fi";
import { assessmentParticipantService } from "../services/api";
import { getApiErrorMessage } from "../services/apiErrors";
import {
  getParticipantScope,
  normalizeParticipantResponse,
  PARTICIPANT_STATES,
} from "../services/participantScope";
import { getEmployeeStatusLabel, uniqueStatusLabels } from "../services/employeeStatus";
import Alert from "./Alert";

const STATE_STYLES = {
  not_started: { background: "#fff7ed", color: "#c2410c", border: "#fdba74" },
  in_progress: { background: "#eff6ff", color: "#1d4ed8", border: "#93c5fd" },
  finished: { background: "#ecfdf5", color: "#047857", border: "#6ee7b7" },
};

const FILTERS = [
  { value: "", label: "Semua", summaryKey: "total" },
  { value: "not_started", label: PARTICIPANT_STATES.not_started, summaryKey: "not_started" },
  { value: "in_progress", label: PARTICIPANT_STATES.in_progress, summaryKey: "in_progress" },
  { value: "finished", label: PARTICIPANT_STATES.finished, summaryKey: "finished" },
];

const EMPTY_RESULT = {
  assessmentAvailable: null,
  items: [],
  meta: { currentPage: 1, lastPage: 1, total: 0 },
  summary: { total: 0, not_started: 0, in_progress: 0, finished: 0 },
};

export default function AutoParticipantsPanel({ assessmentTypeCode }) {
  const navigate = useNavigate();
  const scope = getParticipantScope(assessmentTypeCode);
  const [stateFilter, setStateFilter] = useState("not_started");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(EMPTY_RESULT);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!scope) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      setIsLoading(true);
      setError("");
      assessmentParticipantService
        .list({
          assessment_type: scope.code,
          state: stateFilter || undefined,
          search: search.trim() || undefined,
          page,
          per_page: 10,
        })
        .then((response) => {
          if (active) setResult(normalizeParticipantResponse(response.data));
        })
        .catch((requestError) => {
          if (!active) return;
          setResult(EMPTY_RESULT);
          setError(getApiErrorMessage(requestError, "Daftar peserta otomatis belum dapat dimuat."));
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
    }, search ? 300 : 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [scope, stateFilter, search, page]);

  if (!scope) return null;

  // Status dari server (jenis asesmen ada, aktif, dan didukung) diutamakan; aturan statis sebagai cadangan.
  const assessmentAvailable = result.assessmentAvailable ?? scope.assessmentAvailable;

  const startAssessment = (employee) => {
    navigate("/penilaian", {
      state: {
        amil: { employee_id: employee.id, employee },
        assessmentType: scope.code,
        from: scope.path,
      },
    });
  };

  const openAssessment = (assessment) => {
    navigate("/detail-asesmen", {
      state: { assessmentId: assessment.id, menu: scope.menu, from: scope.path },
    });
  };

  return (
    <section
      aria-labelledby={`auto-participants-${scope.code}`}
      style={{
        backgroundColor: "white",
        borderRadius: "16px",
        border: "1px solid #e2e8f0",
        padding: "18px",
        marginBottom: "20px",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", alignItems: "flex-start" }}>
        <div>
          <h2
            id={`auto-participants-${scope.code}`}
            style={{ margin: 0, fontSize: "15px", color: "#0f172a", display: "flex", alignItems: "center", gap: "8px" }}
          >
            <FiUsers aria-hidden="true" /> Peserta Otomatis {scope.label}
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#64748b" }}>
            Karyawan berstatus <strong>{uniqueStatusLabels(scope.statuses).join(" / ")}</strong> di Data Karyawan otomatis
            tampil di sini. Tidak perlu memasukkan peserta satu per satu.
          </p>
        </div>
        <label style={{ position: "relative", minWidth: "220px", flex: "0 1 280px" }}>
          <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
            Cari peserta {scope.label}
          </span>
          <FiSearch aria-hidden="true" style={{ position: "absolute", left: "10px", top: "11px", color: "#94a3b8" }} />
          <input
            type="search"
            value={search}
            placeholder="Cari nama, kode, atau jabatan"
            onChange={(event) => {
              setPage(1);
              setSearch(event.target.value);
            }}
            style={{ width: "100%", padding: "8px 10px 8px 32px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "12px", boxSizing: "border-box" }}
          />
        </label>
      </div>

      <div role="group" aria-label="Filter status peserta" style={{ display: "flex", gap: "8px", flexWrap: "wrap", margin: "14px 0" }}>
        {FILTERS.map((filter) => {
          const selected = stateFilter === filter.value;
          return (
            <button
              key={filter.value || "all"}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                setPage(1);
                setStateFilter(filter.value);
              }}
              style={{
                padding: "6px 12px",
                borderRadius: "999px",
                border: `1px solid ${selected ? "#ff5722" : "#e2e8f0"}`,
                backgroundColor: selected ? "#fff1eb" : "#f8fafc",
                color: selected ? "#c2410c" : "#334155",
                fontSize: "12px",
                fontWeight: "bold",
                cursor: "pointer",
                minHeight: "34px",
              }}
            >
              {filter.label} ({result.summary[filter.summaryKey]})
            </button>
          );
        })}
      </div>

      {!assessmentAvailable && (
        <p role="note" style={{ backgroundColor: "#fef3c7", color: "#92400e", border: "1px solid #fde68a", borderRadius: "10px", padding: "8px 12px", fontSize: "12px", margin: "0 0 10px" }}>
          Jenis asesmen {scope.label} belum tersedia di sistem. Daftar kandidat sudah tercatat otomatis,
          tetapi penilaian belum dapat dimulai sampai jenis asesmen, indikator, dan konfigurasi soalnya disiapkan.
        </p>
      )}
      {error && (
        <Alert variant="error">{error}</Alert>
      )}
      {isLoading ? (
        <p role="status" style={{ color: "#64748b", fontSize: "12px" }}>Memuat peserta otomatis...</p>
      ) : result.items.length === 0 ? (
        !error && (
          <p style={{ color: "#64748b", fontSize: "12px", margin: 0 }}>
            {stateFilter === "not_started"
              ? "Semua peserta dalam cakupan ini sudah memiliki asesmen."
              : "Tidak ada peserta yang cocok dengan filter ini."}
          </p>
        )
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "8px" }}>
          {result.items.map(({ employee, state, currentAssessment, assessmentCount }) => {
            const style = STATE_STYLES[state];
            return (
              <li
                key={employee.id}
                style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", padding: "10px 12px", border: "1px solid #f1f5f9", borderRadius: "12px" }}
              >
                <div style={{ minWidth: 0 }}>
                  <strong style={{ fontSize: "13px", color: "#0f172a" }}>{employee.name}</strong>
                  <div style={{ fontSize: "11px", color: "#64748b" }}>
                    {[employee.employee_code, employee.position, employee.division?.name, getEmployeeStatusLabel(employee.status, "")]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <span
                    style={{ padding: "3px 10px", borderRadius: "999px", fontSize: "11px", fontWeight: "bold", backgroundColor: style.background, color: style.color, border: `1px solid ${style.border}` }}
                  >
                    {PARTICIPANT_STATES[state]}
                    {currentAssessment ? ` · ${currentAssessment.status}` : ""}
                    {assessmentCount > 1 ? ` · ${assessmentCount} asesmen` : ""}
                  </span>
                  {state === "not_started" && !assessmentAvailable ? null : state === "not_started" ? (
                    <button
                      type="button"
                      onClick={() => startAssessment(employee)}
                      aria-label={`Mulai penilaian ${employee.name}`}
                      style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "8px 14px", borderRadius: "10px", fontWeight: "bold", fontSize: "12px", cursor: "pointer", minHeight: "36px" }}
                    >
                      Mulai Penilaian
                    </button>
                  ) : currentAssessment ? (
                    <button
                      type="button"
                      onClick={() => openAssessment(currentAssessment)}
                      aria-label={`Lihat asesmen ${employee.name}`}
                      style={{ backgroundColor: "#f1f5f9", color: "#334155", border: "1px solid #cbd5e1", padding: "8px 14px", borderRadius: "10px", fontWeight: "bold", fontSize: "12px", cursor: "pointer", minHeight: "36px" }}
                    >
                      Lihat Asesmen
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {result.meta.lastPage > 1 && (
        <nav aria-label={`Halaman peserta ${scope.label}`} style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: "8px", marginTop: "12px", fontSize: "12px" }}>
          <button type="button" disabled={isLoading || page <= 1} onClick={() => setPage((current) => current - 1)} style={{ minHeight: "34px", padding: "4px 10px" }}>
            Sebelumnya
          </button>
          <span>Halaman {result.meta.currentPage} dari {result.meta.lastPage}</span>
          <button type="button" disabled={isLoading || page >= result.meta.lastPage} onClick={() => setPage((current) => current + 1)} style={{ minHeight: "34px", padding: "4px 10px" }}>
            Berikutnya
          </button>
        </nav>
      )}
    </section>
  );
}
