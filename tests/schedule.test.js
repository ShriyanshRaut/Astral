import test from "node:test";
import assert from "node:assert/strict";
import { validSchedule, dueCounts } from "../src/lib/schedule.js";
import { notifyDue, preferenceKey, testReminder, permissionStatus } from "../src/lib/reminders.js";
import { countByDay, weekSummary, weekInsights } from "../src/lib/productivity.js";

test("calendar validation and today's local minute ignore completed and undated tasks", () => {
  const date = "2026-12-24";
  assert.equal(validSchedule("2025-02-29", ""), false);
  assert.equal(validSchedule("2024-02-29", "23:59"), true);
  assert.equal(validSchedule(date, "10:60"), false);
  assert.equal(validSchedule(date, "00:00"), true);
  assert.equal(validSchedule(date, ""), true);
  const tasks = ["10:15", "10:15", "09:30", "11:00", ""].map(dueTime => ({date, dueTime}));
  tasks.push({date, dueTime:"10:15", completed:true}, {date:"2026-12-23", dueTime:"10:15"});
  assert.deepEqual(dueCounts(tasks, new Date(date+"T10:15:45")), {due:2, overdue:1});
});

test("weekly insights compare full scheduled weeks with the chosen goal", () => {
  const counts = countByDay(["2026-12-20", "2026-12-21", "2026-12-21", "2026-12-27"]
    .map(date => ({date, completed:true})).concat({date:"2026-12-26", completed:false}));
  assert.deepEqual(weekInsights(counts, weekSummary(counts,"2026-12-23"), 2),
    { remaining:1, activeDays:2, goalDays:1, previousDone:1, previousTotal:1 });
});

test("reminders require opt-in, permission and active account, deduplicated by local minute", async () => {
  const values = new Map(), messages = [];
  const browser = {
    localStorage:{ getItem:k => values.get(k), setItem:(k,v) => values.set(k,v) },
    navigator:{ locks:{request:(key,fn) => fn()} },
    Notification: class {
      static permission = "granted";
      constructor(title, options) { messages.push({title,options}); }
    },
  };
  const send = (minute="12:00", owner="A", active=true) => notifyDue(browser, owner, minute, () => active);
  assert.equal(await send(), false);
  values.set(preferenceKey("A"),"on");
  assert.equal(await send("12:00","B"), false);
  assert.equal(await send("12:00","A",false), false);
  assert.deepEqual(await Promise.all([send(),send()]),[true,false]);
  assert.equal(await send("12:01"), true);
  browser.Notification.permission = "denied";
  assert.equal(await send("12:02"), false);
  assert.equal(messages.length, 2);
  assert.equal(messages[0].options.silent,true);
  browser.localStorage.getItem = () => { throw Error("disabled"); };
  browser.Notification.permission = "granted";
  assert.equal(await send("12:03"),false);
});

test("test notifications report permission and delivery without claiming a banner appeared", () => {
  const events = [];
  const report = result => events.push(result);
  let notice;
  const browser = {Notification: class {
    static requestPermission() { throw Error("no implicit permission requests"); }
    static permission = "denied";
    constructor(title, options) {
      notice = this;
      assert.equal(options.tag, "astral-reminder-test");
      assert.equal(options.silent, true);
    }
  }};
  assert.equal(permissionStatus({}), "unsupported");
  testReminder(browser, report);
  assert.equal(notice, undefined);
  browser.Notification.permission = "granted";
  testReminder(browser, report);
  assert.deepEqual(events, ["blocked","requested"]);
  notice.onshow();
  assert.equal(events.at(-1), "shown");
  testReminder(browser, report);
  notice.onerror();
  assert.equal(events.at(-1), "failed");
  testReminder({Notification:{permission:"granted", requestPermission() {}}}, report);
  assert.equal(events.at(-1), "failed");
});
