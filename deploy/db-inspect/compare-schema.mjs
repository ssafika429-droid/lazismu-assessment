// Membandingkan hasil inspect-db.ps1 dengan skema acuan (hasil DDL inti + semua migrasi pada MySQL sekali pakai).
// Pemakaian: node compare-schema.mjs <folder_hasil_inspect>      (tanpa dependensi, hanya membaca berkas)
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const actualDir = process.argv[2]
if (!actualDir) { console.error('Pemakaian: node compare-schema.mjs <folder_hasil_inspect>'); process.exit(2) }
const refDir = join(here, 'reference')
const load = (dir, name) => {
  const p = join(dir, `${name}.tsv`)
  if (!existsSync(p)) return null
  return readFileSync(p, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.split('\t'))
}
const COLL = /utf8mb4_(unicode_ci|0900_ai_ci)/
const ASCII_CHARSETS = ['ascii', 'latin1', 'utf8', 'utf8mb3', 'utf8mb4', 'cp437', 'cp850', 'cp852', 'cp1250', 'cp1252'] // sama dengan migrasi 2026_11_22_000001
const out = { MISSING: [], EXTRA: [], DIFF: [], NOTE: [] }
const mapBy = (rows, keyLen) => new Map(rows.map((r) => [r.slice(0, keyLen).join('.'), r]))

// tabel
const refT = mapBy(load(refDir, 'tables'), 1), actT = load(actualDir, 'tables')
if (!actT) { console.error('tables.tsv tidak ada di folder hasil.'); process.exit(2) }
const actTM = mapBy(actT, 1)
for (const k of refT.keys()) if (!actTM.has(k)) out.MISSING.push(`tabel ${k}`)
for (const k of actTM.keys()) if (!refT.has(k)) out.EXTRA.push(`tabel ${k} (ada di database asli, tidak ada di skema acuan)`)
for (const [k, r] of refT) { const a = actTM.get(k); if (a && a[1] !== r[1]) out.DIFF.push(`engine ${k}: asli=${a[1]} acuan=${r[1]}`) }

// kolom
const refC = mapBy(load(refDir, 'columns'), 2), actC = mapBy(load(actualDir, 'columns') ?? [], 2)
for (const [k, r] of refC) {
  const a = actC.get(k); if (!a) { if (actTM.has(r[0])) out.MISSING.push(`kolom ${k} (${r[2]})`); continue }
  const f = []
  if (a[2] !== r[2]) f.push(`tipe asli=${a[2]} acuan=${r[2]}`)
  if (a[3] !== r[3]) f.push(`nullable asli=${a[3]} acuan=${r[3]}`)
  if (a[4] !== r[4]) f.push(`default asli=${a[4]} acuan=${r[4]}`)
  if (a[5] !== r[5]) f.push(`extra asli=${a[5]} acuan=${r[5]}`)
  if (f.length) out.DIFF.push(`kolom ${k}: ${f.join('; ')}`)
  else if (a[6] !== r[6] && COLL.test(a[6]) && COLL.test(r[6])) out.NOTE.push(`collation ${k}: asli=${a[6]} acuan=${r[6]}`)
}
for (const [k, a] of actC) if (!refC.has(k) && refT.has(a[0])) out.EXTRA.push(`kolom ${k} (${a[2]}) — DATA di kolom ini TIDAK akan ikut jika skema dibuat ulang dari DDL`)

// index, FK, CHECK
for (const [name, kl, label] of [['indexes', 2, 'index'], ['fks', 2, 'foreign key'], ['checks', 2, 'CHECK']]) {
  const R = mapBy(load(refDir, name), kl), A = mapBy(load(actualDir, name) ?? [], kl)
  for (const [k, r] of R) { const a = A.get(k); if (!a) { if (actTM.has(r[0])) out.MISSING.push(`${label} ${k}`) } else if (a.join('|') !== r.join('|') && name !== 'checks') out.DIFF.push(`${label} ${k}: asli=[${a.slice(2).join(',')}] acuan=[${r.slice(2).join(',')}]`) }
  if (name === 'checks') for (const [k, a] of A) {
    // Migrasi koreksi CHECK menerima introducer charset yang kompatibel-ASCII (daftar sama dengan migrasi);
    // charset lain membuat migrasi 2026_11_22_000001 GAGAL pada constraint ini.
    if (['ck_qv_response_scale', 'ck_aqs_snapshot_shape', 'ck_aa_shape'].includes(a[1])) {
      const found = [...new Set(((a[2] ?? '').match(/_[a-z0-9]+(?=\\*')/g) ?? []).map((x) => x.slice(1)))]
      const unknown = found.filter((x) => !ASCII_CHARSETS.includes(x))
      const odd = found.filter((x) => x !== 'utf8mb4' && ASCII_CHARSETS.includes(x))
      if (unknown.length) out.DIFF.push(`CHECK ${k}: introducer charset ${unknown.join(',')} tidak dikenali migrasi 2026_11_22_000001 — migrasi akan GAGAL pada constraint ini`)
      if (odd.length) out.NOTE.push(`CHECK ${k}: introducer ${odd.join(',')} (bukan utf8mb4) di metadata server; diterima migrasi 2026_11_22_000001 versi terbaru`)
    }
  }
  for (const [k, a] of A) if (!R.has(k) && refT.has(a[0])) out.EXTRA.push(`${label} ${k}`)
}

const mig = load(actualDir, 'migrations')
if (mig) out.NOTE.push(`migrasi tercatat: ${mig.length} (acuan lengkap: 15). Belum tercatat: ${
  ['0001_01_01_000000_create_auth_support_tables','0001_01_01_000001_create_cache_table','0001_01_01_000002_create_jobs_table','2026_10_05_000000_baseline_lazismu_schema','2026_10_05_060840_create_personal_access_tokens_table','2026_10_05_130000_add_business_trip_days_to_assessment_attendance','2026_11_19_000001_create_questions_table','2026_11_19_000002_create_question_versions_table','2026_11_19_000003_create_question_bank_configurations_table','2026_11_19_000004_create_question_bank_configuration_items_table','2026_11_19_000005_create_assessment_question_snapshots_table','2026_11_19_000006_create_assessment_answers_table','2026_11_22_000001_correct_question_bank_check_constraints','2026_12_10_000001_add_sda_conclusion_to_assessments_table','2026_12_10_000002_add_promosi_manager_assessment_type']
    .filter((m) => !mig.some((r) => r[0] === m)).join(', ') || '(tidak ada)'}`)
else out.NOTE.push('tabel migrations tidak ada/terbaca: riwayat migrasi tidak diketahui')

for (const [t, label] of [['MISSING', 'KURANG di database asli (harus ada menurut kode)'], ['DIFF', 'BERBEDA'], ['EXTRA', 'EXTRA di database asli (tidak ada di acuan)'], ['NOTE', 'CATATAN']]) {
  console.log(`\n== ${label}: ${out[t].length}`); out[t].slice(0, 80).forEach((l) => console.log(' -', l)); if (out[t].length > 80) console.log(`  ... +${out[t].length - 80} lagi`)
}
const blocking = out.MISSING.length + out.DIFF.length
console.log(`\nRingkasan: kurang=${out.MISSING.length}, beda=${out.DIFF.length}, extra=${out.EXTRA.length}`)
process.exit(blocking ? 1 : 0)
