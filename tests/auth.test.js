import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate as tick } from "node:timers/promises";
import { watchSession } from "../src/lib/session.js";

function fixture(error = null, storage) {
  let notify, state, unsubscribed = false;
  const client = { auth: {
    initialize: async () => ({ error }),
    onAuthStateChange: callback => {
      notify = callback;
      return { data: { subscription: { unsubscribe() { unsubscribed = true; } } } };
    },
    signOut: async () => ({ error: null }),
  } };
  const watcher = watchSession(client, s => { state = s; }, storage);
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
