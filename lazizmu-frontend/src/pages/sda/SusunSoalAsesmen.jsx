import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  FiAlertTriangle,
  FiArrowDown,
  FiArrowUp,
  FiCheckCircle,
  FiLayers,
  FiPlus,
  FiXCircle,
} from "react-icons/fi";
import NavbarHeader from "../../layouts/NavbarHeader";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import {
  assessmentTypeService,
  getQuestionBankErrorMessage,
  indicatorService,
  questionBankService,
  unwrapApiList,
} from "../../services/api";
import {
  configurationStatusLabel,
  evaluatePublicationReadiness,
  formatScale,
  formatWeight,
  groupConfigurationItems,
  responseTypeLabel,
  sameScale,
} from "../../services/questionBankReadiness";
import "../../styles/global.css";
import "../../styles/question-bank.css";
import Alert from "../../components/Alert";

// Jenis asesmen yang dikenali bisnis tetapi belum didukung backend
// (tidak ada di AssessmentType::CODES). Ditampilkan sebagai "belum tersedia".
const UNAVAILABLE_TYPES = [{ code: "PROMOSI_MANAGER", name: "Promosi Manager" }];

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

function statusDescription(status) {
  if (status === "PUBLISHED") {
    return "Terbit: versi ini dipakai untuk asesmen baru dan isinya tidak dapat diubah. Untuk mengubah soal, buat draf baru — draf otomatis menyalin versi ini.";
  }
  if (status === "SUPERSEDED") {
    return "Riwayat: versi lama yang sudah digantikan. Tetap tersimpan untuk penelusuran. Asesmen yang dulu memakai versi ini tetap menyimpan soalnya sendiri.";
  }
  return "Draf: belum dipakai untuk penilaian. Pilih soal per indikator, periksa checklist, lalu terbitkan.";
}

// Menu sidebar Kelola Asesmen membuka halaman ini dengan state { assessmentTypeCode }.
// Kode berbeda = halaman dipasang ulang, sehingga tidak ada data jenis lain yang terbawa.
// embedded + assessmentTypeCode: dipakai sebagai langkah "Susun Formulir" di halaman Kelola Asesmen
// per objek. Jenis asesmen dikunci, tanpa sidebar/judul/pemilih jenis; penerbitan dilakukan di
// langkah "Periksa & Terbitkan" (onOpenStep("terbit")).
export default function SusunSoalAsesmen({ embedded = false, assessmentTypeCode = null, onOpenStep = null } = {}) {
  const location = useLocation();
  const lockedCode = embedded ? assessmentTypeCode : null;
  return (
    <SusunSoalAsesmenPage
      key={lockedCode ?? location.state?.assessmentTypeCode ?? "default"}
      embedded={embedded}
      lockedTypeCode={lockedCode}
      onOpenStep={onOpenStep}
    />
  );
}

