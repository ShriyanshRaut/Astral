import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { createStore } from "zustand/vanilla";
import { watchMissionRefresh } from "../src/lib/missionRefresh.js";

function fixture(t, owner = "A", hosted = true) {
  const browser = Object.assign(new EventTarget(), {
    document: new EventTarget(), navigator: { onLine: true }, BroadcastChannel: globalThis.BroadcastChannel,
  });
  const store = createStore(() => ({ loaded: true, writeRevision: 0, tasks: [] }));
  const channels = [];
  let reads = 0;
  const client = {
    channel(topic, options) {
      const channel = {
        topic, options,
        on(type, filter, notify) {
          this.type = type;
          this.filter = filter;
          this.notify = notify;
          return this;
        },
        subscribe(status) { this.status = status; },
      };
      channels.push(channel);
      return channel;
    },
    async removeChannel(channel) { channel.removed = true; channel.status("CLOSED"); },
  };
  const stop = watchMissionRefresh(store, () => reads++, browser, 1, { owner, client: hosted ? client : null });
  t.after(stop);
  return { channels, store, stop, reads: () => reads };
}

test("private subscription reconciles joins and duplicates without trusting payload data", async t => {
  const f = fixture(t);
  await wait(10);
  const [channel] = f.channels;
  assert.equal(channel.topic, "astral:tasks:A");
  assert.equal(channel.options.config.private, true);
  assert.equal(channel.type, "broadcast");
  assert.deepEqual(channel.filter, { event: "changed" });
  channel.status("SUBSCRIBED");
  await wait(10);
  assert.equal(f.reads(), 1);
  assert.equal(f.store.getState().liveStatus, "connected");
  const event = { payload: { change_id: "first", text: "Never render this" } };
  channel.notify(event);
  channel.notify({ payload: { change_id: "second" } });
  await wait(10);
  channel.notify(event);
  channel.notify({ payload: {} });
  await wait(10);
  assert.equal(f.reads(), 2);
  assert.deepEqual(f.store.getState().tasks, []);
  channel.status("SUBSCRIBED");
  await wait(10);
  assert.equal(f.reads(), 3);
});

test("failed subscription falls back and logout cancels the pending reconnect", async t => {
  const f = fixture(t);
  await wait(10);
  const [channel] = f.channels;
  channel.status("TIMED_OUT");
  assert.equal(f.store.getState().liveStatus, "fallback");
  f.store.setState({ syncStatus: "local" });
  channel.notify({ payload: { change_id: "late" } });
  channel.status("SUBSCRIBED");
  await wait(10);
  assert.equal(channel.removed, true);
  assert.equal(f.reads(), 0);
  assert.equal(f.store.getState().liveStatus, "fallback");
});

test("two tabs exchange only confirmed change signals for the same account", async t => {
  const writer = fixture(t, "one", false);
  const same = fixture(t, "one", false);
  const other = fixture(t, "two", false);
  writer.store.setState({ busy: true });
  await wait(20);
  assert.equal(same.reads(), 0);
  writer.store.setState({ busy: false, writeRevision: 1 });
  for (let i = 0; i < 50 && !same.reads(); i++) await wait(10);
  assert.equal(same.reads(), 1);
  assert.equal(other.reads(), 0);
  assert.equal(writer.reads(), 0);
  same.stop();
  writer.store.setState({ writeRevision: 2 });
  await wait(20);
  assert.equal(same.reads(), 1);
  assert.equal(other.reads(), 0);
});

test("dispose before join prevents a stale subscription", async t => {
  const f = fixture(t);
  f.stop();
  await wait(10);
  assert.equal(f.channels.length, 0);
});
