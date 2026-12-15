import assert from "node:assert/strict";
import test from "node:test";
import {
  configurationStatusLabel,
  evaluatePublicationReadiness,
  formatWeight,
  groupConfigurationItems,
  responseTypeLabel,
  weightToCents,
} from "./questionBankReadiness.js";

const indicator = (id, name, weight, scale = ["1.00", "10.00"]) => ({
  id,
  name,
  weight,
  scale_min: scale[0],
  scale_max: scale[1],
});

const scoreItem = (id, questionId, indicatorId, { required = true, scale = ["1.00", "10.00"], archived = false } = {}) => ({
  id,
  question_id: questionId,
  indicator_id: indicatorId,
  is_required: required,
  question: { id: questionId, archived_at: archived ? "2026-12-01T00:00:00Z" : null },
  question_version: {
    id: questionId * 10,
    prompt: `Soal skor ${questionId}`,
    response_type: "SCORE",
    scale_min: scale[0],
    scale_max: scale[1],
    version_number: 1,
  },
});

const textItem = (id, questionId, indicatorId = null) => ({
  id,
  question_id: questionId,
  indicator_id: indicatorId,
  is_required: false,
  question: { id: questionId, archived_at: null },
  question_version: { id: questionId * 10, prompt: `Soal uraian ${questionId}`, response_type: "TEXT", version_number: 1 },
});

const failedKeys = (result) => result.checks.filter((check) => !check.passed).map((check) => check.key);

test("Indonesian labels replace technical status and response type codes", () => {
  assert.equal(configurationStatusLabel("DRAFT"), "Draf");
  assert.equal(configurationStatusLabel("PUBLISHED"), "Terbit");
  assert.equal(configurationStatusLabel("SUPERSEDED"), "Riwayat");
  assert.equal(responseTypeLabel("SCORE"), "Skor");
  assert.equal(responseTypeLabel("TEXT"), "Uraian");
});

test("weights are summed in cents so thirds add up to exactly 100%", () => {
  assert.equal(weightToCents("33.33") + weightToCents("33.33") + weightToCents("33.34"), 10000);
  assert.equal(weightToCents("25"), 2500);
  assert.equal(weightToCents("abc"), null);
  assert.equal(formatWeight("25.00"), "25%");
  assert.equal(formatWeight("12.50"), "12.5%");
});

test("items are grouped per indicator with score counts, extra text items, and unlinked items", () => {
  const indicators = [indicator(1, "Integritas", "60.00"), indicator(2, "Komunikasi", "40.00")];
  const { groups, extraTextItems, unlinkedItems } = groupConfigurationItems([
    scoreItem(100, 1, 1),
    scoreItem(101, 2, 1, { required: false }),
    textItem(102, 3, 1),
    scoreItem(103, 4, 2),
    textItem(104, 5),
    scoreItem(105, 6, null),
    scoreItem(106, 7, 99),
  ], indicators);

  assert.deepEqual(groups.map((group) => group.indicator.name), ["Integritas", "Komunikasi"]);
  assert.equal(groups[0].items.length, 3);
  assert.equal(groups[0].scoreCount, 2);
  assert.equal(groups[0].requiredScoreCount, 1);
  assert.equal(groups[1].scoreCount, 1);
  assert.deepEqual(extraTextItems.map((item) => item.id), [104]);
  assert.deepEqual(unlinkedItems.map((item) => item.id), [105, 106]);
});

test("a complete configuration is ready to publish", () => {
  const result = evaluatePublicationReadiness({
    indicators: [indicator(1, "Integritas", "60.00"), indicator(2, "Komunikasi", "40.00")],
    items: [scoreItem(100, 1, 1), scoreItem(101, 2, 2), textItem(102, 3)],
  });

  assert.equal(result.ready, true);
  assert.deepEqual(failedKeys(result), []);
});

test("total weight other than 100% blocks publishing", () => {
  const result = evaluatePublicationReadiness({
    indicators: [indicator(1, "Integritas", "60.00"), indicator(2, "Komunikasi", "30.00")],
    items: [scoreItem(100, 1, 1), scoreItem(101, 2, 2)],
  });

  assert.equal(result.ready, false);
  assert.deepEqual(failedKeys(result), ["total_weight"]);
  assert.match(result.checks.find((check) => check.key === "total_weight").detail, /90%/);
});

test("an indicator with only optional score questions or none at all is reported by name", () => {
  const result = evaluatePublicationReadiness({
    indicators: [indicator(1, "Integritas", "50.00"), indicator(2, "Komunikasi", "50.00")],
    items: [scoreItem(100, 1, 1, { required: false })],
  });

  assert.deepEqual(failedKeys(result), ["required_score_per_indicator"]);
  assert.match(
    result.checks.find((check) => check.key === "required_score_per_indicator").detail,
    /Integritas, Komunikasi/,
  );
});

test("scale mismatch, archived, unlinked and duplicate questions each fail their own check", () => {
  const result = evaluatePublicationReadiness({
    indicators: [indicator(1, "Integritas", "100.00")],
    items: [
      scoreItem(100, 1, 1),
      scoreItem(101, 2, 1, { scale: ["1.00", "5.00"] }),
      scoreItem(102, 3, 1, { archived: true }),
      scoreItem(103, 4, null),
      scoreItem(104, 1, 1),
    ],
  });

  assert.equal(result.ready, false);
  assert.deepEqual(failedKeys(result), ["indicator_link", "scale_match", "no_archived", "no_duplicate"]);
});

test("empty configuration or missing indicators is never ready", () => {
  assert.equal(evaluatePublicationReadiness({ indicators: [], items: [] }).ready, false);
  assert.deepEqual(
    failedKeys(evaluatePublicationReadiness({ indicators: [indicator(1, "Integritas", "100.00")], items: [] })),
    ["has_items", "required_score_per_indicator"],
  );
});
