import { prepareBell, releaseBell } from "../src/lib/reminderAudio.js";
import test from "node:test";
import assert from "node:assert/strict";
import { validSchedule, dueCounts } from "../src/lib/schedule.js";
import { notifyDue, preferenceKey, soundKey, testReminder, permissionStatus } from "../src/lib/reminders.js";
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
  assert.equal(messages[0].options.silent,false);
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

test("one chime per scheduled minute, separate test sound, account-specific mute", async () => {
  const prefs = new Map([[preferenceKey("A"),"on"]]);
  const plays = [], notices = [];
  const browser = {
    localStorage:{getItem:k => prefs.get(k), setItem:(k,v) => prefs.set(k,v)},
    navigator:{},
    Notification: class {
      static permission = "granted";
      static requestPermission() {}
      constructor(title, options) { notices.push(options); }
    },
    Audio: class {
      constructor(src) { this.src = src; }
      async play() { plays.push(this.src); }
    },
  };
  const send = minute => notifyDue(browser, "A", minute, () => true);
  await send("12:10");
  await send("12:10");
  assert.equal(plays.length,1);
  assert.equal(plays[0], "/astral-reminder-double.ogg");
  testReminder(browser, () => {}, "A");
  assert.equal(plays.length,2);
  prefs.set(soundKey("A"), "off");
  await send("12:11");
  testReminder(browser, () => {}, "A");
  assert.equal(plays.length,2);
  testReminder(browser, () => {}, "B");
  assert.equal(plays.length,3);
  assert.equal(notices.length,5);
  assert.deepEqual(notices.map(n => n.silent), [false, true, true, true, true]);
  let error;
  browser.Audio.prototype.play = async () => { throw new Error("autoplay blocked"); };
  testReminder(browser, () => {}, "B", reason => {error = reason;});
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(error, /Unmute/);
  assert.equal(notices.length,6);
});

test("blocked tab leaves the scheduled bell available for a second tab without another banner", async () => {
  const prefs = new Map([[preferenceKey("A"),"on"]]);
  let banners = 0, bells = 0, chain = Promise.resolve();
  const shared = {
    navigator:{locks:{request(key, fn) { chain = chain.then(fn); return chain; }}},
    localStorage:{getItem:key => prefs.get(key), setItem:(key,value) => prefs.set(key,value)},
    Notification: class {
      static permission = "granted";
      constructor() { banners++; }
    },
  };
  const blocked = {...shared, Audio: class { async play() { throw new Error("blocked"); } }};
  const ready = {...shared, Audio: class { async play() { bells++; } }};
  const results = [];
  const send = tab => notifyDue(tab, "A", "15:00", () => true, result => results.push(result));
  await Promise.all([send(blocked), send(ready), send(ready)]);
  assert.deepEqual(results,[false,true]);
  assert.equal(banners,1);
  assert.equal(bells,1);
});

test("gesture prepares one decoded bell and the later reminder uses it without another click", async () => {
  let resumes = 0, starts = 0, closes = 0, requests = 0;
  const prefs = new Map([[preferenceKey("A"),"on"]]);
  const browser = {
    navigator:{},
    localStorage:{getItem:key => prefs.get(key), setItem:(key,value) => prefs.set(key,value)},
    Notification: class { static permission = "granted"; },
    Audio: class { pause() {} play() { throw Error("media playback requires a click"); } },
    fetch: async () => { requests++; return {arrayBuffer:async () => new ArrayBuffer(1)}; },
    AudioContext: class {
      state = "suspended";
      currentTime = 3;
      async resume(){this.state="running"; resumes++;}
      async close(){closes++;}
      async decodeAudioData(){return "decoded bell";}
      createBufferSource(){
        return { connect(){}, start(when) {
          assert.equal(this.buffer, "decoded bell");
          assert.ok(when > 3);
          starts++;
          queueMicrotask(() => this.onended());
        }};
      }
    },
  };
  prepareBell(browser);
  prepareBell(browser);
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(starts,0);
  await notifyDue(browser,"A","14:10",() => true);
  await notifyDue(browser,"A","14:10",() => true);
  releaseBell(browser);
  assert.deepEqual({resumes, starts, closes, requests},{resumes:1, starts:1, closes:1, requests:1});
});

test("a stalled Web Audio clock falls back to the media element before marking delivery", async () => {
  const prefs = new Map([[preferenceKey("A"), "on"]]);
  const events = [];
  const browser = {
    navigator: {},
    localStorage: { getItem: k => prefs.get(k), setItem: (k,v) => prefs.set(k,v) },
    Notification: class {
      static permission = "granted";
      constructor(title, options) { events.push(options.silent ? "silent" : "system allowed"); }
    },
    Audio: class { async play() { events.push("fallback"); } },
    fetch: async () => ({ arrayBuffer: async () => new ArrayBuffer(1) }),
    AudioContext: class {
      state = "running";
      currentTime = 0;
      async decodeAudioData() { return "bell"; }
      createBufferSource() {
        return { connect() {}, start() { events.push("start"); }, stop() { events.push("stop"); } };
      }
    },
  };
  prepareBell(browser);
  const delivery = notifyDue(browser, "A", "14:11", () => true);
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(prefs.has("astral-played:A"), false);
  await delivery;
  assert.deepEqual(events, ["system allowed", "start", "stop", "fallback"]);
  assert.equal(prefs.get("astral-played:A"), "14:11");
});
