import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  FiArchive,
  FiArrowDown,
  FiArrowUp,
  FiBookOpen,
  FiLayers,
  FiPlus,
  FiRefreshCw,
} from "react-icons/fi";
import NavbarHeader from "../../layouts/NavbarHeader";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import {
  getQuestionBankErrorMessage,
  assessmentTypeService,
  indicatorService,
  questionBankService,
  unwrapApiList,
} from "../../services/api";
import "../../styles/global.css";
import "../../styles/question-bank.css";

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

export default function QuestionBankManagement() {
  const location = useLocation();
  const configurationListRequest = useRef(0);
  const configurationDetailRequest = useRef(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const requestedTypeId = Number(location.state?.assessmentTypeId);
  const [activeTab, setActiveTab] = useState(
    location.state?.activeTab === "configurations" ? "configurations" : "questions",
  );
  const [assessmentTypes, setAssessmentTypes] = useState([]);
  const [assessmentTypesLoading, setAssessmentTypesLoading] = useState(true);
  const [assessmentTypeId, setAssessmentTypeId] = useState(
    Number.isInteger(requestedTypeId) && requestedTypeId > 0
      ? requestedTypeId
      : "",
  );
  const [message, setMessage] = useState("");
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

  const [indicators, setIndicators] = useState([]);
  const [indicatorsLoading, setIndicatorsLoading] = useState(false);
  const [configurations, setConfigurations] = useState([]);
  const [configurationPage, setConfigurationPage] = useState(1);
  const [configurationMeta, setConfigurationMeta] = useState(null);
  const [configurationsLoading, setConfigurationsLoading] = useState(false);
  const [selectedConfigurationId, setSelectedConfigurationId] = useState(null);
  const [configuration, setConfiguration] = useState(null);
  const [configurationLoading, setConfigurationLoading] = useState(false);
  const [configurationSaving, setConfigurationSaving] = useState(false);
  const [copyFromConfigurationId, setCopyFromConfigurationId] = useState("");
  const [selectedQuestionId, setSelectedQuestionId] = useState("");
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [questionVersions, setQuestionVersions] = useState([]);
  const [questionVersionsLoading, setQuestionVersionsLoading] = useState(false);
  const [selectedIndicatorId, setSelectedIndicatorId] = useState("");
  const [newItemRequired, setNewItemRequired] = useState(true);
  const [itemDrafts, setItemDrafts] = useState({});
  const [itemSavingId, setItemSavingId] = useState(null);

  const selectedType = useMemo(
    () => assessmentTypes.find(
      (type) => Number(type.id) === Number(assessmentTypeId),
    ),
    [assessmentTypeId, assessmentTypes],
  );
  const selectedQuestion = useMemo(
    () => questions.find((question) => String(question.id) === selectedQuestionId),
    [questions, selectedQuestionId],
  );
  const selectedQuestionVersion = useMemo(
    () => questionVersions.find((version) => String(version.id) === selectedVersionId),
    [questionVersions, selectedVersionId],
  );
  const configurationItems = configuration?.items ?? [];
  const isDraft = configuration?.status === "DRAFT";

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
      setErrorMessage(safeError(error, "Daftar pertanyaan belum dapat dimuat."));
    } finally {
      setQuestionsLoading(false);
    }
  }, [questionPage, questionResponseType, questionSearch, showArchived]);

  const loadConfigurations = useCallback(async () => {
    if (!selectedType) return;
    const request = ++configurationListRequest.current;
    const typeId = selectedType.id;
    setConfigurationsLoading(true);
    try {
      const response = await questionBankService.listConfigurations({
        assessment_type_id: typeId,
        per_page: 100,
        page: configurationPage,
      });
      const page = readPage(response);
      if (request === configurationListRequest.current) {
        setConfigurations(page.items);
        setConfigurationMeta(page.meta);
      }
    } catch (error) {
      if (request === configurationListRequest.current) {
        setErrorMessage(safeError(error, "Daftar konfigurasi belum dapat dimuat."));
      }
    } finally {
      if (request === configurationListRequest.current) {
        setConfigurationsLoading(false);
      }
    }
  }, [configurationPage, selectedType]);

  const loadConfiguration = useCallback(async (configurationId) => {
    const request = ++configurationDetailRequest.current;
    if (!configurationId) {
      setConfiguration(null);
      return null;
    }

    setConfigurationLoading(true);
    try {
      const response = await questionBankService.getConfiguration(configurationId);
      const loadedConfiguration = response.data?.data;
      if (!loadedConfiguration || !Array.isArray(loadedConfiguration.items)) {
        throw new Error("Bentuk data konfigurasi dari server tidak sesuai kontrak.");
      }
      if (request === configurationDetailRequest.current) {
        setConfiguration(loadedConfiguration);
        setItemDrafts(Object.fromEntries(
          loadedConfiguration.items.map((item) => [
            String(item.id),
            {
              indicator_id: item.indicator_id == null ? "" : String(item.indicator_id),
              is_required: Boolean(item.is_required),
            },
          ]),
        ));
      }
      return loadedConfiguration;
    } catch (error) {
      if (request === configurationDetailRequest.current) {
        setErrorMessage(safeError(error, "Detail konfigurasi belum dapat dimuat."));
      }
      return null;
    } finally {
      if (request === configurationDetailRequest.current) {
        setConfigurationLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    assessmentTypeService
      .list()
      .then((response) => {
        const types = unwrapApiList(response.data);
        if (!active) return;
        setAssessmentTypes(types);
        setAssessmentTypeId((current) => {
          if (types.some((type) => Number(type.id) === Number(current))) {
            return Number(current);
          }
          if (types.some((type) => Number(type.id) === requestedTypeId)) {
            return requestedTypeId;
          }
          return types[0]?.id ?? "";
        });
      })
      .catch((error) => {
        if (active) {
          setAssessmentTypes([]);
          setErrorMessage(safeError(error, "Jenis asesmen belum dapat dimuat."));
        }
      })
      .finally(() => {
        if (active) setAssessmentTypesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [requestedTypeId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) loadQuestions();
    });
    return () => {
      active = false;
    };
  }, [loadQuestions]);

  useEffect(() => {
    if (!selectedType) return undefined;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setIndicatorsLoading(true);
      try {
        const response = await indicatorService.list({
          assessment_type: selectedType.code,
        });
        if (active) setIndicators(unwrapApiList(response.data));
      } catch (error) {
        if (active) {
          setIndicators([]);
          setErrorMessage(safeError(error, "Indikator untuk jenis asesmen belum dapat dimuat."));
        }
      } finally {
        if (active) setIndicatorsLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [selectedType]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) loadConfigurations();
    });
    return () => {
      active = false;
    };
  }, [loadConfigurations]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (configurations.length === 0) {
        setSelectedConfigurationId(null);
        setConfiguration(null);
        return;
      }

      if (!configurations.some(
        (item) => String(item.id) === String(selectedConfigurationId),
      )) {
        setSelectedConfigurationId(configurations[0].id);
      }
    });
    return () => {
      active = false;
    };
  }, [configurations, selectedConfigurationId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (!selectedConfigurationId) {
        setConfiguration(null);
        return;
      }
      loadConfiguration(selectedConfigurationId);
    });
    return () => {
      active = false;
    };
  }, [loadConfiguration, selectedConfigurationId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      if (!selectedQuestionId) {
        setQuestionVersions([]);
        setSelectedVersionId("");
        return;
      }

      setQuestionVersionsLoading(true);
      try {
        const response = await questionBankService.listVersions(
          selectedQuestionId,
          { per_page: 100, page: 1 },
        );
        if (!active) return;
        const loadedVersions = readPage(response).items;
        setQuestionVersions(loadedVersions);
        const latestVersion = selectedQuestion?.latest_version;
        const defaultVersion = loadedVersions.find(
          (version) => String(version.id) === String(latestVersion?.id),
        ) ?? loadedVersions.at(-1);
        setSelectedVersionId(defaultVersion ? String(defaultVersion.id) : "");
      } catch (error) {
        if (active) {
          setQuestionVersions([]);
          setErrorMessage(safeError(error, "Versi pertanyaan belum dapat dimuat."));
        }
      } finally {
        if (active) setQuestionVersionsLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [selectedQuestion, selectedQuestionId]);

  const selectType = (event) => {
    setAssessmentTypeId(Number(event.target.value));
    setConfigurationPage(1);
    setSelectedConfigurationId(null);
    setConfigurations([]);
    setConfigurationMeta(null);
    setConfiguration(null);
    setItemDrafts({});
    setCopyFromConfigurationId("");
    setErrorMessage("");
    setMessage("");
  };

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
      setMessage("Pertanyaan berhasil dibuat.");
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
      setMessage("Versi baru berhasil dibuat. Versi sebelumnya tetap tersimpan.");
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
      setErrorMessage(safeError(error, "Riwayat versi belum dapat dimuat."));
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
        setMessage("Pertanyaan berhasil dipulihkan.");
      } else {
        await questionBankService.archiveQuestion(question.id);
        setMessage("Pertanyaan berhasil diarsipkan.");
      }
      await loadQuestions();
    } catch (error) {
      setErrorMessage(errorText(error));
    }
  };

  const createConfiguration = async (event) => {
    event.preventDefault();
    if (!selectedType) return;
    setErrorMessage("");
    setMessage("");
    setConfigurationSaving(true);
    try {
      const response = await questionBankService.createConfiguration({
        assessment_type_id: selectedType.id,
        ...(copyFromConfigurationId
          ? { copy_from_configuration_id: Number(copyFromConfigurationId) }
          : {}),
      });
      const created = response.data?.data;
      setMessage("Draft konfigurasi berhasil dibuat.");
      setCopyFromConfigurationId("");
      await loadConfigurations();
      if (created?.id) {
        setSelectedConfigurationId(created.id);
        await loadConfiguration(created.id);
      }
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setConfigurationSaving(false);
    }
  };

  const addItem = async (event) => {
    event.preventDefault();
    if (!configuration || !selectedQuestion || !selectedQuestionVersion) return;
    setErrorMessage("");
    setMessage("");
    setConfigurationSaving(true);
    try {
      const indicatorId = selectedIndicatorId
        ? Number(selectedIndicatorId)
        : null;
      await questionBankService.addConfigurationItem(configuration.id, {
        question_version_id: Number(selectedVersionId),
        indicator_id: indicatorId,
        is_required: newItemRequired,
        display_order: configurationItems.length + 1,
      });
      setSelectedQuestionId("");
      setSelectedVersionId("");
      setSelectedIndicatorId("");
      setNewItemRequired(true);
      setMessage("Pertanyaan ditambahkan ke draft konfigurasi.");
      await loadConfiguration(configuration.id);
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setConfigurationSaving(false);
    }
  };

  const saveItem = async (item) => {
    const draft = itemDrafts[String(item.id)];
    if (!draft) return;
    setErrorMessage("");
    setMessage("");
    setItemSavingId(item.id);
    try {
      await questionBankService.updateConfigurationItem(
        configuration.id,
        item.id,
        {
          indicator_id: draft.indicator_id ? Number(draft.indicator_id) : null,
          is_required: draft.is_required,
        },
      );
      setMessage("Pengaturan pertanyaan berhasil diperbarui.");
      await loadConfiguration(configuration.id);
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setItemSavingId(null);
    }
  };

  const removeItem = async (item) => {
    setErrorMessage("");
    setMessage("");
    setConfigurationSaving(true);
    try {
      await questionBankService.removeConfigurationItem(configuration.id, item.id);
      setMessage("Pertanyaan dihapus dari draft konfigurasi.");
      await loadConfiguration(configuration.id);
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setConfigurationSaving(false);
    }
  };

  const moveItem = async (index, direction) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= configurationItems.length) return;
    const itemIds = configurationItems.map((item) => item.id);
    [itemIds[index], itemIds[nextIndex]] = [itemIds[nextIndex], itemIds[index]];
    setErrorMessage("");
    setConfigurationSaving(true);
    try {
      await questionBankService.reorderConfigurationItems(configuration.id, itemIds);
      setMessage("Urutan pertanyaan berhasil diperbarui.");
      await loadConfiguration(configuration.id);
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setConfigurationSaving(false);
    }
  };

  const publishConfiguration = async () => {
    if (!configuration) return;
    setErrorMessage("");
    setMessage("");
    setConfigurationSaving(true);
    try {
      await questionBankService.publishConfiguration(configuration.id);
      setMessage("Konfigurasi berhasil dipublikasikan. Assessment baru akan memakai snapshot ini.");
      await loadConfigurations();
      await loadConfiguration(configuration.id);
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setConfigurationSaving(false);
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
        <span>Pertanyaan</span>
        <textarea
          required
          rows={4}
          value={form.prompt}
          onChange={(event) => update("prompt", event.target.value)}
          placeholder="Tuliskan pertanyaan dengan jelas."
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
  const configurationPages = configurationMeta?.last_page ?? 1;

  return (
    <div className="qb-shell">
      <SidebarDinamis
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <main className="qb-main">
        <NavbarHeader
          breadcrumbText={<>Lazismu &gt; SDA / Penilai &gt; <strong>Bank Pertanyaan</strong></>}
          onToggleSidebar={() => setSidebarOpen((open) => !open)}
        />
        <div className="qb-content">
          <header className="qb-page-heading">
            <div className="qb-page-heading__mark" aria-hidden="true">
              <FiBookOpen size={24} />
            </div>
            <div>
              <h1>Bank Pertanyaan</h1>
              <p>
                Susun pertanyaan dan terbitkan konfigurasi yang akan dipakai
                asesmen baru.
              </p>
            </div>
          </header>

          <div className="qb-tabs" role="tablist" aria-label="Pengelolaan Question Bank">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "questions"}
              className={activeTab === "questions" ? "is-active" : ""}
              onClick={() => setActiveTab("questions")}
            >
              <FiBookOpen aria-hidden="true" />
              Pertanyaan
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "configurations"}
              className={activeTab === "configurations" ? "is-active" : ""}
              onClick={() => setActiveTab("configurations")}
            >
              <FiLayers aria-hidden="true" />
              Konfigurasi asesmen
            </button>
          </div>

          {errorMessage && <p className="qb-alert qb-alert--error" role="alert">{errorMessage}</p>}
          {message && <p className="qb-alert qb-alert--success" role="status">{message}</p>}

          {activeTab === "questions" ? (
            <div className="qb-library-layout">
              <section className="qb-panel qb-library">
                <div className="qb-panel-heading">
                  <div>
                    <h2>Daftar pertanyaan</h2>
                    <p>Versi terbaru dipakai saat pertanyaan ditambahkan ke draft.</p>
                  </div>
                  <span>{questionMeta?.total ?? questions.length} total</span>
                </div>

                <div className="qb-filters">
                  <label className="qb-field">
                    <span>Cari pertanyaan</span>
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
                  <p className="qb-empty" role="status">Memuat daftar pertanyaan...</p>
                ) : questions.length === 0 ? (
                  <div className="qb-empty">
                    <FiBookOpen size={22} />
                    <p>Belum ada pertanyaan yang cocok.</p>
                    <span>Buat pertanyaan baru atau ubah filter pencarian.</span>
                  </div>
                ) : (
                  <div className="qb-question-list">
                    {questions.map((question) => (
                      <article className="qb-question-row" key={question.id}>
                        <div className="qb-question-row__main">
                          <div className="qb-question-row__topline">
                            <span className="qb-type-tag">
                              {question.latest_version?.response_type === "SCORE" ? "Skor" : "Uraian"}
                            </span>
                            <span className={question.archived_at ? "qb-status qb-status--muted" : "qb-status qb-status--active"}>
                              {question.archived_at ? "Diarsipkan" : "Aktif"}
                            </span>
                            <span className="qb-version">v{question.latest_version?.version_number ?? "—"}</span>
                          </div>
                          <p>{question.latest_version?.prompt ?? "Versi pertanyaan tidak tersedia."}</p>
                          {question.latest_version?.response_type === "SCORE" && (
                            <small>
                              Skala {question.latest_version.scale_min}–{question.latest_version.scale_max}
                            </small>
                          )}
                        </div>
                        <div className="qb-row-actions">
                          <button
                            type="button"
                            onClick={() => toggleVersions(question)}
                            aria-expanded={String(expandedQuestionId) === String(question.id)}
                          >
                            Riwayat versi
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
                            Versi baru
                          </button>
                          <button
                            type="button"
                            className="qb-archive-action"
                            onClick={() => toggleArchive(question)}
                            aria-label={question.archived_at ? "Pulihkan pertanyaan" : "Arsipkan pertanyaan"}
                          >
                            {question.archived_at ? <FiRefreshCw /> : <FiArchive />}
                            {question.archived_at ? "Pulihkan" : "Arsipkan"}
                          </button>
                        </div>

                        {String(expandedQuestionId) === String(question.id) && (
                          <div className="qb-version-panel">
                            <div className="qb-version-panel__heading">
                              <strong>Versi tersimpan</strong>
                              {versionsLoading && <span role="status">Memuat...</span>}
                            </div>
                            {versions.map((version) => (
                              <div className="qb-version-row" key={version.id}>
                                <span>v{version.version_number}</span>
                                <p>{version.prompt}</p>
                                <small>
                                  {version.response_type === "SCORE"
                                    ? `Skor ${version.scale_min}–${version.scale_max}`
                                    : "Uraian"}
                                </small>
                              </div>
                            ))}
                            {versions.length === 0 && !versionsLoading && (
                              <p className="qb-empty-inline">Belum ada versi.</p>
                            )}
                            {!question.archived_at && (
                              <form onSubmit={(event) => handleCreateVersion(event, question)} className="qb-version-form">
                                <h3>Buat versi berikutnya</h3>
                                {renderQuestionFields(versionForm, updateVersionForm, `version-${question.id}`)}
                                <button type="submit" disabled={versionSaving}>
                                  {versionSaving ? "Menyimpan..." : "Simpan versi"}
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
                    <h2>Pertanyaan baru</h2>
                    <p>Perubahan isi berikutnya dibuat sebagai versi baru.</p>
                  </div>
                  <FiPlus aria-hidden="true" />
                </div>
                <form onSubmit={handleCreateQuestion}>
                  {renderQuestionFields(questionForm, updateQuestionForm, "new-question")}
                  <button className="qb-primary-button" type="submit" disabled={questionSaving}>
                    {questionSaving ? "Menyimpan..." : "Buat pertanyaan"}
                  </button>
                </form>
              </aside>
            </div>
          ) : (
            <div className="qb-config-layout">
              <section className="qb-panel qb-config-index">
                <label className="qb-field">
                  <span>Jenis asesmen</span>
                  <select
                    value={assessmentTypeId}
                    onChange={selectType}
                    disabled={assessmentTypesLoading || assessmentTypes.length === 0}
                  >
                    {assessmentTypes.map((type) => (
                      <option value={type.id} key={type.id}>{type.name}</option>
                    ))}
                  </select>
                </label>
                <div className="qb-panel-heading">
                  <div>
                    <h2>Versi konfigurasi</h2>
                    <p>{selectedType?.code}</p>
                  </div>
                  <span>{configurationMeta?.total ?? configurations.length}</span>
                </div>
                <form className="qb-create-config" onSubmit={createConfiguration}>
                  <label className="qb-field">
                    <span>Salin dari versi (opsional)</span>
                    <select
                      value={copyFromConfigurationId}
                      onChange={(event) => setCopyFromConfigurationId(event.target.value)}
                    >
                      <option value="">Mulai dengan konfigurasi kosong</option>
                      {configurations.map((item) => (
                        <option value={item.id} key={item.id}>
                          v{item.version_number} · {item.status}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="qb-primary-button" type="submit" disabled={configurationSaving || !selectedType}>
                    {configurationSaving ? "Membuat..." : "Buat draft"}
                  </button>
                </form>

                {configurationsLoading ? (
                  <p className="qb-empty" role="status">Memuat konfigurasi...</p>
                ) : configurations.length === 0 ? (
                  <div className="qb-empty">
                    <FiLayers size={22} />
                    <p>Belum ada konfigurasi.</p>
                    <span>Buat draft untuk mulai memilih pertanyaan.</span>
                  </div>
                ) : (
                  <div className="qb-configuration-list">
                    {configurations.map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        className={`qb-configuration-choice ${String(item.id) === String(selectedConfigurationId) ? "is-selected" : ""}`}
                        onClick={() => setSelectedConfigurationId(item.id)}
                      >
                        <span className={`qb-status qb-status--${item.status.toLowerCase()}`}>
                          {item.status}
                        </span>
                        <strong>Versi {item.version_number}</strong>
                        <small>
                          {item.status === "PUBLISHED"
                            ? `Terbit ${item.published_at ? new Date(item.published_at).toLocaleDateString("id-ID") : ""}`
                            : "Dibuat sebagai draft"}
                        </small>
                      </button>
                    ))}
                  </div>
                )}
                <div className="qb-pagination">
                  <button
                    type="button"
                    disabled={configurationPage <= 1 || configurationsLoading}
                    onClick={() => setConfigurationPage((page) => page - 1)}
                  >
                    Sebelumnya
                  </button>
                  <span>Halaman {configurationMeta?.current_page ?? configurationPage} dari {configurationPages}</span>
                  <button
                    type="button"
                    disabled={configurationPage >= configurationPages || configurationsLoading}
                    onClick={() => setConfigurationPage((page) => page + 1)}
                  >
                    Berikutnya
                  </button>
                </div>
              </section>

              <section className="qb-panel qb-config-editor">
                {configurationLoading ? (
                  <p className="qb-empty" role="status">Memuat isi konfigurasi...</p>
                ) : !configuration ? (
                  <div className="qb-empty">
                    <FiLayers size={22} />
                    <p>Pilih konfigurasi untuk melihat isinya.</p>
                  </div>
                ) : (
                  <>
                    <header className="qb-editor-heading">
                      <div>
                        <div className="qb-editor-heading__line">
                          <h2>{selectedType?.label} · v{configuration.version_number}</h2>
                          <span className={`qb-status qb-status--${configuration.status.toLowerCase()}`}>
                            {configuration.status}
                          </span>
                        </div>
                        <p>
                          {configuration.status === "PUBLISHED"
                            ? "Konfigurasi ini dipakai untuk assessment baru. Isinya tidak dapat diubah."
                            : configuration.status === "SUPERSEDED"
                              ? "Versi ini tetap tersimpan sebagai histori. Salin untuk membuat versi baru."
                              : "Atur pertanyaan, indikator, dan urutannya sebelum publikasi."}
                        </p>
                      </div>
                      {isDraft && (
                        <button
                          className="qb-publish-button"
                          type="button"
                          disabled={configurationSaving || configurationItems.length === 0}
                          onClick={publishConfiguration}
                        >
                          {configurationSaving ? "Memeriksa..." : "Publikasikan"}
                        </button>
                      )}
                    </header>

                    {isDraft && (
                      <form className="qb-add-item" onSubmit={addItem}>
                        <h3>Tambahkan pertanyaan</h3>
                        <div className="qb-form-row qb-form-row--item">
                          <label className="qb-field">
                            <span>Pertanyaan aktif</span>
                            <select
                              required
                              value={selectedQuestionId}
                              onChange={(event) => setSelectedQuestionId(event.target.value)}
                            >
                              <option value="">Pilih pertanyaan</option>
                              {questions
                                .filter((question) => !question.archived_at && question.latest_version)
                                .map((question) => (
                                  <option value={question.id} key={question.id}>
                                    {question.latest_version.prompt}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <label className="qb-field">
                            <span>Versi pertanyaan</span>
                            <select
                              required
                              value={selectedVersionId}
                              disabled={!selectedQuestionId || questionVersionsLoading}
                              onChange={(event) => setSelectedVersionId(event.target.value)}
                            >
                              <option value="">
                                {questionVersionsLoading ? "Memuat versi..." : "Pilih versi"}
                              </option>
                              {questionVersions.map((version) => (
                                <option value={version.id} key={version.id}>
                                  v{version.version_number} · {version.response_type}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="qb-field">
                            <span>Indikator</span>
                            <select
                              value={selectedIndicatorId}
                              onChange={(event) => setSelectedIndicatorId(event.target.value)}
                              disabled={indicatorsLoading}
                              required={selectedQuestionVersion?.response_type === "SCORE"}
                            >
                              <option value="">
                                {selectedQuestionVersion?.response_type === "SCORE"
                                  ? "Pilih indikator"
                                  : "Tanpa indikator"}
                              </option>
                              {indicators.map((indicator) => (
                                <option value={indicator.id} key={indicator.id}>
                                  {indicator.name} · {indicator.scale_min}–{indicator.scale_max}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                        {selectedQuestionVersion && (
                          <div className="qb-selected-version">
                            <span>{selectedQuestionVersion.response_type}</span>
                            {selectedQuestionVersion.response_type === "SCORE"
                              ? `Skala pertanyaan ${selectedQuestionVersion.scale_min}–${selectedQuestionVersion.scale_max}`
                              : "Jawaban berupa uraian"}
                          </div>
                        )}
                        <div className="qb-add-item__actions">
                          <label className="qb-checkbox">
                            <input
                              type="checkbox"
                              checked={newItemRequired}
                              onChange={(event) => setNewItemRequired(event.target.checked)}
                            />
                            Wajib dijawab
                          </label>
                          <button type="submit" disabled={configurationSaving || !selectedQuestionVersion}>
                            <FiPlus aria-hidden="true" />
                            Tambahkan
                          </button>
                        </div>
                        {questions.length === 0 && (
                          <p className="qb-inline-warning">
                            Belum ada pertanyaan yang dimuat. Tambahkan pertanyaan aktif pada tab Pertanyaan.
                          </p>
                        )}
                      </form>
                    )}

                    <div className="qb-items-heading">
                      <h3>Isi konfigurasi</h3>
                      <span>{configurationItems.length} pertanyaan</span>
                    </div>
                    {configurationItems.length === 0 ? (
                      <div className="qb-empty qb-empty--compact">
                        <p>Belum ada pertanyaan dalam versi ini.</p>
                        {isDraft && <span>Tambahkan pertanyaan sebelum melakukan publikasi.</span>}
                      </div>
                    ) : (
                      <ol className="qb-config-items">
                        {configurationItems.map((item, index) => {
                          const draft = itemDrafts[String(item.id)] ?? {
                            indicator_id: item.indicator_id == null ? "" : String(item.indicator_id),
                            is_required: Boolean(item.is_required),
                          };
                          return (
                            <li className="qb-config-item" key={item.id}>
                              <span className="qb-config-item__order">{index + 1}</span>
                              <div className="qb-config-item__content">
                                <div className="qb-config-item__title">
                                  <strong>{item.question_version?.prompt ?? "Pertanyaan tidak tersedia"}</strong>
                                  <span>{item.question_version?.response_type}</span>
                                  {item.question?.archived_at && <span className="qb-status qb-status--muted">Arsip</span>}
                                </div>
                                <small>
                                  v{item.question_version?.version_number ?? "—"}
                                  {item.question_version?.response_type === "SCORE"
                                    ? ` · Skala ${item.question_version.scale_min}–${item.question_version.scale_max}`
                                    : ""}
                                </small>
                                {isDraft ? (
                                  <div className="qb-item-controls">
                                    <label className="qb-field">
                                      <span>Indikator</span>
                                      <select
                                        value={draft.indicator_id}
                                        required={item.question_version?.response_type === "SCORE"}
                                        onChange={(event) => setItemDrafts((current) => ({
                                          ...current,
                                          [String(item.id)]: {
                                            ...draft,
                                            indicator_id: event.target.value,
                                          },
                                        }))}
                                      >
                                        <option value="">
                                          {item.question_version?.response_type === "SCORE"
                                            ? "Pilih indikator"
                                            : "Tanpa indikator"}
                                        </option>
                                        {indicators.map((indicator) => (
                                          <option value={indicator.id} key={indicator.id}>
                                            {indicator.name}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                    <label className="qb-checkbox">
                                      <input
                                        type="checkbox"
                                        checked={draft.is_required}
                                        onChange={(event) => setItemDrafts((current) => ({
                                          ...current,
                                          [String(item.id)]: {
                                            ...draft,
                                            is_required: event.target.checked,
                                          },
                                        }))}
                                      />
                                      Wajib
                                    </label>
                                    <button
                                      type="button"
                                      disabled={itemSavingId === item.id}
                                      onClick={() => saveItem(item)}
                                    >
                                      {itemSavingId === item.id ? "Menyimpan..." : "Simpan"}
                                    </button>
                                    <button
                                      type="button"
                                      className="qb-text-button"
                                      disabled={configurationSaving}
                                      onClick={() => removeItem(item)}
                                    >
                                      Hapus
                                    </button>
                                  </div>
                                ) : (
                                  <div className="qb-config-item__meta">
                                    <span>{item.indicator?.name ?? "Tanpa indikator"}</span>
                                    <span>{item.is_required ? "Wajib dijawab" : "Opsional"}</span>
                                  </div>
                                )}
                              </div>
                              {isDraft && (
                                <div className="qb-order-actions" aria-label={`Urutkan ${item.question_version?.prompt ?? "pertanyaan"}`}>
                                  <button
                                    type="button"
                                    aria-label="Pindah ke atas"
                                    disabled={index === 0 || configurationSaving}
                                    onClick={() => moveItem(index, -1)}
                                  >
                                    <FiArrowUp aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Pindah ke bawah"
                                    disabled={index === configurationItems.length - 1 || configurationSaving}
                                    onClick={() => moveItem(index, 1)}
                                  >
                                    <FiArrowDown aria-hidden="true" />
                                  </button>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </>
                )}
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
