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
import "../styles/questionnaire.css";

const AssessmentQuestionnairePanel = forwardRef(function AssessmentQuestionnairePanel(
  {
    assessmentId,
    status,
    readOnly = false,
    onModeChange,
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
  };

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
    const unansweredRequired = requiredQuestions.some((question) => {
      const value = currentAnswers[String(question.snapshot_id)];
      const answer = question.response_type === "SCORE"
        ? value?.score
        : value?.text;
      return answer == null || String(answer).trim() === "";
    });

    if (validateRequired && unansweredRequired) {
      const message = "Lengkapi semua pertanyaan wajib sebelum mengirim asesmen.";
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

    if (validateRequired && answerPayload.length === 0 && unansweredRequired) {
      const message = "Lengkapi semua pertanyaan wajib sebelum mengirim asesmen.";
      setErrorMessage(message);
      throw new Error(message);
    }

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
      {errorMessage && <p className="assessment-questionnaire__error" role="alert">{errorMessage}</p>}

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
                    className="assessment-questionnaire__item"
                    key={question.snapshot_id}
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
