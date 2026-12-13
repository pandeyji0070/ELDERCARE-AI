import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildTodaySchedule,
  computeAdherenceAnalytics,
  formatTime12h,
  getLocalDateString,
  getLocalDateTimeIso,
  getOffsetDateString,
  isDoseTakenLate,
  isScheduledTimeOverdue,
} from "../../src/lib/analytics.ts";
import type { DoseLog, Medication } from "../../src/types.ts";

function medication(overrides: Partial<Medication> = {}): Medication {
  return {
    id: "med_primary",
    circleId: "circle_test",
    ownerId: "owner_test",
    name: "Test medication",
    dosage: "1 tablet",
    scheduleTime: "08:00",
    timeSlot: "morning",
    withFood: false,
    stockCount: 30,
    active: true,
    createdBy: "caretaker_test",
    ...overrides,
  };
}

function doseLog(overrides: Partial<DoseLog> = {}): DoseLog {
  return {
    id: "dose_test",
    circleId: "circle_test",
    ownerId: "owner_test",
    medicationId: "med_primary",
    medicationName: "Test medication",
    dosage: "1 tablet",
    scheduledDate: "2026-12-13",
    scheduledTime: "08:00",
    timeSlot: "morning",
    status: "taken",
    loggedBy: "elderly_test",
    alertAcknowledged: false,
    ...overrides,
  };
}

test("local date and datetime helpers use the supplied local date", () => {
  const date = new Date(2026, 11, 3, 9, 5, 7);

  assert.equal(getLocalDateString(date), "2026-12-03");
  assert.equal(getLocalDateTimeIso(date), "2026-12-03T09:05:07");
  assert.equal(getOffsetDateString(1, date), "2026-12-02");
});

test("12-hour time formatting handles midnight, noon, and afternoon", () => {
  assert.equal(formatTime12h("00:05"), "12:05 AM");
  assert.equal(formatTime12h("12:00"), "12:00 PM");
  assert.equal(formatTime12h("19:10"), "7:10 PM");
  assert.equal(formatTime12h("not-a-time"), "not-a-time");
});

test("taken-late detection respects status, threshold, and explicit late note", () => {
  assert.equal(isDoseTakenLate(null), false);
  assert.equal(isDoseTakenLate(doseLog({ status: "pending", takenAtIso: "2026-12-13T09:00:00" })), false);
  assert.equal(isDoseTakenLate(doseLog({ takenAtIso: "2026-12-13T08:29:00" })), false);
  assert.equal(isDoseTakenLate(doseLog({ takenAtIso: "2026-12-13T08:30:00" })), true);
  assert.equal(isDoseTakenLate(doseLog({ takenAtIso: "2026-12-13T08:05:00", note: "Marked late by caretaker" })), true);
});

test("scheduled-time overdue check uses the supplied clock and threshold", () => {
  const now = new Date(2026, 11, 13, 10, 0);

  assert.equal(isScheduledTimeOverdue("09:30", 30, now), true);
  assert.equal(isScheduledTimeOverdue("09:45", 30, now), false);
  assert.equal(isScheduledTimeOverdue("10:15", 30, now), false);
  assert.equal(isScheduledTimeOverdue("invalid", 30, now), false);
});

test("today schedule sorts active medications and assigns effective statuses", () => {
  const now = new Date(2026, 11, 13, 10, 0);
  const medications = [
    medication({ id: "med_upcoming", name: "Upcoming", scheduleTime: "11:00" }),
    medication({ id: "med_inactive", name: "Inactive", scheduleTime: "07:00", active: false }),
    medication({ id: "med_due", name: "Due soon", scheduleTime: "10:30" }),
    medication({ id: "med_overdue", name: "Overdue", scheduleTime: "08:00" }),
    medication({ id: "med_taken", name: "Taken", scheduleTime: "09:00" }),
  ];
  const logs = [
    doseLog({
      id: "dose_taken",
      medicationId: "med_taken",
      scheduledTime: "09:00",
      status: "taken",
      takenAtIso: "2026-12-13T09:02:00",
    }),
  ];

  const schedule = buildTodaySchedule(medications, logs, 30, now);

  assert.deepEqual(schedule.map((item) => item.medication.id), [
    "med_overdue",
    "med_taken",
    "med_due",
    "med_upcoming",
  ]);
  assert.deepEqual(schedule.map((item) => item.effectiveStatus), [
    "overdue",
    "taken",
    "due_soon",
    "upcoming",
  ]);
  assert.equal(schedule[1].todayLog?.id, "dose_taken");
  assert.equal(schedule[0].todayLog, null);
});

