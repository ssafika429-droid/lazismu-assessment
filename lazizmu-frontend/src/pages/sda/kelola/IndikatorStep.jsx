import { useState } from "react";
import { getApiErrorMessage, indicatorService } from "../../../services/api";
import { formatWeight, weightToCents } from "../../../services/questionBankReadiness";
import { Icon, Note, WeightStack } from "./shared";
import { totalWeightCents } from "./kelolaUtils";

const toNumber = (value) => (value === "" || value === null || value === undefined ? 0 : Number(value));

// Langkah 1 — Indikator Penilaian. Baris poin (nama, keterangan, bobot slider + angka),
// naik/turun, hapus dengan konfirmasi, tambah poin, bagi rata bobot. Setiap perubahan
// disimpan langsung ke API indikator objek ini (assessment_type = kode objek).
export default function IndikatorStep({ object, indicators, setIndicators, draftItems, published = null, onGoto, onMessage, onError, reload }) {
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [edits, setEdits] = useState({});

  const valueOf = (indicator, field) => edits[indicator.id]?.[field] ?? (field === "weight" ? toNumber(indicator.weight) : indicator[field] ?? "");
  const view = indicators.map((indicator) => ({ ...indicator, weight: valueOf(indicator, "weight") }));
  const totalCents = totalWeightCents(view);
  const total = totalCents / 100;
  const ok = totalCents === 10000;
  const diff = Math.round((100 - total) * 100) / 100;

  const run = async (action, failure) => {
    setBusy(true);
    onError("");
    try {
      await action();
    } catch (error) {
      onError(getApiErrorMessage(error, failure));
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const payloadOf = (indicator, overrides = {}) => ({
    name: String(overrides.name ?? valueOf(indicator, "name")).trim(),
    description: String(overrides.description ?? valueOf(indicator, "description")).trim() || null,
    weight: Number(overrides.weight ?? valueOf(indicator, "weight")),
    ...(overrides.display_order ? { display_order: overrides.display_order } : {}),
  });

  const setField = (indicator, field, value) =>
    setEdits((current) => ({ ...current, [indicator.id]: { ...current[indicator.id], [field]: value } }));

  const commit = (indicator, field) => {
    const edited = edits[indicator.id]?.[field];
    if (edited === undefined) return;
    const original = field === "weight" ? toNumber(indicator.weight) : indicator[field] ?? "";
    const clear = () => setEdits((current) => {
      const next = { ...current, [indicator.id]: { ...current[indicator.id] } };
      delete next[indicator.id][field];
      return next;
    });
    if (String(edited) === String(original)) { clear(); return; }
    if (field === "name" && !String(edited).trim()) {
      onError("Nama poin tidak boleh kosong.");
      clear();
      return;
    }
    if (field === "weight" && (weightToCents(edited) === null || Number(edited) < 0 || Number(edited) > 100)) {
      onError("Bobot harus antara 0 dan 100.");
      clear();
      return;
    }
    void run(async () => {
      const response = await indicatorService.update(indicator.id, payloadOf(indicator, { [field]: edited }));
      const saved = response.data?.data ?? {};
      setIndicators((current) => current.map((item) => (item.id === indicator.id ? { ...item, ...saved, [field]: saved[field] ?? edited } : item)));
      clear();
    }, "Perubahan poin belum tersimpan.");
  };

  const move = (index, delta) => {
    const list = [...indicators];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    void run(async () => {
      for (const [position, indicator] of list.entries()) {
        if (Number(indicator.display_order) !== position + 1) {
          await indicatorService.update(indicator.id, payloadOf(indicator, { display_order: position + 1 }));
        }
      }
      setIndicators(list.map((indicator, position) => ({ ...indicator, display_order: position + 1 })));
    }, "Urutan poin belum tersimpan. Muat ulang untuk melihat urutan terbaru.");
  };

  const add = () => void run(async () => {
    const code = `${object.code.slice(0, 4)}-${Date.now().toString(36).toUpperCase()}`.slice(0, 30);
    const response = await indicatorService.create({
      indicator_code: code,
      name: `Poin ${indicators.length + 1}`,
      description: "",
      weight: 0,
      assessment_type: object.code,
      scale_min: 1,
      scale_max: 10,
      display_order: indicators.length + 1,
    });
    const created = response.data?.data;
    if (!created?.id) throw new Error("Respons API indikator tidak menyertakan ID.");
    setIndicators((current) => [...current, created]);
    onMessage(`Poin baru ditambahkan ke ${object.name}. Ubah nama dan bobotnya.`);
  }, "Poin baru belum dapat ditambahkan.");

  const equalize = () => {
    if (!indicators.length) return;
    const base = Math.floor(10000 / indicators.length);
    const weights = indicators.map((_, index) => (index === indicators.length - 1 ? 10000 - base * (indicators.length - 1) : base) / 100);
    void run(async () => {
      for (const [index, indicator] of indicators.entries()) {
        await indicatorService.update(indicator.id, payloadOf(indicator, { weight: weights[index] }));
      }
      setIndicators((current) => current.map((indicator, index) => ({ ...indicator, weight: weights[index].toFixed(2) })));
      setEdits({});
      onMessage("Bobot dibagi rata. Total 100%.");
    }, "Bobot belum dapat dibagi rata.");
  };

  const remove = (indicator) => void run(async () => {
    await indicatorService.remove(indicator.id);
    setIndicators((current) => current.filter((item) => item.id !== indicator.id));
    setConfirmDeleteId(null);
    onMessage(`Poin ${indicator.name} dihapus dari ${object.name}.`);
  }, "Poin belum dapat dihapus.");

  return (
    <div className={`card${busy ? " busy" : ""}`} role="tabpanel" id="panel-indikator" aria-labelledby="tab-indikator">
      <div className="spread">
        <div>
          <h2>Poin penilaian — {object.name}</h2>
          <p className="sub">Geser bobot atau ketik angkanya. Urutan di sini menjadi urutan poin di formulir.</p>
        </div>
        <div className="row">
          <button className="btn" type="button" onClick={equalize} disabled={busy || !indicators.length}>Bagi rata bobot</button>
          <button className="btn primary" type="button" onClick={add} disabled={busy}>＋ Tambah poin</button>
        </div>
      </div>
      <div className="ind-head" aria-hidden="true"><span>No</span><span /><span>Nama poin</span><span>Keterangan</span><span>Bobot</span><span /></div>
      <div className="ind-list">
        {indicators.length === 0 && <div className="empty">Belum ada poin penilaian. Klik “Tambah poin”.</div>}
        {indicators.map((indicator, index) => {
          const name = valueOf(indicator, "name");
          const weight = valueOf(indicator, "weight");
          const questionCount = draftItems.filter((item) => String(item.indicator_id) === String(indicator.id)).length;
          return (
            <div className="ind" key={indicator.id} data-id={indicator.id}>
              <span className="num">{index + 1}</span>
              <span className="move">
                <button className="icon-btn" type="button" aria-label={`Naikkan ${name}`} disabled={index === 0 || busy} onClick={() => move(index, -1)}><Icon name="up" /></button>
                <button className="icon-btn" type="button" aria-label={`Turunkan ${name}`} disabled={index === indicators.length - 1 || busy} onClick={() => move(index, 1)}><Icon name="down" /></button>
              </span>
              <input type="text" value={name} aria-label={`Nama poin ${index + 1}`} placeholder="Nama poin, mis. Komitmen"
                onChange={(event) => setField(indicator, "name", event.target.value)} onBlur={() => commit(indicator, "name")} />
              <input type="text" value={valueOf(indicator, "description")} aria-label={`Keterangan poin ${index + 1}`} placeholder="Keterangan singkat"
                onChange={(event) => setField(indicator, "description", event.target.value)} onBlur={() => commit(indicator, "description")} />
              <div className="weight">
                <input type="range" min="0" max="100" step="5" value={weight} aria-label={`Bobot ${name}`}
                  onChange={(event) => setField(indicator, "weight", Number(event.target.value))}
                  onPointerUp={() => commit(indicator, "weight")} onKeyUp={() => commit(indicator, "weight")} onBlur={() => commit(indicator, "weight")} />
                <span className="w-num">
                  <input type="number" min="0" max="100" step="0.01" value={weight} aria-label={`Bobot ${name} dalam persen`}
                    onChange={(event) => setField(indicator, "weight", event.target.value)} onBlur={() => commit(indicator, "weight")} />
                  <span>%</span>
                </span>
              </div>
              <button className="icon-btn del" type="button" aria-label={`Hapus poin ${name}`} disabled={busy} onClick={() => setConfirmDeleteId(indicator.id)}><Icon name="del" /></button>
              {confirmDeleteId === indicator.id && (
                <Note kind="warn" style={{ gridColumn: "1/-1" }}>
                  Hapus poin <b>{name}</b> dari {object.name}? {questionCount} pertanyaan berskalanya di draf perlu dipindahkan ke poin lain.{" "}
                  {published
                    ? `Poin ini dipakai Formulir versi ${published.version_number} yang sedang terbit, sehingga server akan menolak penghapusannya.`
                    : "Formulir yang sudah terbit tidak berubah."}
                  <span className="row" style={{ marginTop: 6 }}>
                    <button className="btn small danger" type="button" onClick={() => remove(indicator)}>Ya, hapus poin</button>
                    <button className="btn small" type="button" onClick={() => setConfirmDeleteId(null)}>Batal</button>
                  </span>
                </Note>
              )}
            </div>
          );
        })}
      </div>
      <div className="total" style={{ marginTop: 14 }}>
        <div><span className="sub" style={{ margin: 0 }}>Total bobot</span><div className="big" style={{ color: ok ? "var(--ok)" : "var(--bad)" }}>{formatWeight(total.toFixed(2))}</div></div>
        <div className={`bar ${ok ? "ok" : total > 100 ? "over" : ""}`}><i style={{ width: `${Math.min(total, 100)}%` }} /></div>
        <span className={`chip ${ok ? "ok" : "bad"}`}>
          {ok ? "✓ Pas 100%" : diff > 0 ? `Kurang ${formatWeight(diff)} — formulir belum bisa diterbitkan` : `Lebih ${formatWeight(-diff)} — formulir belum bisa diterbitkan`}
        </span>
      </div>
      <div style={{ marginTop: 8 }}><WeightStack indicators={view} /></div>
      <div className="spread" style={{ marginTop: 14 }}>
        <Note kind="info" style={{ flex: "1 1 420px" }}>
          Indikator ini <b>hanya milik objek {object.name}</b>. Perubahan langsung tersimpan.
          {published ? (
            <>
              {" "}Formulir versi {published.version_number} sedang terbit, jadi <b>bobot, skala, serta menambah atau menghapus poin dikunci</b> dan
              akan ditolak server. Nama, keterangan, dan urutan poin masih bisa diubah; perubahan itu langsung dipakai asesmen yang dimulai
              sesudahnya tanpa menunggu penerbitan ulang, sedangkan asesmen yang sudah berjalan tidak berubah.
            </>
          ) : (
            <> Penilaian SDA memakai susunan ini setelah formulir diterbitkan di langkah 4.</>
          )}
        </Note>
        <button className="btn primary" type="button" onClick={() => onGoto("bank")}>Lanjut ke Bank Soal →</button>
      </div>
    </div>
  );
}
