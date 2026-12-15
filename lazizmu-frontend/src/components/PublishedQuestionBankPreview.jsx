import { FiArrowUpRight, FiCheckCircle } from "react-icons/fi";
import "../styles/question-bank.css";

export default function PublishedQuestionBankPreview({
  status,
  configuration,
  assessmentTypeName,
  onManage,
  onRetry,
}) {
  return (
    <section className="qb-assessment-preview" aria-labelledby="published-qb-title">
      <div className="qb-assessment-preview__heading">
        <div>
          <p>Question Bank</p>
          <h3 id="published-qb-title">Pertanyaan asesmen</h3>
        </div>
        {status === "ready" && <FiCheckCircle aria-label="Konfigurasi tersedia" />}
      </div>

      {status === "loading" && (
        <p role="status">Memeriksa konfigurasi PUBLISHED untuk {assessmentTypeName}...</p>
      )}
      {status === "unsupported" && (
        <p role="alert">
          Jenis asesmen {assessmentTypeName} belum terdaftar di database, sehingga formulirnya belum tersedia.
          Tidak ada pengalihan ke penilaian legacy.
        </p>
      )}
      {status === "missing" && (
        <div className="qb-assessment-preview__missing">
          <p>Formulir {assessmentTypeName} belum tersedia: belum ada versi yang diterbitkan.</p>
          <span>SDA perlu menyusun dan menerbitkan formulir objek ini sebelum asesmen baru dapat dibuat.</span>
          <button type="button" onClick={onManage}>
            Buka Kelola Asesmen {assessmentTypeName} <FiArrowUpRight aria-hidden="true" />
          </button>
        </div>
      )}
      {status === "error" && (
        <div className="qb-assessment-preview__missing">
          <p>Konfigurasi belum dapat diperiksa.</p>
          <button type="button" onClick={onRetry}>
            Coba periksa lagi
          </button>
          <button type="button" onClick={onManage}>
            Buka Kelola Asesmen {assessmentTypeName} <FiArrowUpRight aria-hidden="true" />
          </button>
        </div>
      )}
      {status === "ready" && (
        <>
          <p>
            Versi {configuration?.version_number} tersedia dengan{" "}
            {configuration?.items?.length ?? 0} pertanyaan. Snapshot dibuat
            saat draft assessment dimulai.
          </p>
          {configuration?.items?.length > 0 && (
            <ol>
              {configuration.items.map((item, index) => (
                <li key={item.id}>
                  <span>{index + 1}</span>
                  <div>
                    <strong>{item.question_version?.prompt ?? "Pertanyaan tidak tersedia"}</strong>
                    <small>
                      {item.question_version?.response_type === "SCORE"
                        ? `Skor ${item.question_version.scale_min}–${item.question_version.scale_max}`
                        : "Uraian"}
                      {item.is_required ? " · Wajib" : " · Opsional"}
                    </small>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
}
