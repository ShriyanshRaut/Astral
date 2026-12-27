import test from "node:test";
import assert from "node:assert/strict";
import { suggestTimes } from "../src/lib/schedule.js";

const date = "2026-12-25";
const now = new Date(date + "T10:13:00");
const tomorrow = "2026-12-26";

test("suggestions leave preparation time and space around active reminders", () => {
  const tasks = [{date, dueTime:"10:48:00"}, {date, dueTime:"11:30", completed:true}, {date, dueTime:""}];
  assert.deepEqual(suggestTimes(tasks,date,now), ["11:30","12:00","12:30"]);
  assert.deepEqual(suggestTimes([],date,now), ["10:30","11:00","11:30"]);
});

test("suggestions prefer the typed time or 9am on future days and never change the draft", () => {
  assert.ok(suggestTimes([],tomorrow,now).includes("09:00"));
  const tasks = Object.freeze([Object.freeze({date:tomorrow, dueTime:"16:00"})]);
  assert.deepEqual(suggestTimes(tasks,tomorrow,now,"16:00"), ["15:30","16:30","17:00"]);
  assert.ok(!suggestTimes([],tomorrow,now,"16:00").includes("16:00"));
});

test("past and exhausted dates return no times, including conflicts across midnight", () => {
  assert.deepEqual(suggestTimes([],"2026-12-24",now),[]);
  const late = new Date(date + "T23:38:00");
  assert.deepEqual(suggestTimes([],date,late),["23:45"]);
  assert.deepEqual(suggestTimes([{date:tomorrow,dueTime:"00:10"}],date,late),[]);
});
