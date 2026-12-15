// Kategori tampilan status karyawan.
//
// Data lama dapat menyimpan status "Karyawan Studi". Nilai itu TIDAK diubah di database;
// di antarmuka ia hanya ditampilkan dan dikelompokkan sebagai "Karyawan Kontrak".

export const CONTRACT_STATUS = "Karyawan Kontrak";
export const LEGACY_CONTRACT_STATUS = "Karyawan Studi";

const STATUS_ALIASES = Object.freeze({
  [LEGACY_CONTRACT_STATUS]: CONTRACT_STATUS,
});

// Satu pilihan per kategori, dipakai oleh seluruh dropdown/filter status karyawan.
export const EMPLOYEE_STATUS_OPTIONS = Object.freeze([
  "Calon Karyawan",
  CONTRACT_STATUS,
  "Karyawan Tetap",
  "Kandidat Promosi Kadiv",
  "Kandidat Promosi Manager",
  "Kadiv",
]);

export function getEmployeeStatusCategory(status) {
  const normalized = String(status ?? "").trim();
  return STATUS_ALIASES[normalized] ?? normalized;
}

export function getEmployeeStatusLabel(status, fallback = "—") {
  return getEmployeeStatusCategory(status) || fallback;
}

// Nilai status asli yang termasuk satu kategori tampilan.
export function getStatusesForCategory(category) {
  const target = getEmployeeStatusCategory(category);
  if (!target) return [];
  const aliases = Object.keys(STATUS_ALIASES).filter((raw) => STATUS_ALIASES[raw] === target);
  return [target, ...aliases];
}

// Label unik untuk daftar status (mis. aturan cakupan "Karyawan Studi" + "Karyawan Kontrak").
export function uniqueStatusLabels(statuses) {
  return [...new Set((statuses ?? []).map((status) => getEmployeeStatusLabel(status, "")).filter(Boolean))];
}

// Saat menyimpan dari form: jika kategori tidak diganti, kirim kembali status asli agar
// data lama seperti "Karyawan Studi" tidak berubah diam-diam.
export function resolveStatusForSave(selectedCategory, originalStatus) {
  if (originalStatus != null && getEmployeeStatusCategory(originalStatus) === selectedCategory) {
    return originalStatus;
  }
  return selectedCategory;
}

function listItems(response) {
  const payload = response?.data;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload)) return payload;
  return [];
}

// Mengambil daftar karyawan untuk satu kategori status. Kategori yang mencakup lebih dari satu
// nilai asli (Karyawan Kontrak = "Karyawan Kontrak" + "Karyawan Studi") diambil per nilai lalu
// digabung dengan pagination yang tetap konsisten. API tidak diubah.
export async function listEmployeesByStatusCategory(listFn, params = {}) {
  if (!params.status) return listFn(params);

  const statuses = getStatusesForCategory(params.status);
  if (statuses.length <= 1) return listFn({ ...params, status: statuses[0] ?? params.status });

  const perPage = Math.max(1, Number(params.per_page ?? 15));
  const page = Math.max(1, Number(params.page ?? 1));
  const firstPages = await Promise.all(
    statuses.map((status) => listFn({ ...params, status, page: 1, per_page: perPage })),
  );
  const totals = firstPages.map((response) => Number(
    response?.data?.meta?.total ?? listItems(response).length,
  ));
  const total = totals.reduce((sum, value) => sum + value, 0);
  const start = (page - 1) * perPage;
  const end = start + perPage;
  const items = [];
  let groupStart = 0;

  for (let index = 0; index < statuses.length; index += 1) {
    const groupEnd = groupStart + totals[index];
    const overlapStart = Math.max(start, groupStart);
    const overlapEnd = Math.min(end, groupEnd);

    if (overlapStart < overlapEnd) {
      const localStart = overlapStart - groupStart;
      const localEnd = overlapEnd - groupStart;
      const firstLocalPage = Math.floor(localStart / perPage) + 1;
      const lastLocalPage = Math.floor((localEnd - 1) / perPage) + 1;
      const pages = [];

      for (let localPage = firstLocalPage; localPage <= lastLocalPage; localPage += 1) {
        pages.push(localPage === 1
          ? Promise.resolve(firstPages[index])
          : listFn({ ...params, status: statuses[index], page: localPage, per_page: perPage }));
      }

      const loaded = (await Promise.all(pages)).flatMap(listItems);
      const offset = localStart - (firstLocalPage - 1) * perPage;
      items.push(...loaded.slice(offset, offset + (localEnd - localStart)));
    }

    groupStart = groupEnd;
  }

  return {
    data: {
      data: items,
      meta: {
        current_page: page,
        last_page: Math.max(1, Math.ceil(total / perPage)),
        per_page: perPage,
        total,
        from: items.length > 0 ? start + 1 : 0,
        to: start + items.length,
      },
    },
  };
}
