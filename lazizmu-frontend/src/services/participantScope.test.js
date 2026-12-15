import assert from "node:assert/strict";
import test from "node:test";
import {
  canStartAssessment,
  getParticipantScope,
  getScopeForEmployeeStatus,
  isEmployeeInScope,
  normalizeParticipantResponse,
} from "./participantScope.js";

test("employee status maps to exactly one assessment scope", () => {
  assert.equal(getScopeForEmployeeStatus("Calon Karyawan")?.code, "REKRUTMEN");
  assert.equal(getScopeForEmployeeStatus("Karyawan Studi")?.code, "STUDI_KONTRAK");
  assert.equal(getScopeForEmployeeStatus("Karyawan Kontrak")?.code, "STUDI_KONTRAK");
  assert.equal(getScopeForEmployeeStatus(" Kandidat Promosi Kadiv ")?.code, "PROMOSI_KADIV");
});

test("permanent employees and kadiv have no automatic scope yet", () => {
  assert.equal(getScopeForEmployeeStatus("Karyawan Tetap"), null);
  assert.equal(getScopeForEmployeeStatus("Kadiv"), null);
  assert.equal(getScopeForEmployeeStatus(""), null);
});

test("contract employees are excluded from recruitment and vice versa", () => {
  assert.equal(isEmployeeInScope("REKRUTMEN", "Karyawan Kontrak"), false);
  assert.equal(isEmployeeInScope("STUDI_KONTRAK", "Calon Karyawan"), false);
  assert.equal(isEmployeeInScope("STUDI_KONTRAK", "Karyawan Tetap"), false);
  assert.equal(isEmployeeInScope("STUDI_KONTRAK", "Karyawan Kontrak"), true);
  assert.equal(getParticipantScope("PROMOSI_DIREKTUR"), null);
});

test("promotion candidates map to their own track and never cross over", () => {
  assert.equal(getScopeForEmployeeStatus("Kandidat Promosi Manager")?.code, "PROMOSI_MANAGER");
  assert.equal(getScopeForEmployeeStatus("Kandidat Promosi Kadiv")?.code, "PROMOSI_KADIV");
  assert.equal(isEmployeeInScope("PROMOSI_KADIV", "Kandidat Promosi Manager"), false);
  assert.equal(isEmployeeInScope("PROMOSI_MANAGER", "Kandidat Promosi Kadiv"), false);
  for (const code of ["REKRUTMEN", "STUDI_KONTRAK"]) {
    assert.equal(isEmployeeInScope(code, "Kandidat Promosi Manager"), false);
  }
  assert.equal(isEmployeeInScope("PROMOSI_MANAGER", "Kandidat Promosi Manager"), true);
});

test("promotion manager is recognized but cannot start an assessment yet", () => {
  assert.equal(canStartAssessment(getParticipantScope("PROMOSI_MANAGER")), false);
  for (const code of ["REKRUTMEN", "STUDI_KONTRAK", "PROMOSI_KADIV"]) {
    assert.equal(canStartAssessment(getParticipantScope(code)), true);
  }
  assert.equal(canStartAssessment(null), false);
});

test("participant responses are normalized defensively", () => {
  const result = normalizeParticipantResponse({
    data: [
      { employee: { id: 1, name: "A" }, state: "in_progress", assessment_count: 2, current_assessment: { id: 9 } },
      { employee: { id: 2, name: "B" }, state: "unknown" },
      { employee: null },
    ],
    meta: { current_page: 2, last_page: 3, total: 21 },
    summary: { total: 21, not_started: 10, in_progress: 6, finished: 5 },
  });

  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].assessmentCount, 2);
  assert.equal(result.items[1].state, "not_started");
  assert.deepEqual(result.meta, { currentPage: 2, lastPage: 3, total: 21 });
  assert.equal(result.summary.finished, 5);
  assert.equal(result.assessmentAvailable, null);
  assert.equal(normalizeParticipantResponse({ scope: { assessment_available: false } }).assessmentAvailable, false);
});
