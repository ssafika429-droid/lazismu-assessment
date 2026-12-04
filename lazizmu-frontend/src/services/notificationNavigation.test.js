import assert from "node:assert/strict";
import { test } from "node:test";
import { getNotificationDestination } from "./notificationNavigation.js";

test("notification with an assessment opens the shared assessment detail", () => {
  assert.deepEqual(
    getNotificationDestination({ assessment_id: "42" }),
    {
      path: "/detail-asesmen",
      state: { assessmentId: "42" },
    },
  );
});

test("explicit notification routes take precedence over assessment fallback", () => {
  assert.deepEqual(
    getNotificationDestination({
      assessment_id: 42,
      targetRoute: "/manager/review-approval",
    }),
    { path: "/manager/review-approval" },
  );
});

test("notification without a route or valid assessment id has no destination", () => {
  for (const notification of [
    {},
    { assessment_id: 0 },
    { assessment_id: -1 },
    { assessment_id: "invalid" },
    { assessment_id: Number.MAX_SAFE_INTEGER + 1 },
  ]) {
    assert.equal(getNotificationDestination(notification), null);
  }
});
