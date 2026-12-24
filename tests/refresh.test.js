import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { createStore } from "zustand/vanilla";
import { watchMissionRefresh } from "../src/lib/missionRefresh.js";

function fixture(t, initial = {}) {
  const browser = Object.assign(new EventTarget(), {
    document: Object.assign(new EventTarget(), { hidden: false }),
    navigator: { onLine: true },
  });
  const store = createStore(() => ({ loaded: true, busy: false, ...initial }));
  let reads = 0;
  const close = watchMissionRefresh(store, () => { reads++; }, browser, 0);
  t.after(close);
  return {
    browser, store, close, reads: () => reads,
    focus: () => browser.dispatchEvent(new Event("focus")),
    visible: () => browser.document.dispatchEvent(new Event("visibilitychange")),
    online: () => browser.dispatchEvent(new Event("online")),
  };
}

test("restoring a visible tab coalesces focus, visibility and history events", async t => {
  const f = fixture(t);
  f.browser.dispatchEvent(new Event("pageshow"));
  await wait(5);
  assert.equal(f.reads(), 0);
  f.focus();
  f.visible();
  f.browser.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
  await wait(5);
  assert.equal(f.reads(), 1);
});

test("wait for foreground and connection, including after a failed initial load", async t => {
  const f = fixture(t, { loaded: false });
  f.focus();
  await wait(5);
  assert.equal(f.reads(), 0);
  f.store.setState({ error: "offline" });
  f.browser.navigator.onLine = false;
  f.focus();
  await wait(5);
  f.browser.document.hidden = true;
  f.browser.navigator.onLine = true;
  f.online();
  await wait(5);
  assert.equal(f.reads(), 0);
  f.browser.document.hidden = false;
  f.visible();
  await wait(5);
  assert.equal(f.reads(), 1);
});

test("reconnect during a save waits for confirmation and schedules just one read", async t => {
  const f = fixture(t, { busy: true });
  f.online();
  await wait(5);
  assert.equal(f.reads(), 0);
  f.store.setState({ busy: false });
  f.store.setState({ busy: false });
  await wait(5);
  assert.equal(f.reads(), 1);
});

test("closing a session clears queued work and disconnects old listeners", async t => {
  const f = fixture(t);
  f.focus();
  f.close();
  f.online();
  f.visible();
  await wait(5);
  assert.equal(f.reads(), 0);
  const g = fixture(t, { busy: true });
  g.focus();
  await wait(5);
  g.store.setState({ busy: false, loaded: false, syncStatus: "local" });
  await wait(5);
  assert.equal(g.reads(), 0);
});

test("background refresh follows reminder consent for the active account", async t => {
  const browser = Object.assign(new EventTarget(), {
    document: Object.assign(new EventTarget(), { hidden: true }),
    navigator: { onLine: true }, Notification: { permission:"granted" },
    localStorage: {getItem: key => key === "astral-reminders:A" ? "on" : null},
  });
  const reads = [];
  for (const owner of ["A","B"]) {
    const store = createStore(() => ({ loaded:true, busy:false }));
    t.after(watchMissionRefresh(store, () => reads.push(owner), browser, 0, {owner}));
  }
  browser.dispatchEvent(new Event("online"));
  await wait(10);
  assert.deepEqual(reads, ["A"]);
  browser.Notification.permission = "denied";
  browser.dispatchEvent(new Event("online"));
  await wait(10);
  assert.deepEqual(reads, ["A"]);
});