test("yesterday's dose log does not override today's medication status", () => {
  const now = new Date(2026, 11, 13, 10, 0);
  const medicationItem = medication({ scheduleTime: "08:00" });
  const yesterdayLog = doseLog({
    scheduledDate: "2026-12-12",
    status: "taken",
  });

  const [item] = buildTodaySchedule([medicationItem], [yesterdayLog], 30, now);

  assert.equal(item.todayLog, null);
  assert.equal(item.effectiveStatus, "overdue");
});

test("adherence analytics calculate the seven-day totals and ignore pending logs", () => {
  const now = new Date(2026, 11, 13, 12, 0);
  const medications = [
    medication({ id: "med_primary", name: "Primary", stockCount: 7 }),
    medication({ id: "med_empty", name: "No history", stockCount: 50 }),
    medication({ id: "med_inactive", name: "Inactive low stock", stockCount: 1, active: false }),
  ];
  const logs = [
    doseLog({ id: "taken_today_1", status: "taken", scheduledDate: "2026-12-13", timeSlot: "morning" }),
    doseLog({ id: "taken_today_2", status: "taken", scheduledDate: "2026-12-13", timeSlot: "morning" }),
    doseLog({ id: "missed_today", status: "missed", scheduledDate: "2026-12-13", timeSlot: "morning" }),
    doseLog({ id: "pending_today", status: "pending", scheduledDate: "2026-12-13", timeSlot: "afternoon" }),
    doseLog({
      id: "skipped_week",
      medicationId: "med_removed",
      medicationName: "Removed medication",
      scheduledDate: "2026-12-07",
      status: "skipped",
      timeSlot: "night",
    }),
    doseLog({ id: "outside_window", scheduledDate: "2026-12-06", status: "missed" }),
  ];

  const summary = computeAdherenceAnalytics(medications, logs, now);

  assert.equal(summary.dailySeries.length, 7);
  assert.equal(summary.dailySeries[0].date, "2026-12-07");
  assert.equal(summary.dailySeries[6].date, "2026-12-13");
  assert.equal(summary.dailySeries[6].taken, 2);
  assert.equal(summary.dailySeries[6].missed, 1);
  assert.equal(summary.dailySeries[6].total, 3);
  assert.equal(summary.dailySeries[6].rate, 67);

  assert.equal(summary.takenCount, 2);
  assert.equal(summary.missedCount, 1);
  assert.equal(summary.skippedCount, 1);
  assert.equal(summary.totalCompletedOrMissed, 4);
  assert.equal(summary.overallRate, 50);

  const morning = summary.slotBreakdown.find((slot) => slot.slot === "morning");
  const night = summary.slotBreakdown.find((slot) => slot.slot === "night");
  assert.equal(morning?.total, 3);
  assert.equal(morning?.rate, 67);
  assert.equal(night?.total, 1);
  assert.equal(night?.rate, 0);

  const primary = summary.medicationBreakdown.find((item) => item.medicationId === "med_primary");
  const removed = summary.medicationBreakdown.find((item) => item.medicationId === "med_removed");
  assert.equal(primary?.total, 3);
  assert.equal(primary?.rate, 67);
  assert.equal(removed?.total, 1);
  assert.equal(removed?.rate, 0);

  assert.deepEqual(summary.lowStockMedications.map((item) => item.id), ["med_primary"]);
});