function SusunSoalAsesmenPage({ embedded = false, lockedTypeCode = null, onOpenStep = null }) {
  const location = useLocation();
  const navigate = useNavigate();
  const openStep = (step, path) => (embedded && onOpenStep ? onOpenStep(step) : navigate(path));
  const configurationListRequest = useRef(0);
  const configurationDetailRequest = useRef(0);
  const copySourceTouched = useRef(false);
  const requestedTypeId = lockedTypeCode ? NaN : Number(location.state?.assessmentTypeId);
  const requestedTypeCode = lockedTypeCode ?? location.state?.assessmentTypeCode;

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [assessmentTypes, setAssessmentTypes] = useState([]);
  const [assessmentTypesLoading, setAssessmentTypesLoading] = useState(true);
  const [assessmentTypeId, setAssessmentTypeId] = useState(
    Number.isInteger(requestedTypeId) && requestedTypeId > 0 ? requestedTypeId : "",
  );
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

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
  const [itemDrafts, setItemDrafts] = useState({});
  const [itemSavingId, setItemSavingId] = useState(null);
  const [confirmRemoveItemId, setConfirmRemoveItemId] = useState(null);

  // Pemilih soal: dibuka di dalam satu kelompok indikator, atau di kelompok Uraian tambahan.
  // { kind: "indicator", indicatorId } | { kind: "text" } | null
  const [pickerTarget, setPickerTarget] = useState(null);
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerQuestions, setPickerQuestions] = useState([]);
  const [pickerTotal, setPickerTotal] = useState(0);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [selectedQuestionId, setSelectedQuestionId] = useState("");
  const [questionVersions, setQuestionVersions] = useState([]);
  const [questionVersionsLoading, setQuestionVersionsLoading] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [newItemRequired, setNewItemRequired] = useState(true);

  const selectedType = useMemo(
    () => assessmentTypes.find((type) => Number(type.id) === Number(assessmentTypeId)),
    [assessmentTypeId, assessmentTypes],
  );
  const unavailableTypes = useMemo(
    () => UNAVAILABLE_TYPES.filter(
      (unavailable) => !assessmentTypes.some((type) => type.code === unavailable.code),
    ),
    [assessmentTypes],
  );
  const configurationItems = useMemo(() => configuration?.items ?? [], [configuration]);
  const isDraft = configuration?.status === "DRAFT";
  const usedQuestionIds = useMemo(
    () => new Set(configurationItems.map((item) => String(item.question_id ?? item.question?.id))),
    [configurationItems],
  );
  const publishedConfiguration = useMemo(
    () => configurations.find((item) => item.status === "PUBLISHED") ?? null,
    [configurations],
  );
  const grouped = useMemo(
    () => groupConfigurationItems(configurationItems, indicators),
    [configurationItems, indicators],
  );
  const readiness = useMemo(
    () => evaluatePublicationReadiness({ items: configurationItems, indicators }),
    [configurationItems, indicators],
  );
  const pickerIndicator = useMemo(
    () => (pickerTarget?.kind === "indicator"
      ? indicators.find((indicator) => String(indicator.id) === String(pickerTarget.indicatorId)) ?? null
      : null),
    [indicators, pickerTarget],
  );
  const pickerResponseType = pickerTarget?.kind === "text" ? "TEXT" : "SCORE";
  const selectedQuestion = useMemo(
    () => pickerQuestions.find((question) => String(question.id) === selectedQuestionId),
    [pickerQuestions, selectedQuestionId],
  );
  const selectedQuestionVersion = useMemo(
    () => questionVersions.find((version) => String(version.id) === selectedVersionId),
    [questionVersions, selectedVersionId],
  );
  const selectedVersionScaleMismatch = Boolean(
    pickerIndicator
      && selectedQuestionVersion?.response_type === "SCORE"
      && !sameScale(
        selectedQuestionVersion.scale_min,
        selectedQuestionVersion.scale_max,
        pickerIndicator.scale_min,
        pickerIndicator.scale_max,
      ),
  );
  const scoreItemCount = configurationItems.filter(
    (item) => item.question_version?.response_type === "SCORE",
  ).length;

  const loadConfigurations = useCallback(async () => {
    if (!selectedType) return;
    const request = ++configurationListRequest.current;
    setConfigurationsLoading(true);
    try {
      const response = await questionBankService.listConfigurations({
        assessment_type_id: selectedType.id,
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
        setErrorMessage(safeError(error, "Daftar versi konfigurasi belum dapat dimuat."));
      }
    } finally {
      if (request === configurationListRequest.current) setConfigurationsLoading(false);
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
      const loaded = response.data?.data;
      if (!loaded || !Array.isArray(loaded.items)) {
        throw new Error("Bentuk data konfigurasi dari server tidak sesuai kontrak.");
      }
      if (request === configurationDetailRequest.current) {
        setConfiguration(loaded);
        setItemDrafts(Object.fromEntries(loaded.items.map((item) => [
          String(item.id),
          {
            indicator_id: item.indicator_id == null ? "" : String(item.indicator_id),
            is_required: Boolean(item.is_required),
          },
        ])));
      }
      return loaded;
    } catch (error) {
      if (request === configurationDetailRequest.current) {
        setErrorMessage(safeError(error, "Isi konfigurasi belum dapat dimuat."));
      }
      return null;
    } finally {
      if (request === configurationDetailRequest.current) setConfigurationLoading(false);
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
          if (requestedTypeCode) {
            // Dibuka dari menu objek: pilih jenis itu. Jika jenisnya belum didukung sistem
            // (mis. Promosi Manager), jangan menampilkan jenis lain sebagai gantinya.
            return types.find((type) => type.code === requestedTypeCode)?.id ?? "";
          }
          if (types.some((type) => Number(type.id) === Number(current))) return Number(current);
          if (types.some((type) => Number(type.id) === requestedTypeId)) return requestedTypeId;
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
  }, [requestedTypeCode, requestedTypeId]);

  useEffect(() => {
    if (!selectedType) return undefined;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setIndicatorsLoading(true);
      try {
        const response = await indicatorService.list({ assessment_type: selectedType.code });
        if (active) setIndicators(unwrapApiList(response.data));
      } catch (error) {
        if (active) {
          setIndicators([]);
          setErrorMessage(safeError(error, "Indikator untuk jenis asesmen ini belum dapat dimuat."));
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
      if (!configurations.some((item) => String(item.id) === String(selectedConfigurationId))) {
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

  // Draf baru disarankan menyalin versi yang sedang terbit agar soal tidak hilang.
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active || copySourceTouched.current) return;
      setCopyFromConfigurationId(publishedConfiguration ? String(publishedConfiguration.id) : "");
    });
    return () => {
      active = false;
    };
  }, [publishedConfiguration]);

  // Daftar Bank Soal untuk pemilih yang sedang terbuka.
  useEffect(() => {
    if (!isDraft || !pickerTarget) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      if (!active) return;
      setPickerLoading(true);
      try {
        const response = await questionBankService.listQuestions({
          search: pickerSearch.trim() || undefined,
          response_type: pickerResponseType,
          archived: "exclude",
          per_page: 100,
          page: 1,
        });
        if (!active) return;
        const page = readPage(response);
        setPickerQuestions(page.items.filter((question) => question.latest_version));
        setPickerTotal(Number(page.meta?.total ?? page.items.length));
      } catch (error) {
        if (active) {
          setPickerQuestions([]);
          setPickerTotal(0);
          setErrorMessage(safeError(error, "Bank Soal belum dapat dimuat."));
        }
      } finally {
        if (active) setPickerLoading(false);
      }
    }, pickerSearch ? 300 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isDraft, pickerTarget, pickerSearch, pickerResponseType]);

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
        const response = await questionBankService.listVersions(selectedQuestionId, { per_page: 100, page: 1 });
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
          setErrorMessage(safeError(error, "Revisi soal belum dapat dimuat."));
        }
      } finally {
        if (active) setQuestionVersionsLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [selectedQuestion, selectedQuestionId]);

  const closePicker = () => {
    setPickerTarget(null);
    setPickerSearch("");
    setPickerQuestions([]);
    setSelectedQuestionId("");
    setNewItemRequired(true);
  };

  const openPicker = (target) => {
    setErrorMessage("");
    setMessage("");
    setSelectedQuestionId("");
    setPickerSearch("");
    setNewItemRequired(true);
    setPickerTarget(target);
  };

  const selectType = (typeId) => {
    if (Number(typeId) === Number(assessmentTypeId)) return;
    const nextType = assessmentTypes.find((type) => Number(type.id) === Number(typeId));
    if (requestedTypeCode && nextType?.code && nextType.code !== requestedTypeCode) {
      // Dibuka dari menu objek: ikuti pilihan baru agar menu aktif di sidebar tetap sesuai.
      navigate(location.pathname, { replace: true, state: { ...location.state, assessmentTypeCode: nextType.code } });
      return;
    }
    setAssessmentTypeId(Number(typeId));
    setConfigurationPage(1);
    setSelectedConfigurationId(null);
    setConfigurations([]);
    setConfigurationMeta(null);
    setConfiguration(null);
    setIndicators([]);
    setItemDrafts({});
    setCopyFromConfigurationId("");
    copySourceTouched.current = false;
    closePicker();
    setErrorMessage("");
    setMessage("");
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
      setMessage(copyFromConfigurationId
        ? "Draf baru berhasil dibuat dengan menyalin soal dari versi sebelumnya."
        : "Draf kosong berhasil dibuat.");
      copySourceTouched.current = false;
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
    if (!configuration || !selectedQuestion || !selectedQuestionVersion || !pickerTarget) return;
    setErrorMessage("");
    setMessage("");
    setConfigurationSaving(true);
    try {
      await questionBankService.addConfigurationItem(configuration.id, {
        question_version_id: Number(selectedVersionId),
        indicator_id: pickerIndicator ? Number(pickerIndicator.id) : null,
        is_required: newItemRequired,
        display_order: configurationItems.length + 1,
      });
      setSelectedQuestionId("");
      setSelectedVersionId("");
      setNewItemRequired(true);
      setMessage(pickerIndicator
        ? `Soal berhasil ditambahkan ke indikator ${pickerIndicator.name}.`
        : "Soal berhasil ditambahkan ke draf konfigurasi.");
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
      await questionBankService.updateConfigurationItem(configuration.id, item.id, {
        indicator_id: draft.indicator_id ? Number(draft.indicator_id) : null,
        is_required: draft.is_required,
      });
      setMessage("Pengaturan soal berhasil diperbarui.");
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
      setConfirmRemoveItemId(null);
      setMessage("Soal dikeluarkan dari konfigurasi. Soal aslinya tetap tersimpan di Bank Soal.");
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
      setMessage("Urutan soal berhasil diperbarui.");
      await loadConfiguration(configuration.id);
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setConfigurationSaving(false);
    }
  };

  const publishConfiguration = async () => {
    if (!configuration || !readiness.ready) return;
    setErrorMessage("");
    setMessage("");
    setConfigurationSaving(true);
    try {
      await questionBankService.publishConfiguration(configuration.id);
      setMessage("Konfigurasi berhasil diterbitkan. Asesmen baru akan memakai soal dari versi ini; versi terbit sebelumnya menjadi Riwayat.");
      await loadConfigurations();
      await loadConfiguration(configuration.id);
    } catch (error) {
      // Backend adalah penentu akhir: tampilkan alasan penolakan apa adanya.
      setErrorMessage(errorText(error));
    } finally {
      setConfigurationSaving(false);
    }
  };

  const configurationPages = configurationMeta?.last_page ?? 1;
  const orderOf = (item) => configurationItems.findIndex((candidate) => candidate.id === item.id) + 1;

  const renderItem = (item) => {
    const draft = itemDrafts[String(item.id)] ?? {
      indicator_id: item.indicator_id == null ? "" : String(item.indicator_id),
      is_required: Boolean(item.is_required),
    };
    const version = item.question_version;
    const isScoreItem = version?.response_type === "SCORE";
    const draftChanged = draft.indicator_id !== (item.indicator_id == null ? "" : String(item.indicator_id))
      || draft.is_required !== Boolean(item.is_required);
    return (
      <li className="qb-group-item" key={item.id}>
        <div className="qb-config-item__title">
          <span className="qb-order-badge" title="Urutan tampil di formulir">No. {orderOf(item)}</span>
          <strong>{version?.prompt ?? "Soal tidak tersedia"}</strong>
        </div>
        <div className="qb-group-item__meta">
          <span className={`qb-type-tag ${isScoreItem ? "" : "qb-type-tag--text"}`}>{responseTypeLabel(version?.response_type)}</span>
          {isScoreItem && <span>Skala {formatScale(version.scale_min, version.scale_max)}</span>}
          <span>Revisi soal {version?.version_number ?? "—"}</span>
          <span>{item.is_required ? "Wajib dijawab" : "Opsional"}</span>
          {item.question?.archived_at && <span className="qb-status qb-status--muted">Diarsipkan</span>}
        </div>
        {isDraft && (
          <div className="qb-item-controls">
            <label className="qb-field">
              <span>Indikator</span>
              <select
                value={draft.indicator_id}
                onChange={(event) => setItemDrafts((current) => ({
                  ...current,
                  [String(item.id)]: { ...draft, indicator_id: event.target.value },
                }))}
              >
                <option value="">{isScoreItem ? "Pilih indikator" : "Tanpa indikator (pertanyaan tambahan)"}</option>
                {indicators.map((indicator) => (
                  <option value={indicator.id} key={indicator.id}>
                    {indicator.name} · {formatWeight(indicator.weight)} · skala {formatScale(indicator.scale_min, indicator.scale_max)}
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
                  [String(item.id)]: { ...draft, is_required: event.target.checked },
                }))}
              />
              Wajib
            </label>
            <button
              type="button"
              disabled={itemSavingId === item.id || !draftChanged}
              onClick={() => saveItem(item)}
            >
              {itemSavingId === item.id ? "Menyimpan..." : "Simpan"}
            </button>
            <button
              type="button"
              className="qb-text-button"
              disabled={configurationSaving}
              aria-expanded={confirmRemoveItemId === item.id}
              onClick={() => setConfirmRemoveItemId(item.id)}
            >
              Keluarkan dari konfigurasi
            </button>
          </div>
        )}
        {isDraft && confirmRemoveItemId === item.id && (
          <div className="qb-confirm" role="alertdialog" aria-label="Konfirmasi keluarkan soal">
            <p>
              Keluarkan soal ini dari konfigurasi? Soal aslinya <strong>tetap tersimpan di Bank Soal</strong>
              {" "}dan asesmen yang sudah berjalan tidak berubah.
            </p>
            <div>
              <button type="button" className="qb-text-button" onClick={() => setConfirmRemoveItemId(null)}>
                Batal
              </button>
              <button
                type="button"
                className="qb-danger-button"
                disabled={configurationSaving}
                onClick={() => removeItem(item)}
              >
                {configurationSaving ? "Memproses..." : "Ya, keluarkan"}
              </button>
            </div>
          </div>
        )}
      </li>
    );
  };

  const renderPicker = () => {
    const title = pickerIndicator
      ? `Pilih soal skor untuk indikator ${pickerIndicator.name}`
      : "Pilih soal uraian sebagai pertanyaan tambahan";
    const availableCount = pickerQuestions.filter(
      (question) => !usedQuestionIds.has(String(question.id)),
    ).length;
    return (
      <section className="qb-picker" aria-label={title}>
        <div className="qb-picker__heading">
          <h3>{title}</h3>
          <span>
            {availableCount} tersedia · {configurationItems.length} sudah dipilih
            {pickerTotal > pickerQuestions.length ? ` · menampilkan ${pickerQuestions.length} dari ${pickerTotal}` : ""}
          </span>
        </div>
        {pickerIndicator && (
          <p className="qb-picker__hint">
            Hanya soal skor dengan skala {formatScale(pickerIndicator.scale_min, pickerIndicator.scale_max)} yang dapat
            {" "}dipakai untuk indikator ini.
          </p>
        )}
        <div className="qb-filters qb-filters--picker">
          <label className="qb-field">
            <span>Cari soal di Bank Soal</span>
            <input
              type="search"
              value={pickerSearch}
              onChange={(event) => setPickerSearch(event.target.value)}
              placeholder="Ketik kata dalam soal"
            />
          </label>
        </div>
        <div className="qb-picker__body">
          <div className="qb-picker__list" role="list" aria-label="Soal tersedia di Bank Soal">
            {pickerLoading ? (
              <p className="qb-empty qb-empty--compact" role="status">Memuat Bank Soal...</p>
            ) : pickerQuestions.length === 0 ? (
              <p className="qb-empty qb-empty--compact">
                Tidak ada soal {responseTypeLabel(pickerResponseType).toLowerCase()} aktif yang cocok.
                {" "}Buat soal baru di menu Bank Soal.
              </p>
            ) : (
              pickerQuestions.map((question) => {
                const latest = question.latest_version;
                const alreadyUsed = usedQuestionIds.has(String(question.id));
                const isSelected = String(question.id) === selectedQuestionId;
                const scaleMismatch = pickerIndicator && latest.response_type === "SCORE"
                  && !sameScale(latest.scale_min, latest.scale_max, pickerIndicator.scale_min, pickerIndicator.scale_max);
                return (
                  <div
                    role="listitem"
                    key={question.id}
                    className={`qb-picker__row ${isSelected ? "is-selected" : ""} ${alreadyUsed || scaleMismatch ? "is-used" : ""}`}
                  >
                    <div className="qb-picker__text">
                      <p>{latest.prompt}</p>
                      <small>
                        {latest.response_type === "SCORE"
                          ? `Skor ${formatScale(latest.scale_min, latest.scale_max)}`
                          : "Uraian"}
                        {` · revisi ${latest.version_number}`}
                      </small>
                    </div>
                    {alreadyUsed ? (
                      <span className="qb-status qb-status--muted">Sudah dipilih</span>
                    ) : scaleMismatch ? (
                      <span className="qb-status qb-status--muted">Skala tidak sesuai</span>
                    ) : (
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        aria-label={`Pilih soal: ${latest.prompt}`}
                        onClick={() => setSelectedQuestionId(String(question.id))}
                      >
                        {isSelected ? "Dipilih" : "Pilih"}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <form className="qb-add-item" onSubmit={addItem} aria-label="Detail soal yang akan ditambahkan">
            {!selectedQuestion || usedQuestionIds.has(String(selectedQuestion.id)) ? (
              <p className="qb-empty qb-empty--compact">
                Pilih satu soal untuk melihat detailnya sebelum ditambahkan.
              </p>
            ) : (
              <>
                <h3>Detail soal terpilih</h3>
                <p className="qb-add-item__prompt">{selectedQuestionVersion?.prompt ?? selectedQuestion.latest_version?.prompt}</p>
                <p className="qb-selected-version">
                  <span>Indikator</span>
                  {pickerIndicator
                    ? `${pickerIndicator.name} · bobot ${formatWeight(pickerIndicator.weight)} · skala ${formatScale(pickerIndicator.scale_min, pickerIndicator.scale_max)}`
                    : "Tanpa indikator (pertanyaan tambahan)"}
                </p>
                <label className="qb-field">
                  <span>Revisi soal</span>
                  <select
                    required
                    value={selectedVersionId}
                    disabled={questionVersionsLoading}
                    onChange={(event) => setSelectedVersionId(event.target.value)}
                  >
                    <option value="">{questionVersionsLoading ? "Memuat revisi..." : "Pilih revisi"}</option>
                    {questionVersions.map((version) => (
                      <option value={version.id} key={version.id}>
                        Revisi {version.version_number}
                        {String(version.id) === String(selectedQuestion.latest_version?.id) ? " (terbaru)" : ""}
                        {" · "}{responseTypeLabel(version.response_type)}
                        {version.response_type === "SCORE" ? ` ${formatScale(version.scale_min, version.scale_max)}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                {selectedVersionScaleMismatch && (
                  <Alert variant="warning">Skala revisi ini ({formatScale(selectedQuestionVersion.scale_min, selectedQuestionVersion.scale_max)}) tidak
                    {" "}sama dengan skala indikator ({formatScale(pickerIndicator.scale_min, pickerIndicator.scale_max)}).</Alert>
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
                  <button type="button" className="qb-text-button" onClick={() => setSelectedQuestionId("")}>
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={configurationSaving || !selectedQuestionVersion || selectedVersionScaleMismatch}
                  >
                    <FiPlus aria-hidden="true" />
                    {configurationSaving ? "Menambahkan..." : "Tambahkan ke konfigurasi"}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
        <div className="qb-picker__footer">
          <button type="button" className="qb-text-button" onClick={closePicker}>Tutup pemilih soal</button>
        </div>
      </section>
    );
  };

  const isPickerFor = (target) => pickerTarget
    && pickerTarget.kind === target.kind
    && String(pickerTarget.indicatorId ?? "") === String(target.indicatorId ?? "");

  const lockedTypeMissing = embedded && !assessmentTypesLoading && !selectedType;

  const pageBody = (
    <>
          {errorMessage && <Alert variant="error">{errorMessage}</Alert>}
          {message && <Alert variant="success" focusOnShow onClose={() => setMessage("")}>{message}</Alert>}

          <div className="qb-config-layout">
            <section className="qb-panel qb-config-index">
              <div className="qb-panel-heading">
                <div>
                  <h2>Versi konfigurasi</h2>
                  <p>{selectedType?.name ?? "—"}</p>
                </div>
                <span>{configurationMeta?.total ?? configurations.length}</span>
              </div>
              {!configurationsLoading && selectedType && (
                publishedConfiguration ? (
                  <p className="qb-active-version" role="status">
                    Versi {publishedConfiguration.version_number} sedang dipakai untuk penilaian baru.
                  </p>
                ) : (
                  <p className="qb-inline-warning" role="status">
                    Belum ada versi yang terbit. Penilaian baru untuk jenis ini belum dapat dibuat.
                  </p>
                )
              )}
              <form className="qb-create-config" onSubmit={createConfiguration}>
                <label className="qb-field">
                  <span>Draf baru menyalin dari</span>
                  <select
                    value={copyFromConfigurationId}
                    onChange={(event) => {
                      copySourceTouched.current = true;
                      setCopyFromConfigurationId(event.target.value);
                    }}
                  >
                    <option value="">Mulai dengan draf kosong</option>
                    {configurations.map((item) => (
                      <option value={String(item.id)} key={item.id}>
                        Versi {item.version_number} · {configurationStatusLabel(item.status)}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="qb-primary-button" type="submit" disabled={configurationSaving || !selectedType}>
                  {configurationSaving ? "Membuat..." : "Buat draf"}
                </button>
              </form>

              {configurationsLoading ? (
                <p className="qb-empty" role="status">Memuat versi konfigurasi...</p>
              ) : configurations.length === 0 ? (
                <div className="qb-empty">
                  <FiLayers size={22} />
                  <p>Belum ada versi konfigurasi.</p>
                  <span>Buat draf untuk mulai memilih soal.</span>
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
                      <span className={`qb-status qb-status--${String(item.status).toLowerCase()}`}>
                        {configurationStatusLabel(item.status)}
                      </span>
                      <strong>Versi {item.version_number}</strong>
                      <small>
                        {item.status === "PUBLISHED"
                          ? `Terbit ${item.published_at ? new Date(item.published_at).toLocaleDateString("id-ID") : ""}`
                          : item.status === "SUPERSEDED"
                            ? "Tersimpan sebagai riwayat"
                            : "Belum diterbitkan"}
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

              <details className="qb-glossary">
                <summary>Penjelasan istilah</summary>
                <dl>
                  <dt>Bank Soal</dt>
                  <dd>Kumpulan soal umum. Satu soal bisa dipakai di beberapa jenis asesmen.</dd>
                  <dt>Revisi soal</dt>
                  <dd>Perubahan isi satu soal di Bank Soal. Revisi lama tetap tersimpan.</dd>
                  <dt>Versi konfigurasi</dt>
                  <dd>Susunan soal untuk satu jenis asesmen: Draf, Terbit, atau Riwayat.</dd>
                  <dt>Skor / Uraian</dt>
                  <dd>Skor dinilai dengan angka dan masuk ke nilai indikator. Uraian berupa jawaban tertulis.</dd>
                </dl>
              </details>
            </section>

            <section className="qb-panel qb-config-editor">
              {configurationLoading ? (
                <p className="qb-empty" role="status">Memuat isi konfigurasi...</p>
              ) : !configuration ? (
                <div className="qb-empty">
                  <FiLayers size={22} />
                  <p>Pilih versi konfigurasi untuk melihat isinya.</p>
                </div>
              ) : (
                <>
                  <header className="qb-editor-heading">
                    <div>
                      <div className="qb-editor-heading__line">
                        <h2>{selectedType?.name ?? selectedType?.code} · Versi {configuration.version_number}</h2>
                        <span className={`qb-status qb-status--${String(configuration.status).toLowerCase()}`}>
                          {configurationStatusLabel(configuration.status)}
                        </span>
                      </div>
                      <p>{statusDescription(configuration.status)}</p>
                    </div>
                    {isDraft && embedded && (
                      <button className="qb-publish-button" type="button" onClick={() => openStep("terbit", "/susun-soal")}>
                        Periksa &amp; Terbitkan →
                      </button>
                    )}
                    {isDraft && !embedded && (
                      <button
                        className="qb-publish-button"
                        type="button"
                        disabled={configurationSaving || !readiness.ready || indicatorsLoading}
                        onClick={publishConfiguration}
                        title={readiness.ready ? "Terbitkan versi ini" : "Lengkapi pemeriksaan kesiapan terlebih dahulu"}
                      >
                        {configurationSaving ? "Memeriksa..." : "Terbitkan"}
                      </button>
                    )}
                  </header>

                  <p className="qb-config-summary">
                    {indicators.length} indikator · total bobot {formatWeight((readiness.totalWeightCents / 100).toFixed(2))}
                    {" · "}{configurationItems.length} soal dipilih ({scoreItemCount} skor, {configurationItems.length - scoreItemCount} uraian)
                  </p>

                  {isDraft && (
                    <section className="qb-readiness" aria-labelledby="qb-readiness-title">
                      <div className="qb-readiness__heading">
                        <h3 id="qb-readiness-title">Pemeriksaan kesiapan terbit</h3>
                        <span className={readiness.ready ? "qb-status qb-status--published" : "qb-status qb-status--draft"}>
                          {readiness.ready ? "Siap diterbitkan" : "Belum siap"}
                        </span>
                      </div>
                      <ul aria-label="Checklist kesiapan terbit">
                        {readiness.checks.map((check) => (
                          <li key={check.key} className={check.passed ? "is-passed" : "is-failed"} data-check={check.key}>
                            {check.passed
                              ? <FiCheckCircle aria-label="Terpenuhi" />
                              : <FiXCircle aria-label="Belum terpenuhi" />}
                            <div>
                              <strong>{check.label}</strong>
                              <small>{check.detail}</small>
                            </div>
                          </li>
                        ))}
                      </ul>
                      <p className="qb-readiness__note">
                        Checklist ini membantu memeriksa lebih awal. Pemeriksaan akhir tetap dilakukan server saat
                        {" "}tombol Terbitkan ditekan{embedded ? " di langkah Periksa & Terbitkan" : ""}.
                      </p>
                    </section>
                  )}

                  {indicatorsLoading ? (
                    <p className="qb-empty qb-empty--compact" role="status">Memuat indikator...</p>
                  ) : indicators.length === 0 ? (
                    <div className="qb-empty qb-empty--compact">
                      <p>Belum ada indikator aktif untuk {selectedType?.name ?? "jenis asesmen ini"}.</p>
                      <span>Tambahkan indikator dan bobotnya terlebih dahulu.</span>
                      <button type="button" className="qb-text-button" onClick={() => openStep("indikator", "/indikator")}>
                        Buka Indikator Penilaian
                      </button>
                    </div>
                  ) : (
                    <div className="qb-indicator-groups">
                      {grouped.groups.map((group) => {
                        const { indicator } = group;
                        const target = { kind: "indicator", indicatorId: indicator.id };
                        return (
                          <section
                            className={`qb-indicator-group ${group.requiredScoreCount === 0 ? "is-incomplete" : ""}`}
                            key={indicator.id}
                            aria-label={`Indikator ${indicator.name}`}
                          >
                            <header className="qb-indicator-group__heading">
                              <div>
                                <h3>{indicator.name}</h3>
                                {indicator.description && <p>{indicator.description}</p>}
                              </div>
                              <dl className="qb-indicator-group__facts">
                                <div><dt>Bobot</dt><dd>{formatWeight(indicator.weight)}</dd></div>
                                <div><dt>Skala</dt><dd>{formatScale(indicator.scale_min, indicator.scale_max)}</dd></div>
                                <div><dt>Soal skor</dt><dd>{group.scoreCount}</dd></div>
                              </dl>
                            </header>
                            {group.requiredScoreCount === 0 && (
                              <p className="qb-inline-warning">
                                <FiAlertTriangle aria-hidden="true" /> Indikator ini belum punya soal skor wajib.
                              </p>
                            )}
                            {group.items.length === 0 ? (
                              <p className="qb-empty-inline">Belum ada soal untuk indikator ini.</p>
                            ) : (
                              <ul className="qb-group-items">{group.items.map(renderItem)}</ul>
                            )}
                            {isDraft && (
                              isPickerFor(target) ? renderPicker() : (
                                <button
                                  type="button"
                                  className="qb-group-add"
                                  onClick={() => openPicker(target)}
                                  aria-label={`Tambah soal skor untuk ${indicator.name}`}
                                >
                                  <FiPlus aria-hidden="true" /> Tambah soal skor
                                </button>
                              )
                            )}
                          </section>
                        );
                      })}
                    </div>
                  )}

                  {grouped.unlinkedItems.length > 0 && (
                    <section className="qb-indicator-group is-incomplete" aria-label="Soal belum terhubung ke indikator">
                      <header className="qb-indicator-group__heading">
                        <div>
                          <h3>Perlu diperbaiki</h3>
                          <p>
                            Soal berikut belum terhubung ke indikator aktif jenis asesmen ini. Pilih indikatornya
                            {" "}lalu simpan, atau keluarkan dari konfigurasi.
                          </p>
                        </div>
                      </header>
                      <ul className="qb-group-items">{grouped.unlinkedItems.map(renderItem)}</ul>
                    </section>
                  )}

                  <section className="qb-indicator-group qb-indicator-group--extra" aria-label="Pertanyaan tambahan (Uraian)">
                    <header className="qb-indicator-group__heading">
                      <div>
                        <h3>Pertanyaan tambahan (Uraian)</h3>
                        <p>Soal uraian tanpa indikator. Jawabannya tertulis dan tidak dihitung ke nilai indikator.</p>
                      </div>
                      <dl className="qb-indicator-group__facts">
                        <div><dt>Soal uraian</dt><dd>{grouped.extraTextItems.length}</dd></div>
                      </dl>
                    </header>
                    {grouped.extraTextItems.length === 0 ? (
                      <p className="qb-empty-inline">Belum ada pertanyaan tambahan.</p>
                    ) : (
                      <ul className="qb-group-items">{grouped.extraTextItems.map(renderItem)}</ul>
                    )}
                    {isDraft && (
                      isPickerFor({ kind: "text" }) ? renderPicker() : (
                        <button type="button" className="qb-group-add" onClick={() => openPicker({ kind: "text" })}>
                          <FiPlus aria-hidden="true" /> Tambah soal uraian
                        </button>
                      )
                    )}
                  </section>

                  {configurationItems.length > 0 && (
                    <details className="qb-order-panel">
                      <summary>Urutan soal di formulir penilaian ({configurationItems.length} soal)</summary>
                      <ol className="qb-config-items">
                        {configurationItems.map((item, index) => (
                          <li className="qb-config-item" key={item.id}>
                            <span className="qb-config-item__order">{index + 1}</span>
                            <div className="qb-config-item__content">
                              <div className="qb-config-item__title">
                                <strong>{item.question_version?.prompt ?? "Soal tidak tersedia"}</strong>
                              </div>
                              <div className="qb-config-item__meta">
                                <span>{responseTypeLabel(item.question_version?.response_type)}</span>
                                <span>{item.indicator?.name ?? "Tanpa indikator"}</span>
                              </div>
                            </div>
                            {isDraft && (
                              <div className="qb-order-actions" aria-label={`Urutkan ${item.question_version?.prompt ?? "soal"}`}>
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
                        ))}
                      </ol>
                    </details>
                  )}
                </>
              )}
            </section>
          </div>
    </>
  );

  if (embedded) {
    return (
      <div className="qb-embedded">
        {lockedTypeMissing ? (
          <Alert variant="error">Jenis asesmen ini belum terdaftar di database, sehingga formulirnya belum dapat disusun.</Alert>
        ) : pageBody}
      </div>
    );
  }

  return (
    <div className="qb-shell">
      <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <main className="qb-main">
        <NavbarHeader
          breadcrumbText={<>Lazismu &gt; SDA / Penilai &gt; Kelola Asesmen &gt; <strong>Susun Soal Asesmen</strong></>}
          onToggleSidebar={() => setSidebarOpen((open) => !open)}
        />
        <div className="qb-content">
          <header className="qb-page-heading">
            <div className="qb-page-heading__mark" aria-hidden="true">
              <FiLayers size={24} />
            </div>
            <div>
              <h1>Susun Soal Asesmen</h1>
              <p>
                Pilih soal dari Bank Soal untuk setiap indikator penilaian, periksa kesiapan,
                lalu terbitkan. Versi yang terbit dipakai untuk asesmen baru.
              </p>
            </div>
          </header>

          <nav className="qb-flow" aria-label="Alur Kelola Asesmen">
            <button type="button" onClick={() => navigate("/indikator")}>
              <span>1</span> Indikator Penilaian
            </button>
            <button type="button" onClick={() => navigate("/question-bank")}>
              <span>2</span> Bank Soal
            </button>
            <button type="button" aria-current="page" className="is-current">
              <span>3</span> Susun Soal Asesmen
            </button>
          </nav>

          <section className="qb-panel qb-type-chooser" aria-labelledby="qb-type-chooser-title">
            <h2 id="qb-type-chooser-title">Pilih jenis asesmen</h2>
            <div className="qb-type-chooser__options" role="radiogroup" aria-label="Jenis asesmen">
              {assessmentTypesLoading && <p role="status">Memuat jenis asesmen...</p>}
              {assessmentTypes.map((type) => (
                <button
                  type="button"
                  role="radio"
                  key={type.id}
                  aria-checked={Number(type.id) === Number(assessmentTypeId)}
                  className={Number(type.id) === Number(assessmentTypeId) ? "is-selected" : ""}
                  onClick={() => selectType(type.id)}
                >
                  {type.name}
                </button>
              ))}
              {!assessmentTypesLoading && unavailableTypes.map((type) => (
                <button
                  type="button"
                  role="radio"
                  key={type.code}
                  aria-checked={type.code === requestedTypeCode}
                  aria-disabled="true"
                  disabled
                  className="is-unavailable"
                  title="Jenis asesmen ini belum terdaftar di database"
                >
                  {type.name}
                  <small>Belum tersedia</small>
                </button>
              ))}
            </div>
            {!assessmentTypesLoading && unavailableTypes.length > 0 && (
              <p className="qb-type-chooser__note">
                {unavailableTypes.map((type) => type.name).join(", ")} belum tersedia: jenis asesmennya
                {" "}belum terdaftar di database, sehingga soalnya belum dapat disusun.
              </p>
            )}
          </section>

          {pageBody}
        </div>
      </main>
    </div>
  );
}
