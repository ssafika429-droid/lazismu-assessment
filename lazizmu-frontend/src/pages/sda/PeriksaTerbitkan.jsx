import { useCallback, useEffect, useMemo, useState } from "react";
import { FiCheckCircle, FiXCircle } from "react-icons/fi";
import {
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
} from "../../services/questionBankReadiness";
import ConfirmDialog from "../../components/ConfirmDialog.jsx";
import "../../styles/question-bank.css";
import Alert from "../../components/Alert";

// Langkah 4 Kelola Asesmen: periksa draf formulir satu objek lalu terbitkan.
// Semua data dibaca dari API untuk assessment_type_id objek ini saja. Checklist hanya
// cerminan aturan backend; keputusan akhir tetap pada endpoint publish.
export default function PeriksaTerbitkan({ assessmentType, onOpenStep, onOpenPenilaian }) {
  const [indicators, setIndicators] = useState([]);
  const [configurations, setConfigurations] = useState([]);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [activateTarget, setActivateTarget] = useState(null);
  const [activating, setActivating] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const [indicatorResponse, configurationResponse] = await Promise.all([
        indicatorService.list({ assessment_type: assessmentType.code }),
        questionBankService.listConfigurations({ assessment_type_id: assessmentType.id, per_page: 100 }),
      ]);
      const list = unwrapApiList(configurationResponse.data)
        .filter((item) => Number(item.assessment_type_id ?? assessmentType.id) === Number(assessmentType.id));
      setIndicators(unwrapApiList(indicatorResponse.data));
      setConfigurations(list);

      const latestDraft = list
        .filter((item) => item.status === "DRAFT")
        .sort((left, right) => Number(right.version_number) - Number(left.version_number))[0];
      if (latestDraft) {
        const detail = await questionBankService.getConfiguration(latestDraft.id);
        setDraft(detail.data?.data ?? detail.data ?? null);
      } else {
        setDraft(null);
      }
    } catch (error) {
      setErrorMessage(getQuestionBankErrorMessage(error, "Data formulir belum dapat dimuat."));
    } finally {
      setLoading(false);
    }
  }, [assessmentType.code, assessmentType.id]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  const items = useMemo(() => draft?.items ?? [], [draft]);
  const readiness = useMemo(
    () => evaluatePublicationReadiness({ items, indicators }),
    [items, indicators],
  );
  const grouped = useMemo(() => groupConfigurationItems(items, indicators), [items, indicators]);
  const published = configurations.find((item) => item.status === "PUBLISHED") ?? null;
  const history = [...configurations].sort(
    (left, right) => Number(right.version_number) - Number(left.version_number),
  );
  const scoreCount = items.filter((item) => item.question_version?.response_type === "SCORE").length;

  const publish = async () => {
    if (!draft || !readiness.ready) return;
    setPublishing(true);
    setErrorMessage("");
    setMessage("");
    try {
      await questionBankService.publishConfiguration(draft.id);
      setMessage(
        `Versi ${draft.version_number} diterbitkan untuk ${assessmentType.name}. Penilaian baru objek ini memakai versi ini; asesmen yang sudah berjalan tetap memakai snapshot soalnya sendiri.`,
      );
      await load();
    } catch (error) {
      // Backend adalah penentu akhir: tampilkan alasan penolakan apa adanya.
      setErrorMessage(getQuestionBankErrorMessage(error, "Formulir belum dapat diterbitkan."));
    } finally {
      setPublishing(false);
    }
  };

  const activate = async () => {
    const target = activateTarget;
    if (!target) return;
    setActivating(true);
    setErrorMessage("");
    setMessage("");
    try {
      await questionBankService.activateConfiguration(target.id);
      setMessage(
        `Versi ${target.version_number} kini menjadi formulir yang digunakan untuk ${assessmentType.name}. Berlaku untuk asesmen BARU saja; asesmen yang sudah dibuat tetap memakai snapshot soalnya sendiri.`,
      );
      setActivateTarget(null);
      await load();
    } catch (error) {
      setActivateTarget(null);
      setErrorMessage(getQuestionBankErrorMessage(error, "Formulir belum dapat diaktifkan."));
    } finally {
      setActivating(false);
    }
  };

  if (loading) {
    return <p className="qb-empty qb-empty--compact" role="status">Memuat formulir {assessmentType.name}...</p>;
  }

  return (
    <div className="qb-embedded qb-review">
      {errorMessage && <Alert variant="error">{errorMessage}</Alert>}
      {message && <Alert variant="success" focusOnShow onClose={() => setMessage("")}>{message}</Alert>}

      <section className="qb-panel" aria-label="Status formulir terbit">
        <h2>Formulir yang dipakai Penilaian SDA</h2>
        {published ? (
          <p>
            <span className="qb-status qb-status--published">Aktif · Digunakan</span>
            {" "}Versi {published.version_number} sedang dipakai untuk penilaian baru {assessmentType.name}.
            {" "}
            <button type="button" className="qb-text-button" onClick={onOpenPenilaian}>
              Buka Penilaian {assessmentType.name}
            </button>
          </p>
        ) : (
          <p>
            <span className="qb-status qb-status--draft">Belum terbit</span>
            {" "}Belum ada formulir terbit untuk {assessmentType.name}. Penilaian SDA objek ini menampilkan
            {" "}"formulir belum tersedia" sampai sebuah draf diterbitkan.
          </p>
        )}
      </section>

      {!draft ? (
        <section className="qb-panel">
          <h2>Tidak ada draf untuk diperiksa</h2>
          <p>
            Buat draf baru di langkah Susun Formulir. Draf baru otomatis menyalin versi terbit agar
            {" "}perubahan tidak mengganggu penilaian yang sedang berjalan.
          </p>
          <button type="button" className="qb-text-button" onClick={() => onOpenStep("susun")}>
            Buka Susun Formulir
          </button>
        </section>
      ) : (
        <>
          <section className="qb-panel qb-readiness" aria-labelledby="qb-review-readiness">
            <div className="qb-readiness__heading">
              <h2 id="qb-review-readiness">Draf Versi {draft.version_number} · Pemeriksaan kesiapan</h2>
              <span className={readiness.ready ? "qb-status qb-status--published" : "qb-status qb-status--draft"}>
                {readiness.ready ? "Siap diterbitkan" : "Belum siap"}
              </span>
            </div>
            <p className="qb-config-summary">
              {indicators.length} indikator · total bobot {formatWeight((readiness.totalWeightCents / 100).toFixed(2))}
              {" · "}{items.length} soal ({scoreCount} skor, {items.length - scoreCount} uraian)
            </p>
            <ul aria-label="Checklist kesiapan terbit">
              {readiness.checks.map((check) => (
                <li key={check.key} className={check.passed ? "is-passed" : "is-failed"} data-check={check.key}>
                  {check.passed ? <FiCheckCircle aria-label="Terpenuhi" /> : <FiXCircle aria-label="Belum terpenuhi" />}
                  <div>
                    <strong>{check.label}</strong>
                    <small>{check.detail}</small>
                  </div>
                </li>
              ))}
            </ul>
            <div className="qb-review__actions">
              {!readiness.ready && (
                <>
                  <button type="button" className="qb-text-button" onClick={() => onOpenStep("indikator")}>
                    Perbaiki indikator
                  </button>
                  <button type="button" className="qb-text-button" onClick={() => onOpenStep("susun")}>
                    Perbaiki formulir
                  </button>
                </>
              )}
              <button
                type="button"
                className="qb-publish-button"
                disabled={!readiness.ready || publishing}
                onClick={publish}
                title={readiness.ready ? "Terbitkan versi ini" : "Lengkapi pemeriksaan kesiapan terlebih dahulu"}
              >
                {publishing ? "Menerbitkan..." : `Terbitkan Versi ${draft.version_number}`}
              </button>
            </div>
          </section>

          <section className="qb-panel" aria-label="Pratinjau formulir">
            <h2>Pratinjau formulir (seperti dilihat penilai)</h2>
            {grouped.groups.map((group) => (
              <div className="qb-preview-group" key={group.indicator.id}>
                <h3>
                  {group.indicator.name}
                  <small> · bobot {formatWeight(group.indicator.weight)} · skala {formatScale(group.indicator.scale_min, group.indicator.scale_max)}</small>
                </h3>
                {group.items.length === 0 ? (
                  <p className="qb-empty qb-empty--compact">Belum ada soal.</p>
                ) : (
                  <ol>
                    {group.items.map((item) => (
                      <li key={item.id}>
                        {item.question_version?.prompt ?? "Soal tanpa teks"}
                        <small> ({responseTypeLabel(item.question_version?.response_type)}{item.is_required ? ", wajib" : ""})</small>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ))}
            {grouped.extraTextItems.length > 0 && (
              <div className="qb-preview-group">
                <h3>Pertanyaan tambahan (Uraian)</h3>
                <ol>
                  {grouped.extraTextItems.map((item) => (
                    <li key={item.id}>{item.question_version?.prompt ?? "Soal tanpa teks"}</li>
                  ))}
                </ol>
              </div>
            )}
          </section>
        </>
      )}

      <section className="qb-panel" aria-label="Riwayat versi formulir">
        <h2>Riwayat versi {assessmentType.name}</h2>
        {history.length === 0 ? (
          <p>Belum ada versi formulir.</p>
        ) : (
          <ul className="qb-version-history">
            {history.map((item) => (
              <li key={item.id}>
                Versi {item.version_number}
                {" "}
                <span className={`qb-status qb-status--${String(item.status).toLowerCase()}`}>
                  {{ PUBLISHED: "Aktif (Digunakan)", SUPERSEDED: "Tidak digunakan (Riwayat)" }[item.status] ?? configurationStatusLabel(item.status)}
                </span>
                {item.status === "SUPERSEDED" && (
                  <>
                    {" "}
                    <button type="button" className="qb-text-button" onClick={() => setActivateTarget(item)}>
                      Gunakan versi ini
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="qb-readiness__note">
          Versi lama (Riwayat) tidak dihapus. Asesmen yang sudah dibuat menyimpan snapshot soalnya sendiri,
          {" "}sehingga perubahan draf atau penerbitan versi baru tidak mengubah asesmen tersebut.
        </p>
      </section>

      <ConfirmDialog
        open={activateTarget != null}
        title={`Gunakan Versi ${activateTarget?.version_number} untuk asesmen baru?`}
        tone="primary"
        confirmLabel="Ya, gunakan versi ini"
        busy={activating}
        onConfirm={activate}
        onCancel={() => setActivateTarget(null)}
      >
        <p>
          Versi {published?.version_number ?? "yang sedang digunakan"} akan berstatus Riwayat dan hanya satu
          formulir yang digunakan untuk {assessmentType.name}.
        </p>
        <p>
          Perubahan ini hanya berlaku untuk asesmen yang dibuat setelahnya. Asesmen yang sudah dibuat tidak
          berubah karena memakai snapshot soalnya sendiri.
        </p>
      </ConfirmDialog>
    </div>
  );
}
