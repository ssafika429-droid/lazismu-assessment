import { useCallback, useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  FiArchive,
  FiTrash2,
  FiBookOpen,
  FiPlus,
  FiRefreshCw,
} from "react-icons/fi";
import NavbarHeader from "../../layouts/NavbarHeader";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import {
  getQuestionBankErrorMessage,
  questionBankService,
  unwrapApiList,
} from "../../services/api";
import { formatScale, responseTypeLabel } from "../../services/questionBankReadiness";
import "../../styles/global.css";
import "../../styles/question-bank.css";
import ConfirmDialog from "../../components/ConfirmDialog.jsx";
import Alert from "../../components/Alert";

const EMPTY_QUESTION_FORM = {
  prompt: "",
  response_type: "SCORE",
  scale_min: "1",
  scale_max: "10",
};

function readPage(response) {
  return {
    items: unwrapApiList(response.data),
    meta: response.data?.meta ?? null,
  };
}

function safeError(error, fallback) {
  return getQuestionBankErrorMessage(error, fallback);
}

function errorText(error) {
  return error?.response?.status === 422
    ? safeError(error, "Periksa kembali data yang diisi.")
    : safeError(error, "Perubahan belum berhasil disimpan.");
}

// Halaman Bank Soal: kumpulan soal umum yang dapat dipakai di beberapa jenis asesmen.
// Penyusunan soal per jenis asesmen ada di halaman terpisah "Susun Soal Asesmen" (/susun-soal).
export default function QuestionBankManagement({ embedded = false, assessmentTypeCode = null } = {}) {
  const location = useLocation();

  if (embedded) {
    return <BankSoalPage embedded assessmentTypeCode={assessmentTypeCode} />;
  }

  // Tautan lama (mis. dari formulir penilaian) yang membuka tab "Konfigurasi asesmen"
  // diarahkan ke halaman Susun Soal Asesmen dengan jenis asesmen yang sama.
  if (location.state?.activeTab === "configurations") {
    return (
      <Navigate
        to="/susun-soal"
        replace
        state={{ assessmentTypeId: location.state?.assessmentTypeId }}
      />
    );
  }

  return <BankSoalPage />;
}

// Ringkasan pemakaian soal per objek asesmen, dari field `usage` API (hanya versi DRAFT/PUBLISHED).
function usageLabel(entry) {
  const name = entry.assessment_type?.name ?? entry.assessment_type?.code ?? "Jenis asesmen";
  const status = entry.status === "PUBLISHED" ? "terbit" : "draf";
  return `${name} · Versi ${entry.version_number ?? "—"} (${status})`;
}

