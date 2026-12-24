import test from "node:test";
import assert from "node:assert/strict";
import { countByDay, shiftDay, streakDays, weekSummary } from "../src/lib/productivity.js";

const counts = countByDay([
  { date: "2026-12-31", completed: true },
  { date: "2026-12-31", completed: true },
  { date: "2027-01-01", completed: true },
  { date: "2027-01-02", completed: false },
  { date: "2027-01-04", completed: true },
  { date: null, completed: true },
]);

test("Monday through Sunday across years counts only scheduled missions in that week", () => {
  const week = weekSummary(counts, "2027-01-03");
  assert.equal(week.days[0].iso, "2026-12-28");
  assert.equal(week.days[6].iso, "2027-01-03");
  assert.deepEqual([week.done, week.total, week.percent], [3, 4, 75]);
  assert.equal(weekSummary(counts, "2027-01-04").total, 1);
  assert.equal(weekSummary(counts, "2027-01-11").percent, 0);
});

test("streak counts distinct dates and forgiving mode skips only an incomplete today", () => {
  assert.equal(streakDays(counts, "2027-01-01", false), 2);
  assert.equal(streakDays(counts, "2027-01-02", false), 0);
  assert.equal(streakDays(counts, "2027-01-02", true), 2);
  assert.equal(streakDays(counts, "2027-01-03", true), 0);
  assert.equal(streakDays(counts, "2027-01-04", true), 1);
});

test("local date navigation preserves weekdays across DST, leap days and year boundaries", () => {
  assert.equal(shiftDay("2024-03-01", -1), "2024-02-29");
  for (const day of ["2026-03-08", "2026-11-01", "2026-12-31"]) {
    const next = shiftDay(day, 7);
    assert.equal(shiftDay(next, -7), day);
    assert.equal(new Date(next+"T12:00:00").getDay(), new Date(day+"T12:00:00").getDay());
  }
});
