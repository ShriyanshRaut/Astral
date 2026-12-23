import { createAccountStore } from "../store/useStore.js";

// Attach exactly one listener after Supabase has finished processing any OAuth callback.
// All network work is outside the auth callback. Each identity gets a new store.
export function watchSession(client, publish, storage) {
  const lockKey = "astral-sign-out-pending";
  function pendingLogout(value) {
    try {
      const local = storage ?? globalThis.window?.localStorage;
      if (value === null) local?.removeItem(lockKey);
      else if (value) local?.setItem(lockKey, value);
      return local?.getItem(lockKey);
    } catch {
      // Keep the in-memory lock even when browser storage is unavailable.
      return null;
    }
  }

  let current, subscription, loadTimer;
  let closed = false;
  let signingOut = false;
  let logoutFailed = false;
  const timeout = setTimeout(() => {
    if (!closed) publish({ status: "unavailable" });
  }, 20000);

  function forget() {
    clearTimeout(loadTimer);
    current?.store.getState().dispose();
    current = null;
  }

  function onAuth(event, session) {
    if (closed || ((signingOut || logoutFailed) && event !== "SIGNED_OUT")) return;
    clearTimeout(timeout);
    const user = session?.user;
    if (event === "SIGNED_OUT" || !user?.id) {
      forget();
      signingOut = false;
      logoutFailed = false;
      pendingLogout(null);
      publish({ status: "anonymous" });
      return;
    }
    if (pendingLogout() === user.id) {
      forget();
      logoutFailed = true;
      publish({ status: "logoutError" });
      return;
    }
    if (current?.id !== user.id) {
      forget();
      const store = createAccountStore(client, user.id);
      current = { id: user.id, store };
      loadTimer = setTimeout(() => store.getState().fetchCloudTasks(), 0);
    }
    publish({ status: "ready", user, store: current.store });
  }

  async function start() {
    try {
      const { error } = await client.auth.initialize();
      if (closed) return;
      if (error) {
        clearTimeout(timeout);
        publish({ status: "callbackError" });
        return;
      }
      subscription = client.auth.onAuthStateChange(onAuth).data.subscription;
    } catch {
      clearTimeout(timeout);
      if (!closed) publish({ status: "unavailable" });
    }
  }
  start();

  return {
    async signOut() {
      if (closed || signingOut) return;
      signingOut = true;
      pendingLogout(current?.id);
      forget();
      publish({ status: "signingOut" });
      try {
        const { error } = await client.auth.signOut({ scope: "local" });
        if (error) throw error;
        if (signingOut) onAuth("SIGNED_OUT", null);
      } catch {
        if (closed || !signingOut) return;
        // Keep private data hidden even if the server could not revoke the session.
        logoutFailed = true;
        publish({ status: "logoutError" });
        signingOut = false;
      }
    },
    close() {
      closed = true;
      clearTimeout(timeout);
      subscription?.unsubscribe();
      forget();
    },
  };
}
