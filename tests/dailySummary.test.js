import test from "node:test";
import assert from "node:assert/strict";
import { dailySummary } from "../src/lib/dailySummary.js";

const date = "2026-12-25";
const now = new Date(date + "T10:30:45");
const task = (dueTime, text = "Review") => ({ date, dueTime, text });

test("daily summary uses local minutes, excludes other dates and ignores finished deadlines", () => {
  const tasks = [task("10:29"), task("10:30:00"), task("15:00"), task("11:00"), task("11:00"),
    task(""), task("25:00"), {...task("09:00"), completed:true}, {...task("10:30"), date:"2026-12-24"}];
  assert.deepEqual(dailySummary(tasks,date,now,3), {
    total:8, done:1, open:7, due:1, overdue:1, untimed:2, toGoal:2,
    next:{time:"11:00", title:"Review", count:2},
  });
});

test("the same local time is upcoming tomorrow and overdue yesterday", () => {
  const tasks = [task("10:30"), task(null)];
  const before = dailySummary(tasks,date,new Date("2026-12-24T22:00"),5);
  const after = dailySummary(tasks,date,new Date("2026-12-26T01:00"),5);
  assert.equal(before.next.time,"10:30");
  assert.equal(before.due,0);
  assert.equal(after.overdue,1);
  assert.equal(after.untimed,1);
  assert.equal(after.next,null);
});

test("empty, completed and cleared days reflect the current rows and goal", () => {
  const tasks = [task("10:30"),task("11:00")].map(t => ({...t,completed:true}));
  const done = dailySummary(tasks,date,now,1);
  assert.equal(done.open,0);
  assert.equal(done.toGoal,0);
  assert.equal(done.next,null);
  assert.equal(dailySummary([],date,now,1).total,0);
});
