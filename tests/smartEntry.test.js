import test from "node:test";
import assert from "node:assert/strict";
import { suggestMission } from "../src/lib/smartEntry.js";

const parse = input => suggestMission({ input, now: new Date("2026-12-31T23:50:14"), today: "2026-12-31", selectedDate: "2027-01-09",
  priority: "medium", dueTime: "", tagInput: "Work" });

test("smart entry previews the full draft, preserving tags and a year rollover", () => {
  assert.deepEqual(parse("Study DSA tomorrow at 6pm #Study #work !high"), {
    text:"Study DSA", date:"2027-01-01", dueTime:"18:00", priority:"high", tags:["Work","Study"],
  });
});

test("local times, weekdays and explicit dates are unambiguous", () => {
  assert.equal(parse("Review on Monday at 12 am").date, "2027-01-04");
  assert.equal(parse("Review on Monday at 12 am").dueTime, "00:00");
  assert.equal(parse("Review Thursday at 12:10PM").date, "2027-01-07");
  assert.equal(parse("Review Thursday at 12:10PM").dueTime, "12:10");
  assert.equal(parse("Review at 18:30 on 2028-02-29").date,"2028-02-29");
  assert.equal(parse("Review at 18:30 on 2028-02-29").dueTime,"18:30");
  assert.equal(parse("Review at 8am").date,"2027-01-09");
});

test("only trailing instructions are consumed and title spacing survives", () => {
  assert.equal(parse("  Talk  about tomorrow in C#   #dev  ").text, "Talk  about tomorrow in C#");
  assert.equal(parse("Read  chapter #1 at  7 PM").text,"Read  chapter #1");
  assert.deepEqual(parse("Plan #काम !CRITICAL").tags, ["Work", "काम"]);
});

test("empty titles, invalid times and ambiguous dates require review", () => {
  for (const input of ["tomorrow", "Task at 26:00","Task at 13pm","Task at 8",
    "Task today tomorrow","Task next Friday","Task 2027-02-29","Task at 2pm at 3pm",
    "Task !low !high","Plain title"]) assert.ok(parse(input).error, input);
});

test("relative times use the local clock across midnight regardless of calendar selection", () => {
  assert.deepEqual(parse("Take a break in 20 minutes #Rest !low"), {
    text:"Take a break", date:"2027-01-01", dueTime:"00:10", priority:"low", tags:["Work","Rest"],
  });
  assert.equal(parse("Review in 1 hour").dueTime, "00:50");
  assert.equal(parse("Review in 2 HRS").dueTime, "01:50");
  assert.equal(parse("Review in 5 mins").date, "2026-12-31");
});

test("relative time requires a single positive duration without competing dates or times", () => {
  for (const input of ["Task in 0 minutes", "Task in -2 hours", "Task in 1.5 hours",
    "Task tomorrow in 20 minutes", "Task in 1 hour at 6pm", "Task in 5 mins in 2 hours",
    "Task in 999999999999999 hours", "in 10 minutes"]) assert.ok(parse(input).error, input);
});
