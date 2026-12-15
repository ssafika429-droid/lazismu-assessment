import { useCallback, useEffect, useMemo, useState } from "react";
import { getQuestionBankErrorMessage, questionBankService, unwrapApiList } from "../../../services/api";
import { Icon, Note } from "./shared";

const SCALE_MIN = [0, 1];
const SCALE_MAX = [3, 4, 5, 10];

const emptyDraft = (indicators) => ({ prompt: "", kind: "SCORE", indicatorId: indicators[0]?.id ?? "", min: 1, max: 5, required: true, addToDraft: true });

// Langkah 2 — Bank Soal. Daftar, filter, editor pertanyaan (berskala / uraian).
// Batas database: tabel soal dipakai bersama keempat objek. Kelompok "poin" diambil dari
// susunan draf objek ini; pertanyaan uraian hanya punya satu kelompok (Pertanyaan tambahan).
export default function BankStep({ object, indicators, draft, reloadDraft, onMessage, onError }) {
  const [questions, setQuestions] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [group, setGroup] = useState("");
  const [usage, setUsage] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(() => emptyDraft(indicators));
  const [confirmArchiveId, setConfirmArchiveId] = useState(null);

  const draftItems = useMemo(() => draft?.items ?? [], [draft]);
  const draftItemOf = useCallback(
    (question) => draftItems.find((item) => String(item.question_id ?? item.question?.id) === String(question.id)),
    [draftItems],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await questionBankService.listQuestions({ per_page: 100, page });
      setQuestions(unwrapApiList(response.data));
      setMeta(response.data?.meta ?? null);
    } catch (error) {
      onError(getQuestionBankErrorMessage(error, "Bank Soal belum dapat dimuat."));
    } finally {
      setLoading(false);
    }
  }, [onError, page]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) load(); });
    return () => { active = false; };
  }, [load]);

  const groupKey = useCallback((question) => {
    if (question.latest_version?.response_type === "TEXT") return "text";
    const item = draftItemOf(question);
    return item?.indicator_id ? `ind:${item.indicator_id}` : "ind:none";
  }, [draftItemOf]);
  const groupLabel = (key) => {
    if (key === "text") return "Pertanyaan tambahan (Uraian)";
    if (key === "ind:none") return `Belum masuk poin ${object.name}`;
    return indicators.find((indicator) => `ind:${indicator.id}` === key)?.name ?? "Poin lain";
  };
  const usedHere = (question) => (question.usage ?? []).some((entry) => entry.assessment_type?.code === object.code) || Boolean(draftItemOf(question));

  const filtered = questions.filter((question) => {
    const version = question.latest_version ?? {};
    return (!search || String(version.prompt ?? "").toLowerCase().includes(search.trim().toLowerCase()))
      && (!kind || version.response_type === kind)
      && (!group || groupKey(question) === group)
      && (!usage || (usage === "used") === usedHere(question));
  });
  const keys = [...new Set(filtered.map(groupKey))].sort((left, right) => {
    const order = (key) => (key === "text" ? 999 : key === "ind:none" ? 998 : indicators.findIndex((indicator) => `ind:${indicator.id}` === key));
    return order(left) - order(right);
  });

  const startNew = () => { setEditingId(null); setForm(emptyDraft(indicators)); };
  const startEdit = (question) => {
    const version = question.latest_version ?? {};
    const item = draftItemOf(question);
    setEditingId(question.id);
    setForm({
      prompt: version.prompt ?? "",
      kind: version.response_type ?? "SCORE",
      indicatorId: item?.indicator_id ?? indicators[0]?.id ?? "",
      min: Number(version.scale_min ?? 1),
      max: Number(version.scale_max ?? 5),
      required: item ? Boolean(item.is_required) : true,
      addToDraft: Boolean(item) || !question.id,
    });
  };
  const editing = questions.find((question) => question.id === editingId) ?? null;

  const run = async (action, failure) => {
    setBusy(true);
    onError("");
    try {
      await action();
    } catch (error) {
      onError(getQuestionBankErrorMessage(error, failure));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const prompt = form.prompt.trim();
    if (!prompt) { onError("Teks pertanyaan belum diisi."); return; }
    if (form.kind === "SCORE" && !indicators.length) { onError("Tambahkan poin penilaian dulu di langkah 1."); return; }
    const versionPayload = {
      prompt,
      response_type: form.kind,
      ...(form.kind === "SCORE" ? { scale_min: form.min, scale_max: form.max } : {}),
    };
    const indicatorId = form.kind === "SCORE" ? Number(form.indicatorId) : null;
    void run(async () => {
      if (editing) {
        const response = await questionBankService.createVersion(editing.id, versionPayload);
        const version = response.data?.data;
        const item = draftItemOf(editing);
        if (item && draft) {
          await questionBankService.updateConfigurationItem(draft.id, item.id, {
            ...(version?.id ? { question_version_id: version.id } : {}),
            indicator_id: indicatorId,
            is_required: form.required,
          });
        }
        onMessage(`Pertanyaan diperbarui (revisi baru).${item ? ` Draf ${object.name} ikut memakai revisi ini.` : ""}`);
      } else {
        const response = await questionBankService.createQuestion(versionPayload);
        const created = response.data?.data;
        if (form.addToDraft && draft && created?.latest_version?.id) {
          await questionBankService.addConfigurationItem(draft.id, {
            question_version_id: created.latest_version.id,
            indicator_id: indicatorId,
            is_required: form.required,
            display_order: draftItems.length + 1,
          });
        }
        onMessage(form.addToDraft && draft ? `Pertanyaan ditambahkan ke Bank Soal dan draf ${object.name}.` : "Pertanyaan ditambahkan ke Bank Soal.");
        startNew();
      }
      await Promise.all([load(), reloadDraft()]);
    }, "Pertanyaan belum tersimpan.");
  };

  const archive = (question) => void run(async () => {
    const item = draftItemOf(question);
    if (item && draft) await questionBankService.removeConfigurationItem(draft.id, item.id);
    await questionBankService.archiveQuestion(question.id);
    setConfirmArchiveId(null);
    if (editingId === question.id) startNew();
    onMessage(`Pertanyaan diarsipkan${item ? ` dan dilepas dari draf ${object.name}` : ""}. Formulir yang sudah terbit tidak berubah.`);
    await Promise.all([load(), reloadDraft()]);
  }, "Pertanyaan belum dapat diarsipkan.");

  const scaleNumbers = Array.from({ length: Math.max(0, form.max - form.min + 1) }, (_, index) => form.min + index);
  const pages = meta?.last_page ?? 1;

  return (
    <div role="tabpanel" id="panel-bank" aria-labelledby="tab-bank">
      <Note kind="warn" style={{ marginBottom: 14 }}>
        Database belum memisahkan Bank Soal per objek: pertanyaan dipakai bersama keempat objek. Yang dipakai {object.name} hanya
        pertanyaan yang masuk ke susunan formulirnya; label “Dipakai juga di …” menunjukkan objek lain yang memakainya.
      </Note>
      <div className="grid-2">
        <div className={`card${busy ? " busy" : ""}`}>
          <div className="spread" style={{ marginBottom: 10 }}>
            <div><h2>Bank Soal {object.name}</h2><p className="sub">Filter, ubah, atau arsipkan pertanyaan.</p></div>
            <button className="btn primary small" type="button" onClick={startNew}>＋ Pertanyaan baru</button>
          </div>
          <div className="filters">
            <div><label className="f" htmlFor="bank-search">Cari pertanyaan</label><input id="bank-search" type="text" placeholder="Ketik kata kunci…" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
            <div><label className="f" htmlFor="bank-type">Jenis pertanyaan</label>
              <select id="bank-type" value={kind} onChange={(event) => setKind(event.target.value)}>
                <option value="">Semua jenis</option><option value="SCORE">Penilaian berskala</option><option value="TEXT">Uraian</option>
              </select></div>
            <div><label className="f" htmlFor="bank-group">Kelompok</label>
              <select id="bank-group" value={group} onChange={(event) => setGroup(event.target.value)}>
                <option value="">Semua kelompok</option>
                <optgroup label="Poin penilaian">
                  {indicators.map((indicator) => <option key={indicator.id} value={`ind:${indicator.id}`}>{indicator.name}</option>)}
                  <option value="ind:none">Belum masuk poin</option>
                </optgroup>
                <optgroup label="Uraian"><option value="text">Pertanyaan tambahan (Uraian)</option></optgroup>
              </select></div>
            <div><label className="f" htmlFor="bank-usage">Pemakaian</label>
              <select id="bank-usage" value={usage} onChange={(event) => setUsage(event.target.value)}>
                <option value="">Semua</option><option value="used">Ada di formulir {object.name}</option><option value="unused">Belum dipakai {object.name}</option>
              </select></div>
          </div>
          <span className="sub" id="bank-count">{loading ? "Memuat pertanyaan…" : `${filtered.length} dari ${questions.length} pertanyaan`}</span>
          <div id="bank-list">
            {!loading && keys.length === 0 && <div className="empty" style={{ marginTop: 10 }}>Tidak ada pertanyaan yang cocok dengan filter.</div>}
            {keys.map((key) => (
              <div key={key}>
                <div className="q-group-title">
                  {groupLabel(key)}{" "}
                  <span className={`chip ${key === "text" ? "essay" : key === "ind:none" ? "bad" : "scale"}`}>
                    {key === "text" ? "Uraian" : key === "ind:none" ? "Pilih poin" : "Poin penilaian"}
                  </span>
                </div>
                {filtered.filter((question) => groupKey(question) === key).map((question) => {
                  const version = question.latest_version ?? {};
                  const item = draftItemOf(question);
                  const others = (question.usage ?? []).filter((entry) => entry.assessment_type?.code !== object.code);
                  return (
                    <div className={`q${editingId === question.id ? " selected" : ""}${key === "ind:none" ? " q-unassigned" : ""}`} key={question.id} data-id={question.id}>
                      <div className="q-body">
                        <div className="q-text">{version.prompt ?? "Revisi soal tidak tersedia."}</div>
                        <div className="q-meta">
                          {version.response_type === "SCORE"
                            ? <span className="chip scale">Skala {Number(version.scale_min)}–{Number(version.scale_max)}</span>
                            : <span className="chip essay">Uraian</span>}
                          <span>{item ? (item.is_required ? "Wajib diisi" : "Opsional") : "—"}</span>
                          <span>· {usedHere(question) ? `ada di formulir ${object.name}` : "belum dipakai"}</span>
                          {others.length > 0 && <span className="chip">Dipakai juga di {[...new Set(others.map((entry) => entry.assessment_type?.name))].join(", ")}</span>}
                        </div>
                        {confirmArchiveId === question.id && (
                          <Note kind="warn" style={{ marginTop: 8 }}>
                            Arsipkan pertanyaan ini? {item ? `Pertanyaan juga dilepas dari draf ${object.name}. ` : ""}Formulir yang sudah terbit <b>tidak berubah</b>.
                            <span className="row" style={{ marginTop: 6 }}>
                              <button className="btn small danger" type="button" onClick={() => archive(question)}>Ya, arsipkan</button>
                              <button className="btn small" type="button" onClick={() => setConfirmArchiveId(null)}>Batal</button>
                            </span>
                          </Note>
                        )}
                      </div>
                      <div className="q-actions">
                        <button className="icon-btn" type="button" aria-label={`Ubah pertanyaan ${question.id}`} onClick={() => startEdit(question)}><Icon name="edit" /></button>
                        <button className="icon-btn del" type="button" aria-label={`Arsipkan pertanyaan ${question.id}`} onClick={() => setConfirmArchiveId(question.id)}><Icon name="del" /></button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          {pages > 1 && (
            <div className="row" style={{ marginTop: 10, justifyContent: "flex-end" }}>
              <button className="btn small" type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Sebelumnya</button>
              <span className="sub" style={{ margin: 0 }}>Halaman {page} dari {pages}</span>
              <button className="btn small" type="button" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>Berikutnya</button>
            </div>
          )}
        </div>

        <div className={`card sticky${busy ? " busy" : ""}`} id="bank-editor">
          <div className="spread">
            <h2>{editing ? "Ubah pertanyaan" : "Pertanyaan baru"}</h2>
            {editing && <button className="btn small ghost" type="button" onClick={startNew}>＋ Baru</button>}
          </div>
          <p className="sub">{editing ? "Perubahan disimpan sebagai revisi baru; revisi lama tetap tersimpan." : <>Untuk formulir <b>{object.name}</b>.</>}</p>
          <div style={{ marginTop: 12 }}>
            <label className="f" htmlFor="be-text">Teks pertanyaan</label>
            <textarea id="be-text" rows="3" placeholder="Tulis pertanyaan…" value={form.prompt} onChange={(event) => setForm({ ...form, prompt: event.target.value })} />
          </div>
          <div style={{ marginTop: 12 }}>
            <span className="f">Jenis pertanyaan</span>
            <div className="type-pick">
              <label><input type="radio" name="be-kind" value="SCORE" checked={form.kind === "SCORE"} onChange={() => setForm({ ...form, kind: "SCORE" })} /><b>Penilaian berskala</b><small>SDA memberi nilai. Masuk ke poin penilaian (bagian C).</small></label>
              <label><input type="radio" name="be-kind" value="TEXT" checked={form.kind === "TEXT"} onChange={() => setForm({ ...form, kind: "TEXT" })} /><b>Uraian</b><small>Jawaban teks hasil wawancara (bagian D).</small></label>
            </div>
          </div>
          {form.kind === "SCORE" ? (
            <>
              <div style={{ marginTop: 12 }}>
                <label className="f" htmlFor="be-ind">Masuk ke poin penilaian</label>
                <select id="be-ind" value={form.indicatorId} onChange={(event) => setForm({ ...form, indicatorId: event.target.value })}>
                  {indicators.map((indicator) => <option key={indicator.id} value={indicator.id}>{indicator.name}</option>)}
                </select>
              </div>
              <div style={{ marginTop: 12 }}>
                <span className="f">Skala nilai</span>
                <div className="row" style={{ flexWrap: "nowrap" }}>
                  <select aria-label="Nilai terendah" style={{ width: 80 }} value={form.min} onChange={(event) => setForm({ ...form, min: Number(event.target.value) })}>
                    {SCALE_MIN.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                  <span className="sub" style={{ margin: 0 }}>sampai</span>
                  <select aria-label="Nilai tertinggi" style={{ width: 80 }} value={form.max} onChange={(event) => setForm({ ...form, max: Number(event.target.value) })}>
                    {SCALE_MAX.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </div>
                <div className="scale-preview" aria-label="Pratinjau skala">{scaleNumbers.map((value) => <span key={value}>{value}</span>)}</div>
                <p className="sub">Skala harus sama dengan skala poinnya agar formulir dapat diterbitkan.</p>
              </div>
            </>
          ) : (
            <div style={{ marginTop: 12 }}>
              <label className="f" htmlFor="be-cat">Kelompok uraian</label>
              <select id="be-cat" disabled><option>Pertanyaan tambahan</option></select>
              <p className="sub">Kelompok uraian lain belum didukung database.</p>
            </div>
          )}
          {draft && (
            <>
              {!editing && (
                <label className="row" style={{ gap: 6, marginTop: 12, flexWrap: "nowrap" }}>
                  <input type="checkbox" checked={form.addToDraft} onChange={(event) => setForm({ ...form, addToDraft: event.target.checked })} style={{ accentColor: "var(--orange-deep)" }} />
                  Masukkan juga ke draf formulir {object.name}
                </label>
              )}
              <label className="row" style={{ gap: 6, marginTop: 8, flexWrap: "nowrap" }}>
                <input type="checkbox" checked={form.required} onChange={(event) => setForm({ ...form, required: event.target.checked })} style={{ accentColor: "var(--orange-deep)" }} />
                Wajib diisi saat penilaian
              </label>
            </>
          )}
          {!draft && <p className="sub" style={{ marginTop: 10 }}>Buat draf di langkah 3 agar pertanyaan bisa langsung dimasukkan ke formulir.</p>}
          <div className="row" style={{ marginTop: 14, justifyContent: "flex-end" }}>
            {editing && <button className="btn" type="button" onClick={startNew}>Batal</button>}
            <button className="btn primary" type="button" onClick={save} disabled={busy}>{editing ? "Simpan perubahan" : "Tambah ke Bank Soal"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
