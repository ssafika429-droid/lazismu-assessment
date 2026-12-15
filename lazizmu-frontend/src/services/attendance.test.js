import assert from "node:assert/strict";
import test from "node:test";
import {
  ATTENDANCE_OVER_LIMIT_MESSAGE,
  buildAttendancePayload,
  calculateAttendancePercentage,
  formatAttendancePercentage,
  readSavedAttendance,
  validateAttendancePercentage,
} from "./attendance.js";

test("percentage follows the backend formula: present + permit + sick + business trip", () => {
  assert.equal(
    calculateAttendancePercentage({ workDays: 20, present: 16, permit: 2, sick: 1, businessTrip: 0 }),
    95,
  );
  assert.equal(
    calculateAttendancePercentage({ workDays: "20", present: "16", permit: "0", sick: "0", businessTrip: 2 }),
    90,
  );
});

test("leave and absent days are not counted as attended", () => {
  const withoutLeave = calculateAttendancePercentage({ workDays: 22, present: 18, permit: 0, sick: 0 });
  assert.equal(withoutLeave, 81.82);
});

test("percentage is rounded to two decimals like the backend", () => {
  assert.equal(calculateAttendancePercentage({ workDays: 3, present: 2, permit: 0, sick: 0 }), 66.67);
  assert.equal(calculateAttendancePercentage({ workDays: 32, present: 1, permit: 0, sick: 0 }), 3.13);
  assert.equal(calculateAttendancePercentage({ workDays: 7, present: 1, permit: 0, sick: 0 }), 14.29);
});

test("no percentage while work days are empty or zero", () => {
  assert.equal(calculateAttendancePercentage({ workDays: "", present: 5, permit: 0, sick: 0 }), null);
  assert.equal(calculateAttendancePercentage({ workDays: 0, present: 0, permit: 0, sick: 0 }), null);
  assert.equal(formatAttendancePercentage(null), "—");
});

test("empty counts are treated as zero for the preview", () => {
  assert.equal(calculateAttendancePercentage({ workDays: 10, present: 10, permit: "", sick: "" }), 100);
});

test("over 100% is reported with the backend message, including business trip days", () => {
  assert.equal(validateAttendancePercentage({ workDays: 20, present: 18, permit: 1, sick: 1, businessTrip: 0 }), "");
  const message = validateAttendancePercentage({ workDays: 20, present: 18, permit: 1, sick: 1, businessTrip: 1 });
  assert.ok(message.startsWith(ATTENDANCE_OVER_LIMIT_MESSAGE));
});

test("percentage is shown in Indonesian number format", () => {
  assert.equal(formatAttendancePercentage(95), "95%");
  assert.equal(formatAttendancePercentage(66.67), "66,67%");
});

test("saved attendance response is read safely", () => {
  assert.equal(readSavedAttendance({ data: null }), null);
  assert.equal(readSavedAttendance(undefined), null);
  assert.deepEqual(readSavedAttendance({ data: { business_trip_days: 3 } }), { businessTripDays: 3 });
  assert.deepEqual(readSavedAttendance({ data: { business_trip_days: "x" } }), { businessTripDays: null });
});

test("new attendance sends business trip 0 and the period from section A", () => {
  const payload = buildAttendancePayload({
    workDays: "20", present: "16", permit: "2", sick: "1", leave: "", absent: "1",
    periodName: "  Januari - Maret 2027 ", saved: null,
  });
  assert.deepEqual(payload, {
    work_days: 20,
    present_days: 16,
    permit_days: 2,
    sick_days: 1,
    leave_days: 0,
    alpha: 1,
    period_name: "Januari - Maret 2027",
    business_trip_days: 0,
  });
});

test("saved business trip days are sent back unchanged instead of 0", () => {
  const payload = buildAttendancePayload({
    workDays: 20, present: 15, permit: 1, sick: 0, leave: 2, absent: 0,
    periodName: "Q1 2027", saved: { businessTripDays: 2 },
  });
  assert.equal(payload.business_trip_days, 2);
});

test("late and notes are never sent, so the backend keeps stored values", () => {
  const payload = buildAttendancePayload({
    workDays: 20, present: 20, permit: 0, sick: 0, leave: 0, absent: 0,
    periodName: "Q1", saved: { businessTripDays: 0 },
  });
  assert.equal("late" in payload, false);
  assert.equal("notes" in payload, false);
});

test("unreadable saved business trip value stops the save instead of overwriting it", () => {
  assert.throws(
    () => buildAttendancePayload({
      workDays: 20, present: 20, permit: 0, sick: 0, leave: 0, absent: 0,
      periodName: "Q1", saved: { businessTripDays: null },
    }),
    /tidak tertimpa/,
  );
});
