import { useEffect, useState } from "react";
import { getQuestionBankErrorMessage, questionBankService, unwrapApiList } from "../../../services/api";
import { sameScale } from "../../../services/questionBankReadiness";
import { Icon, Note, ReadinessCard } from "./shared";
import { percent } from "./kelolaUtils";

const versionOf = (item) => item.question_version ?? {};

function Picker({ kind, indicator, usedKey, onClose, onAdd, busy }) {
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState([]);
  const [newText, setNewText] = useState("");

  const scaleMin = indicator?.scale_min;
  const scaleMax = indicator?.scale_max;
  useEffect(() => {
    let active = true;
    const used = new Set(usedKey.split(","));
    questionBankService.listQuestions({ response_type: kind, per_page: 100 })
      .then((response) => {
        if (!active) return;
        setOptions(unwrapApiList(response.data).filter((question) => !used.has(String(question.id))
          && (kind === "TEXT" || sameScale(question.latest_version?.scale_min, question.latest_version?.scale_max, scaleMin, scaleMax))));
      })
      .catch(() => { if (active) setOptions([]); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [kind, scaleMin, scaleMax, usedKey]);

  const toggle = (question) => setPicked((current) => (current.includes(question) ? current.filter((item) => item !== question) : [...current, question]));

  return (
    <div className="picker">
      <div className="spread">
        <b>{kind === "SCORE" ? `Pilih dari Bank Soal — ${indicator.name}` : "Pilih pertanyaan uraian dari Bank Soal"}</b>
        <button className="icon-btn" type="button" aria-label="Tutup pemilih" onClick={onClose}><Icon name="x" /></button>
      </div>
      {loading ? <p className="sub" style={{ margin: "8px 0" }}>Memuat pertanyaan…</p> : options.length ? (
        <div className="picker-list" role="list" aria-label="Soal tersedia di Bank Soal">
          {options.map((question) => (
            <label key={question.id} role="listitem">
              <input type="checkbox" checked={picked.includes(question)} onChange={() => toggle(question)} />
              <span>{question.latest_version?.prompt}</span>
            </label>
          ))}
        </div>
      ) : <p className="sub" style={{ margin: "8px 0" }}>{kind === "SCORE" ? "Tidak ada pertanyaan lain dengan skala yang sama dengan poin ini." : "Semua pertanyaan uraian sudah dipakai."}</p>}
      <input type="text" placeholder="…atau tulis pertanyaan baru di sini" aria-label="Pertanyaan baru" value={newText} onChange={(event) => setNewText(event.target.value)} />
      <div className="row" style={{ justifyContent: "flex-end", marginTop: 8 }}>
        <button className="btn small" type="button" onClick={onClose}>Batal</button>
        <button className="btn small primary" type="button" disabled={busy || (!picked.length && !newText.trim())} onClick={() => onAdd(picked, newText.trim())}>Tambahkan</button>
      </div>
      <p className="sub">Pertanyaan baru otomatis ikut tersimpan di Bank Soal{kind === "SCORE" ? ` dengan skala poin ${indicator.name}` : ""}.</p>
    </div>
  );
}

// Langkah 3 — Susun Formulir: bagian tetap A, B, E, F; bagian C berisi kartu per poin;
// bagian D berisi pertanyaan uraian. Semua perubahan langsung tersimpan ke draf di server.
export default function SusunStep({ object, indicators, draft, published, grouped, readiness, reloadDraft, onCreateDraft, onGoto, onPreview, onMessage, onError }) {
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState(null);

  if (!draft) {
    return (
      <div className="card empty-state" role="tabpanel" id="panel-susun" aria-labelledby="tab-susun">
        <div className="big-icon"><Icon name="form" /></div>
        <h2>Belum ada draf Formulir {object.name}</h2>
        <p>{published ? `Draf baru akan menyalin versi ${published.version_number} yang sedang terbit, sehingga penilaian berjalan tidak terganggu.` : "Buat draf pertama, lalu masukkan pertanyaan untuk setiap poin penilaian."}</p>
        <button className="btn primary" type="button" onClick={onCreateDraft}>＋ Buat draf formulir</button>
      </div>
    );
  }

  const items = [...(draft.items ?? [])].sort((left, right) => Number(left.display_order) - Number(right.display_order));
  const usedKey = items.map((item) => String(item.question_id ?? item.question?.id)).join(",");

  const run = async (action, failure) => {
    setBusy(true);
    onError("");
    try {
      await action();
      await reloadDraft();
    } catch (error) {
      onError(getQuestionBankErrorMessage(error, failure));
      await reloadDraft();
    } finally {
      setBusy(false);
    }
  };

  const moveWithin = (list, index, delta) => {
    const target = list[index + delta];
    if (!target) return;
    const order = items.map((item) => item.id);
    const from = order.indexOf(list[index].id);
    const to = order.indexOf(target.id);
    [order[from], order[to]] = [order[to], order[from]];
    void run(() => questionBankService.reorderConfigurationItems(draft.id, order), "Urutan belum tersimpan.");
  };
  const removeItem = (item) => void run(() => questionBankService.removeConfigurationItem(draft.id, item.id), "Pertanyaan belum dapat dikeluarkan.");
  const toggleRequired = (item) => void run(
    () => questionBankService.updateConfigurationItem(draft.id, item.id, { is_required: !item.is_required }),
    "Status wajib belum tersimpan.",
  );

  const addFromPicker = (kind, indicator, picked, newText) => void run(async () => {
    const versions = picked.map((question) => question.latest_version?.id).filter(Boolean);
    if (newText) {
      const response = await questionBankService.createQuestion({
        prompt: newText,
        response_type: kind,
        ...(kind === "SCORE" ? { scale_min: indicator.scale_min, scale_max: indicator.scale_max } : {}),
      });
      const versionId = response.data?.data?.latest_version?.id;
      if (versionId) versions.push(versionId);
    }
    let order = items.length;
    for (const versionId of versions) {
      order += 1;
      await questionBankService.addConfigurationItem(draft.id, {
        question_version_id: versionId,
        indicator_id: kind === "SCORE" ? Number(indicator.id) : null,
        is_required: true,
        display_order: order,
      });
    }
    setPicker(null);
    onMessage(`${versions.length} pertanyaan ditambahkan ke draf ${object.name}.`);
  }, "Pertanyaan belum dapat ditambahkan.");

  const questionRow = (item, index, list, kind) => {
    const version = versionOf(item);
    return (
      <div className="pq" key={item.id} data-q={item.id}>
        <span className="handle" aria-hidden="true">⋮⋮</span>
        <span className="pq-num">{index + 1}.</span>
        <span className="pq-text">{version.prompt ?? "Soal tanpa teks"}</span>
        {kind === "SCORE"
          ? <span className="chip scale">Skala {Number(version.scale_min)}–{Number(version.scale_max)}</span>
          : <span className="chip essay">Uraian</span>}
        <button className={`chip${item.is_required ? " orange" : ""}`} type="button" onClick={() => toggleRequired(item)} aria-label={`${item.is_required ? "Jadikan opsional" : "Jadikan wajib"}: ${version.prompt}`}>
          {item.is_required ? "Wajib" : "Opsional"}
        </button>
        <button className="icon-btn" type="button" aria-label={`Naikkan ${version.prompt}`} disabled={index === 0 || busy} onClick={() => moveWithin(list, index, -1)}><Icon name="up" /></button>
        <button className="icon-btn" type="button" aria-label={`Turunkan ${version.prompt}`} disabled={index === list.length - 1 || busy} onClick={() => moveWithin(list, index, 1)}><Icon name="down" /></button>
        <button className="icon-btn del" type="button" aria-label={`Keluarkan ${version.prompt}`} disabled={busy} onClick={() => removeItem(item)}><Icon name="x" /></button>
      </div>
    );
  };

  const isPicking = (scope, id) => picker?.scope === scope && String(picker.id) === String(id);

  return (
    <div role="tabpanel" id="panel-susun" aria-labelledby="tab-susun">
      <div className="grid-2">
        <div className={busy ? "busy" : undefined}>
          <div className="card">
            <div className="spread"><div><h2>Bagian tetap formulir</h2><p className="sub">Selalu ada di setiap formulir. Tidak perlu diatur.</p></div><span className="chip">Otomatis</span></div>
            <div style={{ marginTop: 10 }}>
              <div className="fixed-sec"><span><b>A.</b> Data {object.subject}</span><span>diambil dari Data Karyawan</span></div>
              <div className="fixed-sec"><span><b>B.</b> Data Absensi &amp; Kedisiplinan</span><span>persentase dihitung otomatis</span></div>
            </div>
          </div>

          <div className="card gf-section" style={{ marginTop: 14 }}>
            <div className="spread">
              <div><h2>C. Penilaian Keaktifan &amp; Kompetensi</h2><p className="sub">Masukkan pertanyaan berskala untuk setiap poin. Menambah atau mengurangi pertanyaan <b>tidak mengubah bobot poin</b>.</p></div>
              <button className="btn small" type="button" onClick={() => onGoto("indikator")}>Atur bobot →</button>
            </div>
            <div style={{ marginTop: 12 }}>
              {grouped.groups.length === 0 && <div className="empty">Belum ada poin penilaian. Tambahkan di langkah 1.</div>}
              {grouped.groups.map((group) => (
                <div className="point-card" key={group.indicator.id} data-point={group.indicator.id} role="region" aria-label={`Poin ${group.indicator.name}`}>
                  <div className="pc-head">
                    <label title="Semua poin aktif wajib dipakai (aturan backend)"><input type="checkbox" checked readOnly aria-readonly="true" onClick={(event) => event.preventDefault()} aria-label={`${group.indicator.name} dipakai`} /> {group.indicator.name}</label>
                    <div className="row" style={{ gap: 6 }}>
                      <span className="chip orange">Bobot {percent(group.indicator.weight)}</span>
                      <span className="chip">{group.items.length} pertanyaan</span>
                    </div>
                  </div>
                  <div className="pc-body">
                    {group.items.length ? group.items.map((item, index) => questionRow(item, index, group.items, "SCORE"))
                      : <div className="empty">Belum ada pertanyaan di poin ini.</div>}
                    {isPicking("point", group.indicator.id) ? (
                      <Picker kind="SCORE" indicator={group.indicator} usedKey={usedKey} busy={busy}
                        onClose={() => setPicker(null)} onAdd={(picked, text) => addFromPicker("SCORE", group.indicator, picked, text)} />
                    ) : (
                      <button className="btn ghost small" type="button" style={{ marginTop: 6 }} onClick={() => setPicker({ scope: "point", id: group.indicator.id })}>＋ Tambah pertanyaan</button>
                    )}
                  </div>
                </div>
              ))}
              {grouped.unlinkedItems.length > 0 && (
                <Note kind="warn" style={{ marginTop: 12 }}>
                  {grouped.unlinkedItems.length} pertanyaan belum terhubung ke poin aktif {object.name}:{" "}
                  {grouped.unlinkedItems.map((item) => versionOf(item).prompt).join("; ")}.
                  <span className="row" style={{ marginTop: 6 }}>
                    {grouped.unlinkedItems.map((item) => (
                      <button key={item.id} className="btn small danger" type="button" onClick={() => removeItem(item)}>Keluarkan “{String(versionOf(item).prompt ?? "").slice(0, 30)}”</button>
                    ))}
                  </span>
                </Note>
              )}
            </div>
          </div>

          <div className="card gf-section essay" style={{ marginTop: 14 }}>
            <div className="spread">
              <div><h2>D. Uraian Hasil Wawancara</h2><p className="sub">Pertanyaan uraian bisa ditambah, dikeluarkan, dan diurutkan.</p></div>
              <button className="btn primary small" type="button" disabled title="Kelompok uraian lebih dari satu belum didukung database">＋ Tambah kelompok uraian</button>
            </div>
            <div style={{ marginTop: 12 }}>
              <div className="point-card" style={{ borderLeftColor: "#a855f7" }} role="region" aria-label="Pertanyaan tambahan (Uraian)">
                <div className="pc-head">
                  <div style={{ flex: 1, minWidth: 200, fontWeight: 800 }}>Pertanyaan tambahan</div>
                  <span className="chip">{grouped.extraTextItems.length} pertanyaan</span>
                </div>
                <div className="pc-body">
                  {grouped.extraTextItems.length ? grouped.extraTextItems.map((item, index) => questionRow(item, index, grouped.extraTextItems, "TEXT"))
                    : <div className="empty">Kelompok ini belum berisi pertanyaan.</div>}
                  {isPicking("group", "text") ? (
                    <Picker kind="TEXT" indicator={null} usedKey={usedKey} busy={busy}
                      onClose={() => setPicker(null)} onAdd={(picked, text) => addFromPicker("TEXT", null, picked, text)} />
                  ) : (
                    <button className="btn ghost small" type="button" style={{ marginTop: 6 }} onClick={() => setPicker({ scope: "group", id: "text" })}>＋ Tambah pertanyaan uraian</button>
                  )}
                </div>
              </div>
              <p className="sub">Database baru mendukung satu kelompok uraian per formulir.</p>
            </div>
          </div>

          <div className="card" style={{ marginTop: 14 }}>
            <div className="fixed-sec"><span><b>E.</b> Dokumen Pendukung</span><span>PDF/JPG/PNG/DOCX/XLSX, maks. 5 MB, 10 file</span></div>
            <div className="fixed-sec"><span><b>F.</b> Rekomendasi &amp; Kesimpulan SDA</span><span>isian teks bebas</span></div>
          </div>
        </div>

        <aside className="card sticky" id="susun-side" aria-label="Kesiapan formulir">
          <ReadinessCard readiness={readiness} indicators={indicators} />
          <p className="sub" style={{ marginTop: 10 }}>
            {grouped.groups.length} poin · {items.filter((item) => versionOf(item).response_type === "SCORE").length} pertanyaan berskala · {grouped.extraTextItems.length} pertanyaan uraian
          </p>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn primary" type="button" style={{ flex: 1 }} onClick={() => onGoto("terbit")}>Periksa &amp; terbitkan →</button>
          </div>
          <button className="btn ghost small" type="button" style={{ marginTop: 6 }} onClick={onPreview}>👁 Pratinjau formulir final</button>
          <p className="sub">Draf versi {draft.version_number} tersimpan otomatis di server setiap ada perubahan.</p>
        </aside>
      </div>
    </div>
  );
}
