import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate as tick } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import { signInWithProvider, watchSession, watchPageSession } from "../src/lib/session.js";

test("every Google sign-in requests account selection without changing GitHub", async () => {
  const client = createClient("https://fixture.invalid", "local-test", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const origin = "http://localhost:5173";
  for (const provider of ["google", "github", "google"]) {
    const { data, error } = await signInWithProvider(client, provider, origin);
    assert.ifError(error);
    const params = new URL(data.url).searchParams;
    assert.equal(params.get("redirect_to"), origin);
    assert.equal(params.get("provider"), provider);
    assert.deepEqual(params.getAll("prompt"), provider === "google" ? ["select_account"] : []);
  }
});

function fixture(error = null, storage, events) {
  let notify, state, unsubscribed = false;
  const client = { auth: {
    initialize: async () => ({ error }),
    onAuthStateChange: callback => {
      notify = callback;
      return { data: { subscription: { unsubscribe() { unsubscribed = true; } } } };
    },
    signOut: async () => ({ error: null }),
  } };
  const watcher = watchSession(client, s => { state = s; }, storage, events);
  return { watcher, client, state: () => state, closed: () => unsubscribed,
    emit: (event, id) => notify(event, id ? {user:{id}} : null) };
}

test("auth transitions isolate accounts and ignore repeated sign-in and token refresh", async () => {
  const f = fixture();
  await tick();
  f.emit("INITIAL_SESSION", "A");
  const a = f.state().store;
  a.setState({ tasks: [{text:"Private"}], loaded:true });
  f.emit("SIGNED_IN", "A");
  f.emit("TOKEN_REFRESHED", "A");
  assert.equal(f.state().store, a);
  f.emit("SIGNED_IN", "B");
  assert.deepEqual(a.getState().tasks, []);
  assert.notEqual(f.state().store, a);
  assert.equal(f.state().store.getState().loaded, false);
  assert.deepEqual(f.state().store.getState().tasks, []);
  f.emit("SIGNED_OUT");
  assert.equal(f.state().status, "anonymous");
  f.watcher.close();
  assert.ok(f.closed());
});

test("failed sign-out locks the dashboard until retry succeeds", async () => {
  const f = fixture();
  await tick();
  f.emit("INITIAL_SESSION", "A");
  f.client.auth.signOut = async () => ({error:new Error("offline")});
  await f.watcher.signOut();
  f.emit("SIGNED_IN", "A");
  assert.equal(f.state().status, "logoutError");
  let scope;
  f.client.auth.signOut = async options => { scope = options.scope; return {error:null}; };
  await f.watcher.signOut();
  assert.equal(scope, "local");
  assert.equal(f.state().status, "anonymous");
  f.watcher.close();
});

test("OAuth failure and StrictMode cleanup cannot restore a stale identity", async () => {
  const failed = fixture(new Error("denied"));
  const abandoned = fixture();
  abandoned.watcher.close();
  await tick();
  assert.equal(failed.state().status, "callbackError");
  assert.equal(abandoned.state(), undefined);
  failed.watcher.close();
});

test("a pending local sign-out survives reloading the same account", async () => {
  const map = new Map();
  const storage = { getItem: k => map.get(k), setItem: (k,v) => map.set(k,v), removeItem: k => map.delete(k) };
  const first = fixture(null, storage);
  await tick();
  first.emit("INITIAL_SESSION", "A");
  first.client.auth.signOut = async () => ({error:new Error("unreachable")});
  await first.watcher.signOut();
  first.watcher.close();
  const second = fixture(null, storage);
  await tick();
  second.emit("INITIAL_SESSION", "A");
  assert.equal(second.state().status, "logoutError");
  await second.watcher.signOut();
  assert.equal(second.state().status, "anonymous");
  assert.equal(map.size, 0);
  second.watcher.close();
});

function sharedBrowser() {
  const events = new EventTarget();
  const data = new Map();
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem(key, value) {
      data.set(key, value);
      events.dispatchEvent(Object.assign(new Event("storage"), { key, newValue: value }));
    },
    removeItem: key => data.delete(key),
  };
  return { storage, openTab: () => fixture(null, storage, events) };
}