function BankSoalPage({ embedded = false, assessmentTypeCode = null }) {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [questions, setQuestions] = useState([]);
  const [questionPage, setQuestionPage] = useState(1);
  const [questionMeta, setQuestionMeta] = useState(null);
  const [questionSearch, setQuestionSearch] = useState("");
  const [questionResponseType, setQuestionResponseType] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [questionForm, setQuestionForm] = useState(EMPTY_QUESTION_FORM);
  const [questionSaving, setQuestionSaving] = useState(false);
  const [expandedQuestionId, setExpandedQuestionId] = useState(null);
  const [versions, setVersions] = useState([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionForm, setVersionForm] = useState(EMPTY_QUESTION_FORM);
  const [versionSaving, setVersionSaving] = useState(false);

  const loadQuestions = useCallback(async () => {
    setQuestionsLoading(true);
    try {
      const response = await questionBankService.listQuestions({
        search: questionSearch.trim() || undefined,
        response_type: questionResponseType || undefined,
        archived: showArchived ? "include" : "exclude",
        per_page: 100,
        page: questionPage,
      });
      const page = readPage(response);
      setQuestions(page.items);
      setQuestionMeta(page.meta);
    } catch (error) {
      setErrorMessage(safeError(error, "Daftar soal belum dapat dimuat."));
    } finally {
      setQuestionsLoading(false);
    }
  }, [questionPage, questionResponseType, questionSearch, showArchived]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) loadQuestions();
    });
    return () => {
      active = false;
    };
  }, [loadQuestions]);

  const handleCreateQuestion = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setMessage("");
    setQuestionSaving(true);
    try {
      const payload = {
        prompt: questionForm.prompt.trim(),
        response_type: questionForm.response_type,
        ...(questionForm.response_type === "SCORE"
          ? {
              scale_min: questionForm.scale_min,
              scale_max: questionForm.scale_max,
            }
          : {}),
      };
      await questionBankService.createQuestion(payload);
      setQuestionForm(EMPTY_QUESTION_FORM);
      setQuestionPage(1);
      setMessage("Soal berhasil dibuat.");
      await loadQuestions();
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setQuestionSaving(false);
    }
  };

  const handleCreateVersion = async (event, question) => {
    event.preventDefault();
    setErrorMessage("");
    setMessage("");
    setVersionSaving(true);
    try {
      await questionBankService.createVersion(question.id, {
        prompt: versionForm.prompt.trim(),
        response_type: versionForm.response_type,
        ...(versionForm.response_type === "SCORE"
          ? {
              scale_min: versionForm.scale_min,
              scale_max: versionForm.scale_max,
            }
          : {}),
      });
      setVersionForm(EMPTY_QUESTION_FORM);
      setMessage("Revisi soal baru berhasil dibuat. Revisi sebelumnya tetap tersimpan dan asesmen yang sudah berjalan tidak berubah.");
      await loadQuestions();
      const response = await questionBankService.listVersions(question.id, {
        per_page: 100,
        page: 1,
      });
      setVersions(readPage(response).items);
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setVersionSaving(false);
    }
  };

  const toggleVersions = async (question) => {
    setErrorMessage("");
    if (String(expandedQuestionId) === String(question.id)) {
      setExpandedQuestionId(null);
      setVersions([]);
      return;
    }
    setExpandedQuestionId(question.id);
    setVersionsLoading(true);
    try {
      const response = await questionBankService.listVersions(question.id, {
        per_page: 100,
        page: 1,
      });
      setVersions(readPage(response).items);
    } catch (error) {
      setErrorMessage(safeError(error, "Riwayat revisi soal belum dapat dimuat."));
    } finally {
      setVersionsLoading(false);
    }
  };

  const toggleArchive = async (question) => {
    setErrorMessage("");
    setMessage("");
    try {
      if (question.archived_at) {
        await questionBankService.restoreQuestion(question.id);
        setMessage("Soal berhasil dipulihkan.");
      } else {
        await questionBankService.archiveQuestion(question.id);
        setMessage("Soal diarsipkan dari Bank Soal. Versi konfigurasi yang sudah terbit dan riwayat asesmen tidak berubah.");
      }
      await loadQuestions();
    } catch (error) {
      setErrorMessage(errorText(error));
    }
  };

  const confirmDeleteQuestion = async () => {
    const target = deleteTarget;
    if (!target) return;
    setDeleting(true);
    setErrorMessage("");
    setMessage("");
    try {
      await questionBankService.deleteQuestion(target.id);
      setMessage("Soal berhasil dihapus permanen.");
      setDeleteTarget(null);
      await loadQuestions();
    } catch (error) {
      setDeleteTarget(null);
      setErrorMessage(errorText(error));
    } finally {
      setDeleting(false);
    }
  };

  const updateQuestionForm = (key, value) => {
    setQuestionForm((current) => ({ ...current, [key]: value }));
  };
  const updateVersionForm = (key, value) => {
    setVersionForm((current) => ({ ...current, [key]: value }));
  };

  const renderQuestionFields = (form, update, idPrefix) => (
    <>
      <label className="qb-field">
        <span>Isi soal</span>
        <textarea
          required
          rows={4}
          value={form.prompt}
          onChange={(event) => update("prompt", event.target.value)}
          placeholder="Tuliskan soal dengan jelas."
        />
      </label>
      <div className="qb-form-row">
        <label className="qb-field">
          <span>Jenis jawaban</span>
          <select
            value={form.response_type}
            onChange={(event) => update("response_type", event.target.value)}
          >
            <option value="SCORE">Skor</option>
            <option value="TEXT">Uraian</option>
          </select>
        </label>
        {form.response_type === "SCORE" && (
          <>
            <label className="qb-field">
              <span>Skor minimum</span>
              <input
                id={`${idPrefix}-min`}
                type="number"
                min="0"
                max="999.99"
                step="0.01"
                required
                value={form.scale_min}
                onChange={(event) => update("scale_min", event.target.value)}
              />
            </label>
            <label className="qb-field">
              <span>Skor maksimum</span>
              <input
                id={`${idPrefix}-max`}
                type="number"
                min="0.01"
                max="999.99"
                step="0.01"
                required
                value={form.scale_max}
                onChange={(event) => update("scale_max", event.target.value)}
              />
            </label>
          </>
        )}
      </div>
    </>
  );

  const questionPages = questionMeta?.last_page ?? 1;

  const objectNote = embedded ? (
    <aside className="qb-note qb-note--warning" aria-label="Bank soal bersama">
      <strong>Bank Soal dipakai bersama oleh keempat objek asesmen.</strong>
      {" "}Database belum memisahkan soal per objek, sehingga mengubah isi soal di sini juga terlihat di objek lain
      {" "}yang memakai soal tersebut (sebagai revisi baru; formulir yang sudah terbit dan asesmen berjalan tidak berubah).
      {" "}Lihat kolom pemakaian untuk mengetahui objek mana yang memakai setiap soal.
    </aside>
  ) : null;

  const pageBody = (
    <>
          <aside className="qb-note" aria-label="Revisi soal dan versi konfigurasi">
            <strong>Revisi soal berbeda dengan versi konfigurasi.</strong>
            {" "}Mengubah isi soal membuat <em>revisi soal</em> baru; revisi lama tetap tersimpan dan asesmen
            {" "}yang sudah berjalan tetap memakai soal yang dulu dipakai. <em>Versi konfigurasi</em> adalah
            {" "}susunan soal per jenis asesmen di Susun Soal Asesmen. Soal tidak dapat dihapus: soal yang tidak
            {" "}dipakai lagi cukup diarsipkan.
          </aside>

          {errorMessage && <Alert variant="error">{errorMessage}</Alert>}
          {message && <Alert variant="success" focusOnShow onClose={() => setMessage("")}>{message}</Alert>}

            <div className="qb-library-layout">
              <section className="qb-panel qb-library">
                <div className="qb-panel-heading">
                  <div>
                    <h2>Daftar soal</h2>
                    <p>Saat dipilih di Susun Soal Asesmen, revisi terbaru dipakai secara bawaan.</p>
                  </div>
                  <span>{questionMeta?.total ?? questions.length} total</span>
                </div>

                <div className="qb-filters">
                  <label className="qb-field">
                    <span>Cari soal</span>
                    <input
                      type="search"
                      value={questionSearch}
                      onChange={(event) => {
                        setQuestionSearch(event.target.value);
                        setQuestionPage(1);
                      }}
                      placeholder="Cari berdasarkan teks"
                    />
                  </label>
                  <label className="qb-field">
                    <span>Jenis jawaban</span>
                    <select
                      value={questionResponseType}
                      onChange={(event) => {
                        setQuestionResponseType(event.target.value);
                        setQuestionPage(1);
                      }}
                    >
                      <option value="">Semua jenis</option>
                      <option value="SCORE">Skor</option>
                      <option value="TEXT">Uraian</option>
                    </select>
                  </label>
                  <label className="qb-checkbox">
                    <input
                      type="checkbox"
                      checked={showArchived}
                      onChange={(event) => {
                        setShowArchived(event.target.checked);
                        setQuestionPage(1);
                      }}
                    />
                    Tampilkan arsip
                  </label>
                </div>

                {questionsLoading ? (
                  <p className="qb-empty" role="status">Memuat daftar soal...</p>
                ) : questions.length === 0 ? (
                  <div className="qb-empty">
                    <FiBookOpen size={22} />
                    <p>Belum ada soal yang cocok.</p>
                    <span>Buat soal baru atau ubah filter pencarian.</span>
                  </div>
                ) : (
                  <div className="qb-question-list">
                    {questions.map((question) => (
                      <article className="qb-question-row" key={question.id}>
                        <div className="qb-question-row__main">
                          <div className="qb-question-row__topline">
                            <span className="qb-type-tag">
                              {responseTypeLabel(question.latest_version?.response_type)}
                            </span>
                            <span className={question.archived_at ? "qb-status qb-status--muted" : "qb-status qb-status--active"}>
                              {question.archived_at ? "Diarsipkan" : "Aktif"}
                            </span>
                            <span className="qb-version">Revisi {question.latest_version?.version_number ?? "—"}</span>
                          </div>
                          <p>{question.latest_version?.prompt ?? "Revisi soal tidak tersedia."}</p>
                          {question.latest_version?.response_type === "SCORE" && (
                            <small>
                              Skala {formatScale(question.latest_version.scale_min, question.latest_version.scale_max)}
                            </small>
                          )}
                          {Array.isArray(question.usage) && (
                            <ul className="qb-usage" aria-label={`Pemakaian soal ${question.id}`}>
                              {question.usage.length === 0 ? (
                                <li className="qb-usage__empty">Belum dipakai di formulir mana pun</li>
                              ) : question.usage.map((entry) => (
                                <li
                                  key={entry.configuration_id}
                                  className={entry.assessment_type?.code === assessmentTypeCode ? "is-current" : undefined}
                                >
                                  {usageLabel(entry)}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <div className="qb-row-actions">
                          <button
                            type="button"
                            onClick={() => toggleVersions(question)}
                            aria-expanded={String(expandedQuestionId) === String(question.id)}
                          >
                            Riwayat revisi
                          </button>
                          <button
                            type="button"
                            disabled={question.archived_at != null}
                            onClick={() => {
                              setExpandedQuestionId(question.id);
                              setVersionForm({
                                prompt: question.latest_version?.prompt ?? "",
                                response_type: question.latest_version?.response_type ?? "SCORE",
                                scale_min: question.latest_version?.scale_min ?? "1",
                                scale_max: question.latest_version?.scale_max ?? "10",
                              });
                              if (String(expandedQuestionId) !== String(question.id)) {
                                toggleVersions(question);
                              }
                            }}
                          >
                            Revisi baru
                          </button>
                          <button
                            type="button"
                            className="qb-archive-action"
                            onClick={() => toggleArchive(question)}
                            aria-label={question.archived_at ? "Pulihkan soal" : "Arsipkan soal"}
                          >
                            {question.archived_at ? <FiRefreshCw /> : <FiArchive />}
                            {question.archived_at ? "Pulihkan" : "Arsipkan"}
                          </button>
                          {question.is_deletable ? (
                            <button
                              type="button"
                              className="qb-archive-action"
                              onClick={() => setDeleteTarget(question)}
                              aria-label="Hapus soal permanen"
                            >
                              <FiTrash2 />
                              Hapus
                            </button>
                          ) : (
                            <span className="row-action-hint" title={question.delete_block_reason ?? ""}>
                              Tidak dapat dihapus: {question.delete_block_reason ?? "soal sudah digunakan."}
                            </span>
                          )}
                        </div>

                        {String(expandedQuestionId) === String(question.id) && (
                          <div className="qb-version-panel">
                            <div className="qb-version-panel__heading">
                              <strong>Revisi tersimpan</strong>
                              {versionsLoading && <span role="status">Memuat...</span>}
                            </div>
                            {versions.map((version) => (
                              <div className="qb-version-row" key={version.id}>
                                <span>Revisi {version.version_number}</span>
                                <p>{version.prompt}</p>
                                <small>
                                  {version.response_type === "SCORE"
                                    ? `Skor ${formatScale(version.scale_min, version.scale_max)}`
                                    : "Uraian"}
                                </small>
                              </div>
                            ))}
                            {versions.length === 0 && !versionsLoading && (
                              <p className="qb-empty-inline">Belum ada revisi.</p>
                            )}
                            {!question.archived_at && (
                              <form onSubmit={(event) => handleCreateVersion(event, question)} className="qb-version-form">
                                <h3>Buat revisi soal berikutnya</h3>
                                {renderQuestionFields(versionForm, updateVersionForm, `version-${question.id}`)}
                                <button type="submit" disabled={versionSaving}>
                                  {versionSaving ? "Menyimpan..." : "Simpan revisi"}
                                </button>
                              </form>
                            )}
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}

                <div className="qb-pagination">
                  <button
                    type="button"
                    disabled={questionPage <= 1 || questionsLoading}
                    onClick={() => setQuestionPage((page) => page - 1)}
                  >
                    Sebelumnya
                  </button>
                  <span>Halaman {questionMeta?.current_page ?? questionPage} dari {questionPages}</span>
                  <button
                    type="button"
                    disabled={questionPage >= questionPages || questionsLoading}
                    onClick={() => setQuestionPage((page) => page + 1)}
                  >
                    Berikutnya
                  </button>
                </div>
              </section>

              <aside className="qb-panel qb-create-panel">
                <div className="qb-panel-heading">
                  <div>
                    <h2>Soal baru</h2>
                    <p>Perubahan isi berikutnya disimpan sebagai revisi soal baru.</p>
                  </div>
                  <FiPlus aria-hidden="true" />
                </div>
                <form onSubmit={handleCreateQuestion}>
                  {renderQuestionFields(questionForm, updateQuestionForm, "new-question")}
                  <button className="qb-primary-button" type="submit" disabled={questionSaving}>
                    {questionSaving ? "Menyimpan..." : "Buat soal"}
                  </button>
                </form>
              </aside>
            </div>
    </>
  );

  if (embedded) {
    return (
      <div className="qb-embedded">
        {objectNote}
        {pageBody}
      </div>
    );
  }

  return (
    <div className="qb-shell">
      <SidebarDinamis
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <main className="qb-main">
        <NavbarHeader
          breadcrumbText={<>Lazismu &gt; SDA / Penilai &gt; Kelola Asesmen &gt; <strong>Bank Soal</strong></>}
          onToggleSidebar={() => setSidebarOpen((open) => !open)}
        />
        <div className="qb-content">
          <header className="qb-page-heading">
            <div className="qb-page-heading__mark" aria-hidden="true">
              <FiBookOpen size={24} />
            </div>
            <div>
              <h1>Bank Soal</h1>
              <p>
                Kumpulan soal umum yang dapat dipakai di beberapa jenis asesmen. Soal di sini belum
                terhubung ke indikator; hubungan soal dengan indikator diatur di Susun Soal Asesmen.
              </p>
            </div>
          </header>

          <nav className="qb-flow" aria-label="Alur Kelola Asesmen">
            <button type="button" onClick={() => navigate("/indikator")}>
              <span>1</span> Indikator Penilaian
            </button>
            <button type="button" aria-current="page" className="is-current">
              <span>2</span> Bank Soal
            </button>
            <button type="button" onClick={() => navigate("/susun-soal")}>
              <span>3</span> Susun Soal Asesmen
            </button>
          </nav>

          {pageBody}
        </div>
      </main>
      <ConfirmDialog
        open={deleteTarget != null}
        title="Hapus soal secara permanen?"
        confirmLabel="Hapus permanen"
        busy={deleting}
        onConfirm={confirmDeleteQuestion}
        onCancel={() => setDeleteTarget(null)}
      >
        <p>
          &ldquo;{deleteTarget?.latest_version?.prompt}&rdquo;
        </p>
        <p>
          Soal dan seluruh riwayat revisinya akan dihapus dan tidak dapat dikembalikan. Soal ini belum
          pernah dipakai di formulir maupun asesmen. Jika ragu, gunakan Arsipkan.
        </p>
      </ConfirmDialog>
    </div>
  );
}
