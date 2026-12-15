import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  assessmentService,
  getQuestionBankErrorMessage,
} from "../services/api";
import {
  buildUnansweredMessage,
  findUnansweredRequired,
} from "../services/questionnaireValidation";
import PenilaianSections from "./PenilaianSections";
import "../styles/questionnaire.css";
import Alert from "./Alert";

const AssessmentQuestionnairePanel = forwardRef(function AssessmentQuestionnairePanel(
  {
    assessmentId,
    status,
    readOnly = false,
    onModeChange,
    layout = "default",
  },
  ref,
) {
  const [questionnaire, setQuestionnaire] = useState(null);
  const [answers, setAnswers] = useState({});
  const [dirtyIds, setDirtyIds] = useState(() => new Set());
  const [revisionReason, setRevisionReason] = useState("");
  const [isLoading, setIsLoading] = useState(Boolean(assessmentId));
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  // Pertanyaan wajib yang belum dijawab setelah validasi; dipakai untuk tautan dan penanda merah.
  const [unansweredItems, setUnansweredItems] = useState([]);
  const [savedMessage, setSavedMessage] = useState("");

  const questionnaireRef = useRef(null);
  const answersRef = useRef({});
  const dirtyIdsRef = useRef(new Set());
  const revisionReasonRef = useRef("");
  const modeChangeRef = useRef(onModeChange);
  const requestSequenceRef = useRef(0);

  useEffect(() => {
    modeChangeRef.current = onModeChange;
  }, [onModeChange]);

  const loadQuestionnaire = useCallback(async (targetAssessmentId = assessmentId) => {
    if (!targetAssessmentId) {
      throw new Error("ID asesmen tidak tersedia.");
    }

    const requestSequence = ++requestSequenceRef.current;
    setIsLoading(true);
    setErrorMessage("");

    try {
      const response = await assessmentService.getQuestionnaire(targetAssessmentId);
      const loadedQuestionnaire = response.data?.data?.questionnaire;

      if (
        !loadedQuestionnaire ||
        !Array.isArray(loadedQuestionnaire.questions) ||
        !Array.isArray(loadedQuestionnaire.items)
      ) {
        throw new Error("Bentuk data questionnaire dari server tidak sesuai kontrak.");
      }

      if (requestSequence === requestSequenceRef.current) {
        const initialAnswers = Object.fromEntries(
          loadedQuestionnaire.questions.map((question) => [
            String(question.snapshot_id),
            question.answer
              ? { ...question.answer }
              : question.response_type === "SCORE"
                ? { score: "" }
                : { text: "" },
          ]),
        );

        questionnaireRef.current = loadedQuestionnaire;
        answersRef.current = initialAnswers;
        dirtyIdsRef.current = new Set();
        setQuestionnaire(loadedQuestionnaire);
        setAnswers(initialAnswers);
        setDirtyIds(new Set());
        setSavedMessage("");
        modeChangeRef.current?.(loadedQuestionnaire.mode);
      }

      return loadedQuestionnaire;
    } catch (error) {
      if (requestSequence === requestSequenceRef.current) {
        setErrorMessage(
          error?.response
            ? getQuestionBankErrorMessage(error, "Gagal memuat snapshot pertanyaan asesmen.")
            : error?.message || "Gagal memuat snapshot pertanyaan asesmen.",
        );
      }

      throw error;
    } finally {
      if (requestSequence === requestSequenceRef.current) {
        setIsLoading(false);
      }
    }
  }, [assessmentId]);

  useEffect(() => {
    if (!assessmentId) {
      questionnaireRef.current = null;
      answersRef.current = {};
      dirtyIdsRef.current = new Set();
      setQuestionnaire(null);
      setAnswers({});
      setDirtyIds(new Set());
      setIsLoading(false);
      return;
    }

    loadQuestionnaire(assessmentId).catch(() => {});
  }, [assessmentId, loadQuestionnaire]);

  const updateAnswer = (snapshotId, responseType, value) => {
    const key = String(snapshotId);
    const nextAnswers = {
      ...answersRef.current,
      [key]: responseType === "SCORE" ? { score: value } : { text: value },
    };
    const nextDirtyIds = new Set(dirtyIdsRef.current);
    nextDirtyIds.add(key);
    answersRef.current = nextAnswers;
    dirtyIdsRef.current = nextDirtyIds;
    setAnswers(nextAnswers);
    setDirtyIds(nextDirtyIds);
    setSavedMessage("");
    setErrorMessage("");
    setUnansweredItems((items) => items.filter((item) => String(item.id) !== String(key)));
  };

  const invalidIds = new Set(unansweredItems.map((item) => String(item.id)));
  const focusQuestion = (id) => {
    const target = document.querySelector(`[data-question-id="${id}"]`);
    if (!target) return;
    target.scrollIntoView?.({ block: "center", behavior: "smooth" });
    target.querySelector("input, textarea, button")?.focus?.({ preventScroll: true });
  };
  const unansweredAlertItems = unansweredItems.map((item) => ({ label: item.label, onClick: () => focusQuestion(item.id) }));

  const saveAnswers = useCallback(async ({ validateRequired = false } = {}) => {
    let currentQuestionnaire = questionnaireRef.current;

    if (!currentQuestionnaire) {
      currentQuestionnaire = await loadQuestionnaire(assessmentId);
    }

    if (currentQuestionnaire.mode !== "QUESTION_BANK") {
      return { mode: currentQuestionnaire.mode };
    }

    const currentAnswers = answersRef.current;
    const requiredQuestions = currentQuestionnaire.questions.filter(
      (question) => question.required,
    );
    const unansweredList = findUnansweredRequired(requiredQuestions, currentAnswers);
    const unansweredRequired = unansweredList.length > 0;

    if (!unansweredRequired) setUnansweredItems([]);
    if (validateRequired && unansweredRequired) {
      const message = buildUnansweredMessage(unansweredList);
      setUnansweredItems(unansweredList.map((question) => ({
        id: question.snapshot_id,
        label: String(question.prompt ?? "").trim() || `Pertanyaan #${question.snapshot_id}`,
      })));
      setErrorMessage(message);
      throw new Error(message);
    }

    const invalidScore = currentQuestionnaire.questions.some((question) => {
      if (question.response_type !== "SCORE") return false;
      const score = currentAnswers[String(question.snapshot_id)]?.score;
      if (score == null || String(score).trim() === "") return false;
      const numericScore = Number(score);
      return (
        !Number.isFinite(numericScore) ||
        numericScore < Number(question.scale?.min) ||
        numericScore > Number(question.scale?.max)
      );
    });

    if (invalidScore) {
      const message = "Nilai harus berada dalam rentang skala pertanyaan.";
      setErrorMessage(message);
      throw new Error(message);
    }

    const dirtySnapshotIds = [...dirtyIdsRef.current];
    if (dirtySnapshotIds.length === 0) {
      return { mode: currentQuestionnaire.mode, saved: false };
    }

    if (status === "PERLU_REVISI" && !revisionReasonRef.current.trim()) {
      const message = "Alasan revisi wajib diisi saat memperbaiki asesmen.";
      setErrorMessage(message);
      throw new Error(message);
    }

    const questionById = new Map(
      currentQuestionnaire.questions.map((question) => [
        String(question.snapshot_id),
        question,
      ]),
    );
    const answerPayload = dirtySnapshotIds.map((snapshotId) => {
      const question = questionById.get(snapshotId);
      const value = currentAnswers[snapshotId];

      return question.response_type === "SCORE"
        ? {
            snapshot_id: question.snapshot_id,
            score: value?.score === "" ? null : value?.score ?? null,
          }
        : {
            snapshot_id: question.snapshot_id,
            text: value?.text === "" ? null : value?.text ?? null,
          };
    });

    setIsSaving(true);
    setErrorMessage("");

    try {
      await assessmentService.saveQuestionAnswers(assessmentId, {
        answers: answerPayload,
        ...(status === "PERLU_REVISI"
          ? { revision_reason: revisionReasonRef.current.trim() }
          : {}),
      });
      await loadQuestionnaire(assessmentId);
      setSavedMessage("Jawaban berhasil disimpan.");

      return { mode: currentQuestionnaire.mode, saved: true };
    } catch (error) {
      if (error?.response) {
        setErrorMessage(
          getQuestionBankErrorMessage(error, "Jawaban belum berhasil disimpan."),
        );
      }
      throw error;
    } finally {
      setIsSaving(false);
    }
  }, [assessmentId, loadQuestionnaire, status]);

  useImperativeHandle(ref, () => ({
    load: loadQuestionnaire,
    getMode: () => questionnaireRef.current?.mode ?? null,
    saveAnswers,
  }), [loadQuestionnaire, saveAnswers]);

  const canEdit =
    !readOnly && ["DRAFT", "PERLU_REVISI"].includes(status);
  const questions = questionnaire?.questions ?? [];

  if (layout === "mockup") {
    // Tampilan Penilaian SDA (mockup): bagian C per poin dan bagian D uraian, dari snapshot.
    const pointMap = new Map();
    questions.filter((question) => question.response_type === "SCORE").forEach((question) => {
      const key = question.indicator ? `ind-${question.indicator.id}` : "none";
      if (!pointMap.has(key)) {
        pointMap.set(key, {
          key,
          name: question.indicator?.name ?? "Tanpa poin",
          weight: question.indicator?.weight ?? null,
          questions: [],
        });
      }
      pointMap.get(key).questions.push({
        id: question.snapshot_id,
        prompt: question.prompt,
        required: Boolean(question.required),
        min: question.scale?.min,
        max: question.scale?.max,
        value: answers[String(question.snapshot_id)]?.score ?? "",
      });
    });
    const essays = questions.filter((question) => question.response_type !== "SCORE").map((question) => ({
      id: question.snapshot_id,
      prompt: question.prompt,
      required: Boolean(question.required),
      value: answers[String(question.snapshot_id)]?.text ?? "",
    }));

    // Galat validasi/simpan tidak lagi menyembunyikan seluruh pertanyaan; hanya
    // saat memuat atau bila snapshot memang belum ada yang menggantikan tampilan.
    if (isLoading || !questionnaire || questionnaire.mode !== "QUESTION_BANK") {
      return (
        <section className="card form-sec" id="pn-sec-c">
          {isLoading && <p className="sub" role="status">Memuat snapshot pertanyaan...</p>}
          {errorMessage && <Alert variant="error" items={unansweredAlertItems}>{errorMessage}</Alert>}
          {!isLoading && questionnaire?.mode === "LEGACY" && (
            <p className="sub">Asesmen ini dibuat sebelum formulir terbit dipakai. Penilaian mengikuti alur lama di bawah.</p>
          )}
        </section>
      );
    }

    return (
      <>
      {errorMessage && (
        <Alert variant="error" items={unansweredAlertItems}>{errorMessage}</Alert>
      )}
      <PenilaianSections
        invalidIds={invalidIds}
        prefix="pn"
        points={[...pointMap.values()]}
        essays={essays}
        disabled={!canEdit || isSaving}
        onScore={(id, value) => updateAnswer(id, "SCORE", value)}
        onText={(id, value) => updateAnswer(id, "TEXT", value)}
        footer={(
          <>
            {canEdit && status === "PERLU_REVISI" && (
              <div style={{ marginTop: 12 }}>
                <label className="f" htmlFor="questionnaire-revision-reason">Alasan revisi</label>
                <textarea
                  id="questionnaire-revision-reason"
                  rows={2}
                  value={revisionReason}
                  onChange={(event) => {
                    revisionReasonRef.current = event.target.value;
                    setRevisionReason(event.target.value);
                  }}
                />
              </div>
            )}
            {canEdit && (
              <div className="spread" style={{ marginTop: 12 }}>
                <span className="sub" role="status" style={{ margin: 0 }}>
                  {dirtyIds.size > 0 ? "Ada jawaban yang belum disimpan." : savedMessage}
                </span>
                <button
                  type="button"
                  className="btn small"
                  disabled={isSaving || isLoading || dirtyIds.size === 0}
                  onClick={() => saveAnswers().catch(() => {})}
                >
                  {isSaving ? "Menyimpan..." : "Simpan jawaban"}
                </button>
              </div>
            )}
          </>
        )}
      />
      </>
    );
  }

  return (
    <section className="assessment-questionnaire" aria-labelledby="questionnaire-title">
      <header className="assessment-questionnaire__header">
        <div>
          <p className="assessment-questionnaire__eyebrow">Snapshot asesmen</p>
          <h3 id="questionnaire-title">Pertanyaan dan jawaban</h3>
          <p>
            Pertanyaan ini tersimpan sebagai salinan tetap untuk asesmen ini.
          </p>
        </div>
        {questionnaire?.mode === "QUESTION_BANK" && (
          <span className="assessment-questionnaire__count">
            {questions.length} pertanyaan
          </span>
        )}
      </header>

      {isLoading && <p className="assessment-questionnaire__status" role="status">Memuat snapshot pertanyaan...</p>}
      {errorMessage && <Alert variant="error" items={unansweredAlertItems}>{errorMessage}</Alert>}

      {!isLoading && questionnaire?.mode === "LEGACY" && (
        <p className="assessment-questionnaire__legacy">
          Asesmen ini dibuat sebelum cutover Question Bank. Data penilaian tetap
          mengikuti alur legacy.
        </p>
      )}

      {!isLoading && questionnaire?.mode === "QUESTION_BANK" && (
        <>
          {questions.length === 0 ? (
            <p className="assessment-questionnaire__legacy">
              Snapshot asesmen ini belum memiliki pertanyaan.
            </p>
          ) : (
            <div className="assessment-questionnaire__list">
              {questions.map((question, index) => {
                const answer = answers[String(question.snapshot_id)] ?? {};
                const fieldId = `snapshot-answer-${question.snapshot_id}`;

                return (
                  <article
                    className={invalidIds.has(String(question.snapshot_id)) ? "assessment-questionnaire__item is-invalid" : "assessment-questionnaire__item"}
                    key={question.snapshot_id}
                    data-question-id={question.snapshot_id}
                  >
                    <div className="assessment-questionnaire__item-heading">
                      <span className="assessment-questionnaire__number">
                        {question.order ?? index + 1}
                      </span>
                      <div>
                        <p>{question.prompt}</p>
                        <div className="assessment-questionnaire__meta">
                          <span>{question.response_type === "SCORE" ? "Skor" : "Uraian"}</span>
                          {question.required && <span>Wajib dijawab</span>}
                          {question.indicator && <span>{question.indicator.name}</span>}
                        </div>
                      </div>
                    </div>

                    {question.response_type === "SCORE" ? (
                      <div className="assessment-questionnaire__answer">
                        <label htmlFor={fieldId}>
                          Nilai ({question.scale?.min}–{question.scale?.max})
                        </label>
                        <input
                          id={fieldId}
                          aria-invalid={invalidIds.has(String(question.snapshot_id)) || undefined}
                          type="number"
                          min={question.scale?.min}
                          max={question.scale?.max}
                          step="0.01"
                          value={answer.score ?? ""}
                          disabled={!canEdit || isSaving}
                          required={Boolean(question.required)}
                          onChange={(event) =>
                            updateAnswer(question.snapshot_id, "SCORE", event.target.value)
                          }
                        />
                      </div>
                    ) : (
                      <div className="assessment-questionnaire__answer">
                        <label htmlFor={fieldId}>Jawaban uraian</label>
                        <textarea
                          id={fieldId}
                          aria-invalid={invalidIds.has(String(question.snapshot_id)) || undefined}
                          rows={3}
                          maxLength={65535}
                          value={answer.text ?? ""}
                          disabled={!canEdit || isSaving}
                          required={Boolean(question.required)}
                          onChange={(event) =>
                            updateAnswer(question.snapshot_id, "TEXT", event.target.value)
                          }
                        />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {canEdit && status === "PERLU_REVISI" && (
            <div className="assessment-questionnaire__revision">
              <label htmlFor="questionnaire-revision-reason">Alasan revisi</label>
              <textarea
                id="questionnaire-revision-reason"
                rows={2}
                value={revisionReason}
                onChange={(event) => {
                  revisionReasonRef.current = event.target.value;
                  setRevisionReason(event.target.value);
                }}
              />
            </div>
          )}

          {canEdit && (
            <div className="assessment-questionnaire__actions">
              <span role="status">
                {dirtyIds.size > 0 ? "Ada jawaban yang belum disimpan." : savedMessage}
              </span>
              <button
                type="button"
                disabled={isSaving || isLoading || dirtyIds.size === 0}
                onClick={() => saveAnswers().catch(() => {})}
              >
                {isSaving ? "Menyimpan..." : "Simpan jawaban"}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
});

export default AssessmentQuestionnairePanel;
