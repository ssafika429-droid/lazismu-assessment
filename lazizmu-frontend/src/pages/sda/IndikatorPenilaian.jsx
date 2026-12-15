import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";
import { assessmentTypeService, getApiErrorMessage, indicatorService, unwrapApiList } from "../../services/api";
import Alert from "../../components/Alert";
import ConfirmDialog from "../../components/ConfirmDialog";

const categoryLabelByTab = {
  rekrutmen: "Rekrutmen",
  studi: "Karyawan Kontrak",
  promosi: "Promosi Kepala Divisi",
  promosiManager: "Promosi Manager",
};

const tabByAssessmentTypeCode = {
  REKRUTMEN: "rekrutmen",
  STUDI_KONTRAK: "studi",
  PROMOSI_KADIV: "promosi",
  PROMOSI_MANAGER: "promosiManager",
};

const assessmentTypeCodeByCategory = {
  Rekrutmen: "REKRUTMEN",
  "Karyawan Kontrak": "STUDI_KONTRAK",
  "Promosi Kepala Divisi": "PROMOSI_KADIV",
  "Promosi Manager": "PROMOSI_MANAGER",
};

const assessmentTypeCodeByTab = Object.fromEntries(
  Object.entries(tabByAssessmentTypeCode).map(([code, tab]) => [tab, code]),
);

const normalizeIndicatorId = (id) => {
  const numericId =
    typeof id === "number"
      ? id
      : typeof id === "string" && /^\d+$/.test(id.trim())
        ? Number(id.trim())
        : NaN;

  return Number.isSafeInteger(numericId) && numericId > 0
    ? numericId
    : null;
};

const findIndicatorById = (indicatorData, id) => {
  const numericId = normalizeIndicatorId(id);
  if (numericId === null) return null;

  for (const [tab, indicators] of Object.entries(indicatorData)) {
    const indicator = indicators.find(
      (item) => normalizeIndicatorId(item.id) === numericId,
    );
    if (indicator) return { indicator, tab };
  }

  return null;
};

