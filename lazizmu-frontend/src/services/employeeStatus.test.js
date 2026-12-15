import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPLOYEE_STATUS_OPTIONS,
  getEmployeeStatusCategory,
  getEmployeeStatusLabel,
  getStatusesForCategory,
  listEmployeesByStatusCategory,
  resolveStatusForSave,
  uniqueStatusLabels,
} from "./employeeStatus.js";

test("status options contain a single contract category and no legacy duplicate", () => {
  assert.equal(new Set(EMPLOYEE_STATUS_OPTIONS).size, EMPLOYEE_STATUS_OPTIONS.length);
  assert.equal(EMPLOYEE_STATUS_OPTIONS.filter((option) => option === "Karyawan Kontrak").length, 1);
  assert.equal(EMPLOYEE_STATUS_OPTIONS.includes("Karyawan Studi"), false);
});

test("status options include Kandidat Promosi Manager once, next to the Kadiv candidate", () => {
  assert.equal(EMPLOYEE_STATUS_OPTIONS.filter((option) => option === "Kandidat Promosi Manager").length, 1);
  assert.equal(EMPLOYEE_STATUS_OPTIONS.includes("Kandidat Promosi Kadiv"), true);
  assert.equal(EMPLOYEE_STATUS_OPTIONS.includes("Karyawan Tetap"), true);
  assert.equal(EMPLOYEE_STATUS_OPTIONS.includes("Kadiv"), true);
  assert.equal(getEmployeeStatusLabel("Kandidat Promosi Manager"), "Kandidat Promosi Manager");
});

test("legacy Karyawan Studi is displayed as Karyawan Kontrak", () => {
  assert.equal(getEmployeeStatusCategory("Karyawan Studi"), "Karyawan Kontrak");
  assert.equal(getEmployeeStatusCategory(" Karyawan Studi "), "Karyawan Kontrak");
  assert.equal(getEmployeeStatusLabel("Karyawan Kontrak"), "Karyawan Kontrak");
  assert.equal(getEmployeeStatusLabel("Karyawan Tetap"), "Karyawan Tetap");
  assert.equal(getEmployeeStatusLabel(""), "—");
  assert.deepEqual(uniqueStatusLabels(["Karyawan Studi", "Karyawan Kontrak"]), ["Karyawan Kontrak"]);
});

test("the contract category covers both stored values", () => {
  assert.deepEqual(getStatusesForCategory("Karyawan Kontrak"), ["Karyawan Kontrak", "Karyawan Studi"]);
  assert.deepEqual(getStatusesForCategory("Calon Karyawan"), ["Calon Karyawan"]);
});

test("saving without changing the category keeps the original stored status", () => {
  assert.equal(resolveStatusForSave("Karyawan Kontrak", "Karyawan Studi"), "Karyawan Studi");
  assert.equal(resolveStatusForSave("Karyawan Kontrak", "Karyawan Kontrak"), "Karyawan Kontrak");
  assert.equal(resolveStatusForSave("Karyawan Tetap", "Karyawan Studi"), "Karyawan Tetap");
  assert.equal(resolveStatusForSave("Karyawan Kontrak", "Calon Karyawan"), "Karyawan Kontrak");
});

function fakeList(recordsByStatus) {
  const calls = [];
  const listFn = async (params) => {
    calls.push(params);
    const all = recordsByStatus[params.status] ?? [];
    const perPage = params.per_page;
    const slice = all.slice((params.page - 1) * perPage, params.page * perPage);
    return { data: { data: slice, meta: { total: all.length } } };
  };
  return { listFn, calls };
}

test("contract filter merges both stored statuses with consistent pagination", async () => {
  const contract = Array.from({ length: 4 }, (_, index) => ({ id: `K${index + 1}` }));
  const legacy = Array.from({ length: 5 }, (_, index) => ({ id: `S${index + 1}` }));
  const { listFn } = fakeList({ "Karyawan Kontrak": contract, "Karyawan Studi": legacy });

  const pages = [];
  for (let page = 1; page <= 3; page += 1) {
    pages.push(await listEmployeesByStatusCategory(listFn, { status: "Karyawan Kontrak", page, per_page: 3 }));
  }

  const ids = pages.flatMap((response) => response.data.data.map((item) => item.id));
  assert.deepEqual(ids, ["K1", "K2", "K3", "K4", "S1", "S2", "S3", "S4", "S5"]);
  assert.deepEqual(pages[1].data.meta, { current_page: 2, last_page: 3, per_page: 3, total: 9, from: 4, to: 6 });
});

test("single-value categories and no filter use one ordinary request", async () => {
  const { listFn, calls } = fakeList({ "Calon Karyawan": [{ id: 1 }] });

  await listEmployeesByStatusCategory(listFn, { status: "Calon Karyawan", page: 1, per_page: 15 });
  await listEmployeesByStatusCategory(listFn, { page: 1, per_page: 15 });

  assert.equal(calls.length, 2);
  assert.equal(calls[0].status, "Calon Karyawan");
  assert.equal(calls[1].status, undefined);
});
