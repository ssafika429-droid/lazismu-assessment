import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Alert from "./Alert";
import usePublishedQuestionBank from "../hooks/usePublishedQuestionBank";
import { findAssessmentObjectByCode, kelolaPathFor } from "../services/assessmentObjects";
import { Icon } from "../pages/sda/kelola/shared";
import "../styles/kelola-asesmen.css";

// Status formulir terbit untuk satu objek di halaman Penilaian SDA. Data diambil dari
// endpoint konfigurasi PUBLISHED untuk assessment_type_id objek ini saja (tanpa fallback
// ke objek lain). onStatus memberi tahu halaman induk status terkini.
export default function FormulirStatusBanner({ assessmentTypeCode, onStatus }) {
  const navigate = useNavigate();
  const object = findAssessmentObjectByCode(assessmentTypeCode);
  const { status, configuration, reload } = usePublishedQuestionBank(assessmentTypeCode);

  useEffect(() => {
    if (onStatus) onStatus(status);
  }, [onStatus, status]);

  if (!object) return null;
  const openKelola = (step) => navigate(kelolaPathFor(assessmentTypeCode, step));

  const date = configuration?.published_at ? new Date(configuration.published_at) : null;
  const publishedOn = date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })
    : null;

  if (status === "loading") {
    return (
      <div className="ka ka-inline">
        <Alert variant="info" aria-label={`Status formulir ${object.name}`}>Memeriksa Formulir Asesmen {object.name}…</Alert>
      </div>
    );
  }

  if (status === "ready") {
    return (
      <div className="ka ka-inline">
        <Alert variant="info" aria-label={`Status formulir ${object.name}`}>
          Memakai <b>Formulir Asesmen {object.name} versi {configuration?.version_number}</b>
          {publishedOn ? ` (terbit ${publishedOn})` : ""}. Asesmen yang sudah dibuat tetap memakai snapshot soalnya sendiri.
          {" "}Perubahan struktur hanya melalui <b>Kelola Asesmen › {object.name}</b>.
          <span className="row" style={{ marginTop: 6 }}>
            <button type="button" className="btn small" onClick={() => openKelola("terbit")}>Kelola formulir</button>
          </span>
        </Alert>
      </div>
    );
  }

  if (status === "missing" || status === "unsupported") {
    return (
      <div className="ka ka-inline">
        <div role="alert" aria-label={`Status formulir ${object.name}`} className="card empty-state">
          <div className="big-icon"><Icon name="form" /></div>
          <h2>Formulir Asesmen {object.name} belum tersedia</h2>
          <p>
            {status === "missing"
              ? <>Formulir {object.name} belum pernah diterbitkan. Penilaian tidak memakai formulir objek lain sebagai pengganti. Susun dan terbitkan dulu di Kelola Asesmen {object.name}.</>
              : <>Jenis asesmen {object.name} belum terdaftar di database. Administrator perlu menjalankan migrasi data jenis asesmen ini terlebih dahulu.</>}
          </p>
          <button type="button" className="btn primary" onClick={() => openKelola(status === "missing" ? "terbit" : undefined)}>
            Buka Kelola Asesmen {object.name} →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="ka ka-inline">
      <Alert variant="warning" aria-label={`Status formulir ${object.name}`}>
        Status formulir {object.name} belum dapat diperiksa.{" "}
        <button type="button" className="btn small" onClick={reload}>Coba lagi</button>
      </Alert>
    </div>
  );
}