test("sign-out immediately hides missions in another tab, including on failure and retry", async () => {
  const browser = sharedBrowser();
  const a = fixture(null, browser.storage);
  const other = browser.openTab();
  await tick();
  a.emit("INITIAL_SESSION", "A");
  other.emit("INITIAL_SESSION", "A");
  const oldStore = other.state().store;
  oldStore.setState({ tasks: [{ text: "Private" }], loaded: true });
  let finish;
  a.client.auth.signOut = () => new Promise(resolve => { finish = resolve; });
  const pending = a.watcher.signOut();
  assert.deepEqual(oldStore.getState().tasks, []);
  assert.equal(other.state().status, "logoutPending");
  finish({ error: new Error("network failure") });
  await pending;
  other.emit("TOKEN_REFRESHED", "A");
  assert.equal(other.state().status, "logoutPending");
  await other.watcher.signOut();
  a.emit("SIGNED_OUT");
  assert.equal(a.state().status, "anonymous");
  assert.equal(other.state().status, "anonymous");
  a.watcher.close();
  other.watcher.close();
});

test("a pending logout only locks its own account and a closed tab ignores storage events", async () => {
  const { storage, openTab } = sharedBrowser();
  const f = openTab();
  await tick();
  f.emit("INITIAL_SESSION", "B");
  storage.setItem("astral-sign-out-pending", "A");
  assert.equal(f.state().status, "ready");
  f.emit("SIGNED_IN", "A");
  assert.equal(f.state().status, "logoutError");
  f.emit("SIGNED_IN", "B");
  assert.equal(f.state().status, "ready");
  assert.equal(f.state().user.id, "B");
  f.watcher.close();
  storage.setItem("astral-sign-out-pending", "B");
  assert.equal(f.state().status, "ready");
});

test("a late sign-out response cannot replace a newer account's session", async () => {
  const f = fixture();
  await tick();
  f.emit("INITIAL_SESSION", "A");
  let finish;
  f.client.auth.signOut = () => new Promise(resolve => { finish = resolve; });
  const pending = f.watcher.signOut();
  f.emit("SIGNED_IN", "B");
  finish({ error: null });
  await pending;
  assert.equal(f.state().status, "ready");
  assert.equal(f.state().user.id, "B");
  f.watcher.close();
});

test("history restore discards the frozen dashboard and reads the current identity once", async () => {
  const browser = new EventTarget();
  const listeners = [];
  const client = { auth: {
    initialize: async () => ({}),
    onAuthStateChange(callback) {
      listeners.push(callback);
      return { data: { subscription: { unsubscribe() {} } } };
    },
  } };
  let state;
  const watcher = watchPageSession(client, value => { state = value; }, browser, fn => fn());
  const history = type => browser.dispatchEvent(Object.assign(new Event(type), { persisted: true }));
  await tick();
  listeners[0]("INITIAL_SESSION", { user: { id: "A" } });
  const old = state.store;
  old.setState({ loaded: true, tasks: [{ text: "private" }] });
  history("pagehide");
  assert.equal(state.status, "checking");
  assert.deepEqual(old.getState().tasks, []);
  history("pageshow");
  history("pageshow");
  await tick();
  assert.equal(listeners.length, 2);
  listeners[1]("INITIAL_SESSION", { user: { id: "B" } });
  listeners[0]("SIGNED_IN", { user: { id: "A" } });
  assert.equal(state.user.id, "B");
  assert.deepEqual(state.store.getState().tasks, []);
  watcher.close();
  history("pageshow");
  await tick();
  assert.equal(listeners.length, 2);
});

test("a refreshed token schedules one recovery read after expiry outside the auth callback", async () => {
  const f = fixture();
  await tick();
  f.emit("INITIAL_SESSION", "A");
  const store = f.state().store;
  let reads = 0;
  store.setState({ sessionExpired: true, fetchCloudTasks() {
    reads++;
    store.setState({ sessionExpired: false });
  } });
  f.emit("TOKEN_REFRESHED", "A");
  f.emit("TOKEN_REFRESHED", "A");
  assert.equal(reads, 0);
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(reads, 1);
  f.emit("TOKEN_REFRESHED", "A");
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(reads, 1);
  f.watcher.close();
});
