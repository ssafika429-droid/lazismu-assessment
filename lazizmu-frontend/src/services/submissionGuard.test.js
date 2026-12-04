import assert from "node:assert/strict";
import { test } from "node:test";
import { runExclusiveSubmission } from "./submissionGuard.js";

test("only one action runs while a submission is pending", async () => {
  const lock = { current: false };
  let releaseFirst;
  let actionCount = 0;
  const pendingAction = new Promise((resolve) => {
    releaseFirst = resolve;
  });

  const first = runExclusiveSubmission(lock, async () => {
    actionCount += 1;
    await pendingAction;
  });
  const duplicate = await runExclusiveSubmission(lock, async () => {
    actionCount += 1;
  });

  assert.equal(duplicate, false);
  assert.equal(actionCount, 1);
  releaseFirst();
  assert.equal(await first, true);
  assert.equal(lock.current, false);
  assert.equal(
    await runExclusiveSubmission(lock, async () => {
      actionCount += 1;
    }),
    true,
  );
  assert.equal(actionCount, 2);
});

test("submission lock releases when an action fails", async () => {
  const lock = { current: false };

  await assert.rejects(
    runExclusiveSubmission(lock, async () => {
      throw new Error("save failed");
    }),
    /save failed/,
  );

  assert.equal(lock.current, false);
  assert.equal(
    await runExclusiveSubmission(lock, async () => {}),
    true,
  );
});