// embedded: ditampilkan di dalam halaman Kelola Asesmen per objek (tanpa sidebar/header sendiri).
// assessmentTypeCode: mengunci halaman ke satu objek asesmen; tab jenis lain disembunyikan.
export default function IndikatorPenilaian({ embedded = false, assessmentTypeCode = null, onOpenStep = null } = {}) {
  const navigate = useNavigate();
  // STATE WAJIB UNTUK TOMBOL GARIS TIGA (HAMBURGER)
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const lockedTab = assessmentTypeCode ? tabByAssessmentTypeCode[assessmentTypeCode] ?? null : null;
  // Tab Aktif: "rekrutmen", "studi", "promosi", "promosiManager"
  const [selectedTab, setActiveTab] = useState(lockedTab ?? "rekrutmen");
  const activeTab = lockedTab ?? selectedTab;
  // Kode jenis asesmen yang benar-benar terdaftar di backend (null = belum diketahui).
  const [registeredCodes, setRegisteredCodes] = useState(null);
  const isTabUnavailable = (tab) =>
    registeredCodes !== null && !registeredCodes.includes(assessmentTypeCodeByTab[tab]);
  const openStep = (step, path) => (onOpenStep ? onOpenStep(step) : navigate(path));

  const [indikatorData, setIndikatorData] = useState({
    rekrutmen: [],
    studi: [],
    promosi: [],
    promosiManager: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [warningMessage, setWarningMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);

  useEffect(() => {
    let active = true;
    indicatorService.list()
      .then((response) => {
        const grouped = {
          rekrutmen: [],
          studi: [],
          promosi: [],
          promosiManager: [],
        };
        unwrapApiList(response.data).forEach((indicator) => {
          const typeValue = indicator.assessment_type?.code || indicator.assessment_type || indicator.category || "";
          const key = tabByAssessmentTypeCode[String(typeValue).toUpperCase()];
          if (!key) return;
          grouped[key].push({
            ...indicator,
            kode: indicator.indicator_code || "",
            urutan: indicator.display_order ?? indicator.order ?? indicator.urutan,
            nama: indicator.name || indicator.nama || "",
            deskripsi: indicator.description || indicator.deskripsi || "",
            bobot: String(indicator.weight ?? indicator.bobot ?? ""),
            skala: `${indicator.scale_min ?? 1} - ${indicator.scale_max ?? 10}`,
            status: indicator.is_active === false ? "Nonaktif" : "Aktif",
          });
        });
        if (active) setIndikatorData(grouped);
      })
      .catch((error) => {
        if (active) setErrorMessage(getApiErrorMessage(error, "Gagal memuat indikator."));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(() => assessmentTypeService.list())
      .then((response) => {
        const codes = unwrapApiList(response.data).map((type) => type.code).filter(Boolean);
        if (active) setRegisteredCodes(codes);
      })
      .catch(() => {
        // Tidak menghalangi pengelolaan; server tetap memvalidasi jenis asesmen.
      });
    return () => { active = false; };
  }, []);

  // Mengubah urutan indikator di dalam satu objek (display_order disimpan ke server).
  const moveIndicator = async (indicatorId, delta) => {
    const list = [...indikatorData[activeTab]];
    const index = list.findIndex(
      (indicator) => normalizeIndicatorId(indicator.id) === normalizeIndicatorId(indicatorId),
    );
    const target = index + delta;
    if (index < 0 || target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    const changes = list
      .map((indicator, position) => ({ indicator, order: position + 1 }))
      .filter(({ indicator, order }) => Number(indicator.urutan) !== order);

    setIsSaving(true);
    setErrorMessage("");
    try {
      for (const { indicator, order } of changes) {
        await indicatorService.update(indicator.id, {
          name: indicator.nama,
          description: indicator.deskripsi || null,
          weight: Number(indicator.bobot),
          display_order: order,
        });
      }
      setIndikatorData((current) => ({
        ...current,
        [activeTab]: list.map((indicator, position) => ({ ...indicator, urutan: position + 1, display_order: position + 1 })),
      }));
    } catch (error) {
      setErrorMessage(
        `${getApiErrorMessage(error, "Gagal mengubah urutan indikator.")} Sebagian urutan mungkin sudah tersimpan; muat ulang halaman untuk melihat urutan terbaru.`,
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Modal State Tambah & Edit
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  
  // State data edit indikator
  const [editingIndicatorId, setEditingIndicatorId] = useState(null);
  const [editFormData, setEditFormData] = useState({
    kode: "",
    nama: "",
    deskripsi: "",
    kategori: "Rekrutmen",
    bobot: "25",
    skala: "1 - 10"
  });

  // State data tambah indikator
  const [addFormData, setAddFormData] = useState({
    kode: "",
    nama: "",
    deskripsi: "",
    kategori: "Rekrutmen",
    bobot: "25",
    skala: "1 - 10"
  });

  // Fungsi Buka Modal Edit
  const handleOpenEditModal = (indicatorId) => {
    setErrorMessage("");
    setWarningMessage("");
    if (normalizeIndicatorId(indicatorId) === null) {
      setErrorMessage("Indikator tidak dapat diedit karena ID database tidak valid.");
      return;
    }

    const item = indikatorData[activeTab].find(
      (indicator) =>
        normalizeIndicatorId(indicator.id) ===
        normalizeIndicatorId(indicatorId),
    );
    if (!item) {
      setErrorMessage("Indikator tidak ditemukan pada jenis asesmen aktif.");
      return;
    }

    setEditingIndicatorId(item.id);
    setEditFormData({
      kode: item.indicator_code || item.kode || "",
      nama: item.nama,
      deskripsi: item.deskripsi,
      kategori: activeTab === "rekrutmen"
        ? "Rekrutmen"
        : activeTab === "studi"
          ? "Karyawan — Kontrak"
          : activeTab === "promosiManager"
            ? "Promosi Manager"
            : "Promosi Kepala Divisi",
      bobot: item.bobot,
      skala: item.skala
    });
    setIsEditModalOpen(true);
  };

  // Simpan Hasil Edit
  const handleSaveEdit = async (e, confirmed = false) => {
    e?.preventDefault();
    setErrorMessage("");
    setWarningMessage("");
    if (!editFormData.nama.trim()) {
      setWarningMessage("Nama indikator wajib diisi.");
      return;
    }
    if (!editFormData.deskripsi.trim()) {
      setWarningMessage("Deskripsi aspek yang dinilai wajib diisi.");
      return;
    }
    if (!editFormData.bobot) {
      setWarningMessage("Bobot nilai wajib diisi.");
      return;
    }
    if (!Number.isFinite(Number(editFormData.bobot)) || Number(editFormData.bobot) < 0 || Number(editFormData.bobot) > 100) {
      setWarningMessage("Bobot harus berada di antara 0 dan 100.");
      return;
    }

    if (normalizeIndicatorId(editingIndicatorId) === null) {
      setErrorMessage("Indikator tidak dapat diperbarui karena ID database tidak valid.");
      return;
    }

    const selectedIndicator = findIndicatorById(
      indikatorData,
      editingIndicatorId,
    );
    if (!selectedIndicator) {
      setErrorMessage("Indikator yang akan diperbarui tidak ditemukan.");
      return;
    }

    const { indicator: item, tab: itemTab } = selectedIndicator;
    const changedFields = [];
    if (
      String(item.name ?? item.nama ?? "").trim() !==
      editFormData.nama.trim()
    ) {
      changedFields.push(
        "Perubahan nama dapat memengaruhi label yang tampil pada riwayat penilaian lama.",
      );
    }

    const savedWeight = Number(item.weight ?? item.bobot);
    const updatedWeight = Number(editFormData.bobot);
    if (
      !Number.isFinite(savedWeight) ||
      Math.abs(savedWeight - updatedWeight) > 0.0001
    ) {
      changedFields.push(
        "Nilai penilaian yang sudah tersimpan normalnya menggunakan weight_snapshot, tetapi data lama yang belum memiliki snapshot perlu diperhatikan.",
      );
    }

    if (changedFields.length > 0 && !confirmed) {
      setConfirmAction({
        title: "Simpan perubahan indikator?",
        lines: changedFields,
        confirmLabel: "Ya, simpan perubahan",
        tone: "primary",
        run: () => handleSaveEdit(null, true),
      });
      return;
    }

    setIsSaving(true);
    setErrorMessage("");
    try {
      const response = await indicatorService.update(item.id, {
        name: editFormData.nama.trim(),
        description: editFormData.deskripsi.trim(),
        weight: Number(editFormData.bobot),
      });
      const updated = response.data?.data ?? response.data;
      setIndikatorData((current) => ({
        ...current,
        [itemTab]: current[itemTab].map((indicator) =>
          normalizeIndicatorId(indicator.id) ===
          normalizeIndicatorId(item.id) ? {
            ...indicator,
            ...updated,
            nama: updated.name || updated.nama || editFormData.nama,
            deskripsi: updated.description || updated.deskripsi || editFormData.deskripsi,
            bobot: String(updated.weight ?? updated.bobot ?? editFormData.bobot),
          } : indicator,
        ),
      }));
      setIsEditModalOpen(false);
      setEditingIndicatorId(null);
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error, "Gagal memperbarui indikator."));
    } finally {
      setIsSaving(false);
    }
  };

  // Tambah Indikator Baru
  const handleAddIndikator = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setWarningMessage("");
    if (!addFormData.kode.trim()) {
      setWarningMessage("Kode indikator wajib diisi.");
      return;
    }
    if (addFormData.kode.trim().length > 30) {
      setWarningMessage("Kode indikator maksimal 30 karakter.");
      return;
    }
    if (!addFormData.nama.trim()) {
      setWarningMessage("Nama indikator wajib diisi.");
      return;
    }
    if (!addFormData.deskripsi.trim()) {
      setWarningMessage("Deskripsi aspek yang dinilai wajib diisi.");
      return;
    }
    if (!addFormData.bobot) {
      setWarningMessage("Bobot nilai wajib diisi.");
      return;
    }
    if (!Number.isFinite(Number(addFormData.bobot)) || Number(addFormData.bobot) < 0 || Number(addFormData.bobot) > 100) {
      setWarningMessage("Bobot harus berada di antara 0 dan 100.");
      return;
    }

    const assessmentTypeCode = assessmentTypeCodeByCategory[addFormData.kategori];
    const targetTab = tabByAssessmentTypeCode[assessmentTypeCode];
    if (isTabUnavailable(targetTab)) {
      setWarningMessage(`Jenis asesmen ${addFormData.kategori} belum terdaftar di database.`);
      return;
    }
    setIsSaving(true);
    setErrorMessage("");
    try {
      const response = await indicatorService.create({
        indicator_code: addFormData.kode.trim(),
        name: addFormData.nama.trim(),
        description: addFormData.deskripsi.trim(),
        weight: Number(addFormData.bobot),
        assessment_type: assessmentTypeCode,
        scale_min: 1,
        scale_max: 10,
      });
      const created = response.data?.data ?? response.data;
      if (!created?.id) throw new Error("Respons API indikator tidak menyertakan ID database.");
      setIndikatorData((current) => ({
        ...current,
        [targetTab]: [...current[targetTab], {
          ...created,
          urutan: created.display_order ?? current[targetTab].length + 1,
          nama: created.name || created.nama || addFormData.nama,
          deskripsi: created.description || created.deskripsi || addFormData.deskripsi,
          bobot: String(created.weight ?? created.bobot ?? addFormData.bobot),
          skala: `${created.scale_min ?? 1} - ${created.scale_max ?? 10}`,
          status: created.is_active === false ? "Nonaktif" : "Aktif",
        }],
      }));
      setIsAddModalOpen(false);
      setAddFormData({ kode: "", nama: "", deskripsi: "", kategori: categoryLabelByTab[activeTab], bobot: "25", skala: "1 - 10" });
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error, "Gagal menambahkan indikator."));
    } finally {
      setIsSaving(false);
    }
  };

  // Nonaktifkan indikator agar riwayat penilaian tetap merujuk ke indikator.
  const handleDelete = async (indicatorId, confirmed = false) => {
    setErrorMessage("");
    if (normalizeIndicatorId(indicatorId) === null) {
      setErrorMessage("Indikator tidak dapat dinonaktifkan karena ID database tidak valid.");
      return;
    }

    const item = indikatorData[activeTab].find(
      (indicator) =>
        normalizeIndicatorId(indicator.id) ===
        normalizeIndicatorId(indicatorId),
    );
    if (!item) {
      setErrorMessage("Indikator tidak ditemukan pada jenis asesmen aktif.");
      return;
    }

    if (!confirmed) {
      setConfirmAction({
        title: "Nonaktifkan indikator?",
        lines: [
          "Tindakan ini hanya mengubah status indikator menjadi tidak aktif.",
          "Data indikator maupun riwayat penilaian tidak dihapus. Indikator tidak akan tersedia untuk asesmen baru.",
        ],
        confirmLabel: "Ya, nonaktifkan",
        tone: "danger",
        run: () => handleDelete(indicatorId, true),
      });
      return;
    }
    {
      try {
        await indicatorService.remove(item.id);
        setIndikatorData((current) => ({
          ...current,
          [activeTab]: current[activeTab].filter(
            (indicator) =>
              normalizeIndicatorId(indicator.id) !==
              normalizeIndicatorId(item.id),
          ),
        }));
      } catch (error) {
        setErrorMessage(getApiErrorMessage(error, "Gagal menonaktifkan indikator."));
      }
    }
  };

  const currentList = indikatorData[activeTab];
  const currentWeightTotal = currentList.reduce(
    (total, indicator) => total + (Number.parseFloat(indicator.bobot) || 0),
    0,
  );
  const hasCompleteWeightTotal = Math.abs(currentWeightTotal - 100) < 0.001;
  const isUnavailableTab = isTabUnavailable(activeTab);

  const pageContent = (
    <>
          {/* KONTEN UTAMA */}
          <div className="indicator-page-content" style={{ padding: "24px 32px", width: "100%", boxSizing: "border-box" }}>
            {errorMessage && <Alert variant="error" focusOnShow>{errorMessage}</Alert>}
            <ConfirmDialog
              open={confirmAction != null}
              title={confirmAction?.title}
              tone={confirmAction?.tone}
              confirmLabel={confirmAction?.confirmLabel}
              onCancel={() => setConfirmAction(null)}
              onConfirm={() => { const action = confirmAction; setConfirmAction(null); action.run(); }}
            >
              {confirmAction?.lines.map((line) => <p key={line}>{line}</p>)}
            </ConfirmDialog>
            {isLoading && <p role="status">Memuat indikator...</p>}
            
            {/* CARD HEADER */}
            <div className="indicator-page-heading" style={{ backgroundColor: "white", borderRadius: "10px", padding: "20px 24px", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "12px", width: "100%", boxSizing: "border-box" }}>
              <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", width: "100%" }}>
                <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", color: "#0f172a", fontWeight: "bold" }}>{lockedTab ? `Indikator Penilaian ${categoryLabelByTab[lockedTab]}` : "Manajemen Indikator Penilaian"}</h2>
                <p style={{ margin: 0, color: "#64748b", fontSize: "11px" }}>Atur indikator, bobot (%), dan skala nilai untuk setiap jenis asesmen. Hanya SDA yang dapat mengelola halaman ini.</p>
              </div>
              <button disabled={isUnavailableTab} title={isUnavailableTab ? "Jenis asesmen ini belum terdaftar di database" : undefined} onClick={() => { setErrorMessage(""); setWarningMessage(""); setAddFormData((current) => ({ ...current, kategori: categoryLabelByTab[activeTab] })); setIsAddModalOpen(true); }} style={{ backgroundColor: isUnavailableTab ? "#cbd5e1" : "#ff5722", color: "white", border: "none", padding: "8px 16px", borderRadius: "6px", fontWeight: "bold", fontSize: "11px", cursor: isUnavailableTab ? "not-allowed" : "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
                <span>⊕</span> Tambah Indikator
              </button>
            </div>

            {/* PENJELASAN FUNGSI INDIKATOR DAN HUBUNGANNYA DENGAN SOAL */}
            <section aria-label="Fungsi indikator penilaian" style={{ backgroundColor: "#fff8f2", borderLeft: "3px solid #fc6c0d", borderRadius: "8px", padding: "12px 16px", marginBottom: "20px", fontSize: "11px", color: "#5a4232", lineHeight: 1.6 }}>
              <strong style={{ display: "block", fontSize: "12px", color: "#0f172a", marginBottom: "4px" }}>Langkah 1 dari {embedded ? 4 : 3} · Fungsi indikator</strong>
              Indikator adalah aspek yang dinilai pada satu jenis asesmen. <strong>Bobot (%)</strong> menentukan seberapa besar
              {" "}pengaruh indikator terhadap nilai akhir; total bobot semua indikator aktif harus tepat 100%.
              {" "}<strong>Skala</strong> (misalnya 1–10) adalah rentang nilai, bukan bobot. Setiap indikator aktif wajib
              {" "}memiliki minimal satu soal skor wajib dengan skala yang sama. Soal dipilih dari Bank Soal di menu
              {" "}Susun Soal Asesmen.
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "8px" }}>
                <button type="button" onClick={() => openStep("bank", "/question-bank")} style={{ background: "white", border: "1px solid #fdba74", borderRadius: "6px", padding: "5px 10px", fontSize: "11px", fontWeight: "bold", color: "#9a3412", cursor: "pointer" }}>
                  2. Bank Soal
                </button>
                <button type="button" onClick={() => openStep("susun", "/susun-soal")} style={{ background: "white", border: "1px solid #fdba74", borderRadius: "6px", padding: "5px 10px", fontSize: "11px", fontWeight: "bold", color: "#9a3412", cursor: "pointer" }}>
                  3. Susun Soal Asesmen
                </button>
              </div>
            </section>

            {/* TAB NAVIGASI ASESMEN (disembunyikan saat halaman terkunci ke satu objek) */}
            {!lockedTab && (
            <div className="indicator-tabs-scroll">
              <div className="indicator-tabs" style={{ display: "flex", gap: "20px", borderBottom: "1px solid #cbd5e1", marginBottom: "20px", paddingBottom: "2px" }}>
              <div 
                className="indicator-tab"
                onClick={() => setActiveTab("rekrutmen")}
                style={{ 
                  padding: "6px 4px 10px 4px", fontSize: "12px", fontWeight: "bold", cursor: "pointer",
                  color: activeTab === "rekrutmen" ? "#ff5722" : "#64748b",
                  borderBottom: activeTab === "rekrutmen" ? "3px solid #ff5722" : "none",
                  display: "flex", alignItems: "center", gap: "6px"
                }}
              >
                Rekrutmen Calon Amil
                <span style={{ backgroundColor: activeTab === "rekrutmen" ? "#fff7ed" : "#f1f5f9", color: activeTab === "rekrutmen" ? "#ff5722" : "#64748b", padding: "1px 6px", borderRadius: "8px", fontSize: "10px" }}>
                  {indikatorData.rekrutmen.length}
                </span>
              </div>

              <div 
                className="indicator-tab"
                onClick={() => setActiveTab("studi")}
                style={{ 
                  padding: "6px 4px 10px 4px", fontSize: "12px", fontWeight: "bold", cursor: "pointer",
                  color: activeTab === "studi" ? "#ff5722" : "#64748b",
                  borderBottom: activeTab === "studi" ? "3px solid #ff5722" : "none",
                  display: "flex", alignItems: "center", gap: "6px"
                }}
              >
                Karyawan — Kontrak
                <span style={{ backgroundColor: activeTab === "studi" ? "#fff7ed" : "#f1f5f9", color: activeTab === "studi" ? "#ff5722" : "#64748b", padding: "1px 6px", borderRadius: "8px", fontSize: "10px" }}>
                  {indikatorData.studi.length}
                </span>
              </div>

              <div 
                className="indicator-tab"
                onClick={() => setActiveTab("promosi")}
                style={{ 
                  padding: "6px 4px 10px 4px", fontSize: "12px", fontWeight: "bold", cursor: "pointer",
                  color: activeTab === "promosi" ? "#ff5722" : "#64748b",
                  borderBottom: activeTab === "promosi" ? "3px solid #ff5722" : "none",
                  display: "flex", alignItems: "center", gap: "6px"
                }}
              >
                Promosi Kepala Divisi
                <span style={{ backgroundColor: activeTab === "promosi" ? "#fff7ed" : "#f1f5f9", color: activeTab === "promosi" ? "#ff5722" : "#64748b", padding: "1px 6px", borderRadius: "8px", fontSize: "10px" }}>
                  {indikatorData.promosi.length}
                </span>
              </div>
              <div
                className="indicator-tab"
                onClick={() => setActiveTab("promosiManager")}
                style={{
                  padding: "6px 4px 10px 4px", fontSize: "12px", fontWeight: "bold", cursor: "pointer",
                  color: activeTab === "promosiManager" ? "#ff5722" : "#64748b",
                  borderBottom: activeTab === "promosiManager" ? "3px solid #ff5722" : "none",
                  display: "flex", alignItems: "center", gap: "6px"
                }}
              >
                Promosi Manager
                {isTabUnavailable("promosiManager") ? (
                  <span style={{ backgroundColor: "#f1f5f9", color: "#64748b", padding: "1px 6px", borderRadius: "8px", fontSize: "10px", border: "1px dashed #cbd5e1" }}>
                    Belum terdaftar
                  </span>
                ) : (
                  <span style={{ backgroundColor: activeTab === "promosiManager" ? "#fff7ed" : "#f1f5f9", color: activeTab === "promosiManager" ? "#ff5722" : "#64748b", padding: "1px 6px", borderRadius: "8px", fontSize: "10px" }}>
                    {indikatorData.promosiManager.length}
                  </span>
                )}
              </div>
              </div>
            </div>
            )}

            {isUnavailableTab && (
              <p role="note" style={{ backgroundColor: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: "8px", padding: "12px 16px", color: "#475569", fontSize: "11px", margin: "0 0 20px" }}>
                Jenis asesmen {categoryLabelByTab[activeTab]} belum terdaftar di database. Indikator dan soalnya belum
                {" "}dapat dibuat sampai migrasi data jenis asesmen ini dijalankan oleh administrator.
              </p>
            )}

            {/* BAR TOTAL BOBOT */}
            <div className="indicator-total-weight" style={{ backgroundColor: "white", borderRadius: "10px", padding: "12px 20px", border: "1px solid #e2e8f0", marginBottom: "20px", display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", boxSizing: "border-box" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "11px" }}>
                <span style={{ color: "#475569", fontWeight: "bold" }}>Total Akumulasi Bobot:</span>
                <span style={{ backgroundColor: hasCompleteWeightTotal ? "#dcfce7" : "#fef3c7", color: hasCompleteWeightTotal ? "#15803d" : "#92400e", padding: "2px 8px", borderRadius: "6px", fontWeight: "bold", fontSize: "10px", border: `1px solid ${hasCompleteWeightTotal ? "#86efac" : "#fcd34d"}` }}>
                  {currentWeightTotal.toFixed(2).replace(/\.00$/, "")}%
                </span>
              </div>
              <span style={{ fontSize: "11px", color: "#94a3b8" }}>Skala nilai standar: 1–10 (rentang nilai, bukan bobot)</span>
            </div>
            {!hasCompleteWeightTotal && !isUnavailableTab && (
              <p role="status" style={{ color: "#92400e", fontSize: "10px", margin: "-12px 0 16px" }}>
                Total bobot harus tepat 100% sebelum konfigurasi soal jenis asesmen ini dapat diterbitkan di Susun Soal Asesmen.
                {" "}Perubahan indikator tetap dapat disimpan terlebih dahulu.
              </p>
            )}

            {/* TABEL INDIKATOR */}
            <div className="indicator-table" style={{ backgroundColor: "white", borderRadius: "10px", border: "1px solid #e2e8f0", overflow: "hidden", width: "100%", boxSizing: "border-box" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "11px" }}>
                <thead>
                  <tr style={{ backgroundColor: "#f8fafc", color: "#64748b", borderBottom: "1px solid #e2e8f0", textTransform: "uppercase", fontSize: "9px", fontWeight: "bold" }}>
                    <th style={{ padding: "10px 16px", width: "60px" }}>URUTAN</th>
                    <th style={{ padding: "10px 16px", width: "160px" }}>NAMA INDIKATOR</th>
                    <th style={{ padding: "10px 16px", width: "110px" }}>KODE</th>
                    <th style={{ padding: "10px 16px" }}>DESKRIPSI ASPEK</th>
                    <th style={{ padding: "10px 16px", width: "70px" }}>BOBOT</th>
                    <th style={{ padding: "10px 16px", width: "70px" }}>SKALA</th>
                    <th style={{ padding: "10px 16px", width: "90px" }}>STATUS</th>
                    <th style={{ padding: "10px 16px", textAlign: "right", width: "80px" }}>AKSI</th>
                  </tr>
                </thead>
                <tbody>
                  {!isLoading && !errorMessage && currentList.length === 0 && (
                    <tr><td colSpan="8" style={{ padding: "18px", textAlign: "center", color: "#64748b" }}>Belum ada indikator aktif untuk jenis asesmen ini.</td></tr>
                  )}
                  {currentList.map((item, itemIndex) => (
                    <tr key={item.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "12px 16px", color: "#64748b", fontWeight: "bold" }}>{item.urutan}</td>
                      <td style={{ padding: "12px 16px", fontWeight: "bold", color: "#0f172a", fontSize: "12px" }}>{item.nama}</td>
                      <td style={{ padding: "12px 16px", color: "#64748b" }}>{item.indicator_code || "—"}</td>
                      <td style={{ padding: "12px 16px", color: "#475569", lineHeight: "1.4" }}>{item.deskripsi}</td>
                      <td style={{ padding: "12px 16px", fontWeight: "bold", color: "#c2410c", fontSize: "11px" }}>{item.bobot}%</td>
                      <td style={{ padding: "12px 16px", color: "#475569" }}>{item.skala}</td>
                      <td style={{ padding: "12px 16px", whiteSpace: "nowrap" }}>
                        <span style={{ padding: "3px 8px", borderRadius: "10px", fontSize: "10px", fontWeight: "bold", backgroundColor: "#dcfce7", color: "#15803d", border: "1px solid #bbf7d0", display: "inline-block" }}>
                          ✓ {item.status}
                        </span>
                      </td>
                      <td style={{ padding: "12px 16px", textAlign: "right", whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                          <button type="button" disabled={itemIndex === 0 || isSaving} onClick={() => moveIndicator(item.id, -1)} aria-label={`Naikkan urutan ${item.nama}`} title="Naikkan urutan" style={{ background: "none", border: "1px solid #e2e8f0", borderRadius: "6px", cursor: itemIndex === 0 || isSaving ? "not-allowed" : "pointer", opacity: itemIndex === 0 ? 0.4 : 1, padding: "2px 6px" }}>↑</button>
                          <button type="button" disabled={itemIndex === currentList.length - 1 || isSaving} onClick={() => moveIndicator(item.id, 1)} aria-label={`Turunkan urutan ${item.nama}`} title="Turunkan urutan" style={{ background: "none", border: "1px solid #e2e8f0", borderRadius: "6px", cursor: itemIndex === currentList.length - 1 || isSaving ? "not-allowed" : "pointer", opacity: itemIndex === currentList.length - 1 ? 0.4 : 1, padding: "2px 6px" }}>↓</button>
                          <button disabled={normalizeIndicatorId(item.id) === null || isSaving} onClick={() => handleOpenEditModal(item.id)} style={{ background: "none", border: "none", cursor: normalizeIndicatorId(item.id) === null || isSaving ? "not-allowed" : "pointer", color: "#64748b", fontSize: "12px" }} title={normalizeIndicatorId(item.id) === null ? "ID indikator tidak valid" : "Edit"}>
                            ✏️
                          </button>
                          <button disabled={normalizeIndicatorId(item.id) === null || isSaving} onClick={() => handleDelete(item.id)} style={{ background: "none", border: "none", cursor: normalizeIndicatorId(item.id) === null || isSaving ? "not-allowed" : "pointer", color: "#ef4444", fontSize: "12px" }} title={normalizeIndicatorId(item.id) === null ? "ID indikator tidak valid" : "Nonaktifkan"}>
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="indicator-mobile-cards">
              {!isLoading && !errorMessage && currentList.length === 0 && (
                <p style={{ margin: 0, padding: "20px", textAlign: "center", color: "#64748b", backgroundColor: "white", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                  Belum ada indikator aktif untuk jenis asesmen ini.
                </p>
              )}
              {currentList.map((item, itemIndex) => {
                const hasValidId = normalizeIndicatorId(item.id) !== null;
                const isActive = item.status === "Aktif";
                return (
                  <article
                    className="indicator-card"
                    key={item.id}
                    style={{ backgroundColor: "white", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "16px", minWidth: 0 }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", flexWrap: "wrap", marginBottom: "12px" }}>
                      <div style={{ minWidth: 0 }}>
                        <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Urutan</span>
                        <strong style={{ color: "#334155", fontSize: "13px" }}>{item.urutan ?? "—"}</strong>
                      </div>
                      <span style={{
                        padding: "4px 9px",
                        borderRadius: "10px",
                        fontSize: "10px",
                        fontWeight: "bold",
                        backgroundColor: isActive ? "#dcfce7" : "#f1f5f9",
                        color: isActive ? "#15803d" : "#475569",
                        border: `1px solid ${isActive ? "#bbf7d0" : "#cbd5e1"}`,
                        display: "inline-block",
                      }}>
                        {isActive ? "✓" : "•"} {item.status}
                      </span>
                    </div>

                    <h3 style={{ margin: "0 0 8px", color: "#0f172a", fontSize: "15px", lineHeight: 1.4, overflowWrap: "anywhere" }}>
                      {item.nama || "—"}
                    </h3>
                    <p style={{ margin: "0 0 12px", color: "#475569", lineHeight: 1.5, overflowWrap: "anywhere" }}>
                      {item.deskripsi || "—"}
                    </p>

                    <div className="indicator-card-fields" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "10px", borderTop: "1px solid #f1f5f9", borderBottom: "1px solid #f1f5f9", padding: "12px 0", marginBottom: "12px" }}>
                      <div style={{ minWidth: 0 }}>
                        <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Kode</span>
                        <span style={{ color: "#334155", overflowWrap: "anywhere" }}>{item.indicator_code || "—"}</span>
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Bobot</span>
                        <strong style={{ color: "#c2410c" }}>{item.bobot}%</strong>
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <span style={{ display: "block", color: "#64748b", fontSize: "10px", marginBottom: "3px" }}>Skala</span>
                        <span style={{ color: "#334155", overflowWrap: "anywhere" }}>{item.skala || "—"}</span>
                      </div>
                    </div>

                    <div className="indicator-card-actions">
                      <button type="button" disabled={itemIndex === 0 || isSaving} onClick={() => moveIndicator(item.id, -1)} aria-label={`Naikkan urutan ${item.nama} (kartu)`} style={{ background: "white", border: "1px solid #cbd5e1", borderRadius: "8px", fontWeight: "bold", color: "#475569", cursor: itemIndex === 0 || isSaving ? "not-allowed" : "pointer" }}>↑ Naik</button>
                      <button type="button" disabled={itemIndex === currentList.length - 1 || isSaving} onClick={() => moveIndicator(item.id, 1)} aria-label={`Turunkan urutan ${item.nama} (kartu)`} style={{ background: "white", border: "1px solid #cbd5e1", borderRadius: "8px", fontWeight: "bold", color: "#475569", cursor: itemIndex === currentList.length - 1 || isSaving ? "not-allowed" : "pointer" }}>↓ Turun</button>
                      <button
                        type="button"
                        disabled={!hasValidId || isSaving}
                        onClick={() => handleOpenEditModal(item.id)}
                        title={!hasValidId ? "ID indikator tidak valid" : "Edit"}
                        aria-label={`Edit indikator ${item.nama}`}
                        style={{ background: "white", border: "1px solid #cbd5e1", borderRadius: "8px", cursor: !hasValidId || isSaving ? "not-allowed" : "pointer", color: "#475569", fontWeight: "bold" }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={!hasValidId || isSaving}
                        onClick={() => handleDelete(item.id)}
                        title={!hasValidId ? "ID indikator tidak valid" : "Nonaktifkan"}
                        aria-label={`Nonaktifkan indikator ${item.nama}`}
                        style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", cursor: !hasValidId || isSaving ? "not-allowed" : "pointer", color: "#dc2626", fontWeight: "bold" }}
                      >
                        Nonaktifkan
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

          </div>
    </>
  );

  const pageModals = (
    <>

        {/* MODAL POPUP EDIT INDIKATOR */}
        {isEditModalOpen && (
          <div className="indicator-modal-backdrop" style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.6)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000, padding: "16px" }}>
            <div className="indicator-modal" style={{ backgroundColor: "white", borderRadius: "12px", width: "100%", maxWidth: "560px", padding: "24px", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)", boxSizing: "border-box" }}>
              
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e2e8f0", paddingBottom: "12px", marginBottom: "16px" }}>
                <h3 className="indicator-modal-title" style={{ margin: 0, fontSize: "15px", color: "#0f172a", fontWeight: "bold" }}>
                  Edit Indikator: {editFormData.nama}
                </h3>
                <button className="indicator-modal-close" onClick={() => { setIsEditModalOpen(false); setEditingIndicatorId(null); setWarningMessage(""); }} style={{ background: "none", border: "none", fontSize: "16px", cursor: "pointer", color: "#64748b" }}>✕</button>
              </div>

              <form noValidate onSubmit={handleSaveEdit} style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "11px" }}>
                {errorMessage && <Alert variant="error" focusOnShow>{errorMessage}</Alert>}
                {warningMessage && <Alert variant="warning" focusOnShow>{warningMessage}</Alert>}
                <div>
                  <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", textTransform: "uppercase", fontSize: "10px" }}>
                    KODE INDIKATOR
                  </label>
                  <input
                    type="text"
                    value={editFormData.kode}
                    readOnly
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12px", backgroundColor: "#f8fafc", color: "#0f172a", boxSizing: "border-box" }}
                  />
                </div>
                <div>
                  <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", textTransform: "uppercase", fontSize: "10px" }}>
                    NAMA INDIKATOR <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <input 
                    type="text" 
                    value={editFormData.nama} 
                    onChange={(e) => setEditFormData({...editFormData, nama: e.target.value})} 
                    required
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} 
                  />
                </div>

                <div>
                  <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", textTransform: "uppercase", fontSize: "10px" }}>
                    DESKRIPSI ASPEK YANG DINILAI <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <textarea 
                    rows="3" 
                    value={editFormData.deskripsi} 
                    onChange={(e) => setEditFormData({...editFormData, deskripsi: e.target.value})} 
                    required
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box", fontFamily: "inherit", resize: "vertical" }} 
                  />
                </div>

                <div className="indicator-form-grid" style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr", gap: "10px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", textTransform: "uppercase", fontSize: "10px" }}>
                      KATEGORI ASSESSMENT
                    </label>
                    <select 
                      value={editFormData.kategori} 
                      disabled
                      style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", backgroundColor: "#f8fafc", color: "#0f172a", fontSize: "12px", boxSizing: "border-box" }}
                    >
                      <option value="Rekrutmen">Rekrutmen</option>
                      <option value="Karyawan — Kontrak">Karyawan — Kontrak</option>
                      <option value="Promosi Kepala Divisi">Promosi Kepala Divisi</option>
                      <option value="Promosi Manager">Promosi Manager</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", textTransform: "uppercase", fontSize: "10px" }}>
                      BOBOT NILAI (%) <span style={{ color: "#ef4444" }}>*</span>
                    </label>
                    <input 
                      type="number" 
                      min="0"
                      max="100"
                      step="0.01"
                      value={editFormData.bobot} 
                      onChange={(e) => setEditFormData({...editFormData, bobot: e.target.value})} 
                      required
                      style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} 
                    />
                  </div>

                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", textTransform: "uppercase", fontSize: "10px" }}>
                      SKALA NILAI
                    </label>
                    <input 
                      type="text" 
                      value={editFormData.skala} 
                      readOnly 
                      style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", backgroundColor: "white", fontSize: "12px", color: "#0f172a", textAlign: "center", boxSizing: "border-box" }} 
                    />
                  </div>
                </div>

                <div className="indicator-modal-actions" style={{ display: "flex", justifyContent: "flex-end", gap: "8px", borderTop: "1px solid #e2e8f0", paddingTop: "14px", marginTop: "4px" }}>
                  <button 
                    type="button" 
                    onClick={() => { setIsEditModalOpen(false); setEditingIndicatorId(null); setWarningMessage(""); }} 
                    style={{ backgroundColor: "white", border: "1px solid #cbd5e1", color: "#475569", padding: "8px 16px", borderRadius: "8px", fontWeight: "bold", cursor: "pointer", fontSize: "12px" }}
                  >
                    Batal
                  </button>
                  <button 
                    type="submit" 
                    disabled={isSaving}
                    style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "8px 18px", borderRadius: "8px", fontWeight: "bold", cursor: "pointer", fontSize: "12px" }}
                  >
                    {isSaving ? "Menyimpan..." : "Simpan Perubahan"}
                  </button>
                </div>
              </form>

            </div>
          </div>
        )}

        {/* MODAL TAMBAH INDIKATOR BARU */}
        {isAddModalOpen && (
          <div className="indicator-modal-backdrop" style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.6)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000, padding: "16px" }}>
            <div className="indicator-modal" style={{ backgroundColor: "white", borderRadius: "12px", width: "100%", maxWidth: "560px", padding: "24px", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)", boxSizing: "border-box" }}>
              
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e2e8f0", paddingBottom: "12px", marginBottom: "16px" }}>
                <h3 className="indicator-modal-title" style={{ margin: 0, fontSize: "15px", color: "#0f172a", fontWeight: "bold" }}>
                  Tambah Indikator Penilaian Baru
                </h3>
                <button className="indicator-modal-close" onClick={() => { setIsAddModalOpen(false); setWarningMessage(""); }} style={{ background: "none", border: "none", fontSize: "16px", cursor: "pointer", color: "#64748b" }}>✕</button>
              </div>

              <form noValidate onSubmit={handleAddIndikator} style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "11px" }}>
                {errorMessage && <Alert variant="error" focusOnShow>{errorMessage}</Alert>}
                {warningMessage && <Alert variant="warning" focusOnShow>{warningMessage}</Alert>}
                <div>
                  <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", textTransform: "uppercase", fontSize: "10px" }}>
                    KODE INDIKATOR <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    placeholder="Masukkan kode indikator"
                    value={addFormData.kode}
                    onChange={(e) => setAddFormData({ ...addFormData, kode: e.target.value })}
                    required
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }}
                  />
                </div>
                <div>
                  <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", textTransform: "uppercase", fontSize: "10px" }}>
                    NAMA INDIKATOR <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <input 
                    type="text" 
                    placeholder="Contoh: Integritas & Keteladanan Amil"
                    value={addFormData.nama} 
                    onChange={(e) => setAddFormData({...addFormData, nama: e.target.value})} 
                    required
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} 
                  />
                </div>

                <div>
                  <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", textTransform: "uppercase", fontSize: "10px" }}>
                    DESKRIPSI ASPEK YANG DINILAI <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <textarea 
                    rows="3" 
                    placeholder="Jelaskan aspek dan tolok ukur yang dievaluasi pada indikator ini..."
                    value={addFormData.deskripsi} 
                    onChange={(e) => setAddFormData({...addFormData, deskripsi: e.target.value})} 
                    required
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box", fontFamily: "inherit", resize: "vertical" }} 
                  />
                </div>

                <div className="indicator-form-grid" style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr", gap: "10px" }}>
                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", textTransform: "uppercase", fontSize: "10px" }}>
                      KATEGORI ASSESSMENT
                    </label>
                    <select 
                      value={addFormData.kategori} 
                      disabled={Boolean(lockedTab)}
                      aria-label="Kategori assessment"
                      onChange={(e) => setAddFormData({...addFormData, kategori: e.target.value})} 
                      style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", backgroundColor: "white", color: "#0f172a", fontSize: "12px", boxSizing: "border-box" }}
                    >
                      <option value="Rekrutmen">Rekrutmen</option>
                      <option value="Karyawan Kontrak">Karyawan Kontrak</option>
                      <option value="Promosi Kepala Divisi">Promosi Kepala Divisi</option>
                      <option value="Promosi Manager" disabled={isTabUnavailable("promosiManager")}>
                        Promosi Manager{isTabUnavailable("promosiManager") ? " (belum terdaftar)" : ""}
                      </option>
                    </select>
                  </div>

                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", textTransform: "uppercase", fontSize: "10px" }}>
                      BOBOT NILAI (%) <span style={{ color: "#ef4444" }}>*</span>
                    </label>
                    <input 
                      type="number" 
                      min="0"
                      max="100"
                      step="0.01"
                      value={addFormData.bobot} 
                      onChange={(e) => setAddFormData({...addFormData, bobot: e.target.value})} 
                      required
                      style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12px", backgroundColor: "white", color: "#0f172a", boxSizing: "border-box" }} 
                    />
                  </div>

                  <div>
                    <label style={{ fontWeight: "bold", color: "#475569", display: "block", marginBottom: "4px", textTransform: "uppercase", fontSize: "10px" }}>
                      SKALA NILAI
                    </label>
                    <input 
                      type="text" 
                      value={addFormData.skala} 
                      readOnly 
                      style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", backgroundColor: "white", fontSize: "12px", color: "#0f172a", textAlign: "center", boxSizing: "border-box" }} 
                    />
                  </div>
                </div>

                <div className="indicator-modal-actions" style={{ display: "flex", justifyContent: "flex-end", gap: "8px", borderTop: "1px solid #e2e8f0", paddingTop: "14px", marginTop: "4px" }}>
                  <button 
                    type="button" 
                    onClick={() => { setIsAddModalOpen(false); setWarningMessage(""); }} 
                    style={{ backgroundColor: "white", border: "1px solid #cbd5e1", color: "#475569", padding: "8px 16px", borderRadius: "8px", fontWeight: "bold", cursor: "pointer", fontSize: "12px" }}
                  >
                    Batal
                  </button>
                  <button 
                    type="submit" 
                    disabled={isSaving}
                    style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "8px 18px", borderRadius: "8px", fontWeight: "bold", cursor: "pointer", fontSize: "12px" }}
                  >
                    {isSaving ? "Menyimpan..." : "Tambah Indikator"}
                  </button>
                </div>
              </form>

            </div>
          </div>
        )}

    </>
  );

  // Mode tersemat: hanya isi halaman (sidebar & header disediakan halaman Kelola Asesmen).
  if (embedded) {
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
          .indicator-page-content {
            min-width: 0;
          }
          .indicator-mobile-cards {
            display: none;
          }
          @media (max-width: 900px) {
            .indicator-page-content {
              padding: 18px 20px !important;
            }
            .indicator-table {
              display: none !important;
            }
            .indicator-mobile-cards {
              display: flex;
              flex-direction: column;
              gap: 12px;
            }
            .indicator-tabs-scroll {
              width: 100%;
              overflow-x: auto;
              overscroll-behavior-x: contain;
              -webkit-overflow-scrolling: touch;
              scrollbar-width: thin;
            }
            .indicator-tabs {
              width: max-content;
              min-width: 100%;
              gap: 12px !important;
            }
            .indicator-tab {
              min-height: 44px;
              flex-shrink: 0;
              white-space: nowrap;
              touch-action: manipulation;
            }
            .indicator-card-actions {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 8px;
            }
            .indicator-card-actions button {
              min-width: 0;
              min-height: 44px;
              touch-action: manipulation;
            }
            .indicator-form-grid {
              grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            }
            .indicator-modal input,
            .indicator-modal select,
            .indicator-modal button {
              min-height: 44px;
              font-size: 14px !important;
              touch-action: manipulation;
            }
            .indicator-modal-close {
              min-width: 40px;
              flex-shrink: 0;
            }
            .indicator-modal-actions {
              flex-wrap: wrap;
            }
            .indicator-modal-actions button {
              flex: 1 1 120px;
              justify-content: center;
            }
          }
          @media (max-width: 600px) {
            .indicator-page-content {
              padding: 12px !important;
            }
            .indicator-page-heading {
              padding: 16px 14px !important;
            }
            .indicator-page-heading > div:first-child {
              min-width: 0;
            }
            .indicator-page-heading > div:first-child p {
              overflow-wrap: anywhere;
            }
            .indicator-page-heading > button {
              width: 100%;
              justify-content: center;
              min-height: 44px;
            }
            .indicator-total-weight {
              flex-wrap: wrap;
              align-items: flex-start !important;
              gap: 8px;
            }
            .indicator-total-weight > div {
              flex-wrap: wrap;
            }
            .indicator-card {
              padding: 14px !important;
            }
            .indicator-card-fields {
              grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            }
            .indicator-modal-backdrop {
              padding: 12px !important;
              align-items: flex-start !important;
              overflow-y: auto;
              overscroll-behavior: contain;
            }
            .indicator-modal {
              width: 100% !important;
              max-width: 100% !important;
              max-height: calc(100vh - 24px) !important;
              max-height: calc(100dvh - 24px) !important;
              overflow-y: auto;
              margin: auto 0;
              padding: 16px !important;
            }
            .indicator-modal input,
            .indicator-modal select,
            .indicator-modal button {
              font-size: 16px !important;
            }
            .indicator-modal textarea {
              min-height: 100px;
              font-size: 16px !important;
            }
            .indicator-modal-title {
              min-width: 0;
              overflow-wrap: anywhere;
            }
          }
        `}
      </style>

        {pageContent}
        {pageModals}
      </>
    );
  }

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
          .indicator-page-content {
            min-width: 0;
          }
          .indicator-mobile-cards {
            display: none;
          }
          @media (max-width: 900px) {
            .indicator-page-content {
              padding: 18px 20px !important;
            }
            .indicator-table {
              display: none !important;
            }
            .indicator-mobile-cards {
              display: flex;
              flex-direction: column;
              gap: 12px;
            }
            .indicator-tabs-scroll {
              width: 100%;
              overflow-x: auto;
              overscroll-behavior-x: contain;
              -webkit-overflow-scrolling: touch;
              scrollbar-width: thin;
            }
            .indicator-tabs {
              width: max-content;
              min-width: 100%;
              gap: 12px !important;
            }
            .indicator-tab {
              min-height: 44px;
              flex-shrink: 0;
              white-space: nowrap;
              touch-action: manipulation;
            }
            .indicator-card-actions {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 8px;
            }
            .indicator-card-actions button {
              min-width: 0;
              min-height: 44px;
              touch-action: manipulation;
            }
            .indicator-form-grid {
              grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            }
            .indicator-modal input,
            .indicator-modal select,
            .indicator-modal button {
              min-height: 44px;
              font-size: 14px !important;
              touch-action: manipulation;
            }
            .indicator-modal-close {
              min-width: 40px;
              flex-shrink: 0;
            }
            .indicator-modal-actions {
              flex-wrap: wrap;
            }
            .indicator-modal-actions button {
              flex: 1 1 120px;
              justify-content: center;
            }
          }
          @media (max-width: 600px) {
            .indicator-page-content {
              padding: 12px !important;
            }
            .indicator-page-heading {
              padding: 16px 14px !important;
            }
            .indicator-page-heading > div:first-child {
              min-width: 0;
            }
            .indicator-page-heading > div:first-child p {
              overflow-wrap: anywhere;
            }
            .indicator-page-heading > button {
              width: 100%;
              justify-content: center;
              min-height: 44px;
            }
            .indicator-total-weight {
              flex-wrap: wrap;
              align-items: flex-start !important;
              gap: 8px;
            }
            .indicator-total-weight > div {
              flex-wrap: wrap;
            }
            .indicator-card {
              padding: 14px !important;
            }
            .indicator-card-fields {
              grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            }
            .indicator-modal-backdrop {
              padding: 12px !important;
              align-items: flex-start !important;
              overflow-y: auto;
              overscroll-behavior: contain;
            }
            .indicator-modal {
              width: 100% !important;
              max-width: 100% !important;
              max-height: calc(100vh - 24px) !important;
              max-height: calc(100dvh - 24px) !important;
              overflow-y: auto;
              margin: auto 0;
              padding: 16px !important;
            }
            .indicator-modal input,
            .indicator-modal select,
            .indicator-modal button {
              font-size: 16px !important;
            }
            .indicator-modal textarea {
              min-height: 100px;
              font-size: 16px !important;
            }
            .indicator-modal-title {
              min-width: 0;
              overflow-wrap: anywhere;
            }
          }
        `}
      </style>

      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: "#f4f6f9", fontSize: "12px", margin: 0, padding: 0 }}>
        
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* AREA UTAMA */}
        <main className="main-content-area" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
          
          {/* HEADER TOP */}
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; SDA / Penilai &gt; <strong style={{ color: "#0f172a", fontSize: "13px" }}>Indikator Penilaian</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />

          {pageContent}
        </main>

        {pageModals}
      </div>
    </>
  );
}