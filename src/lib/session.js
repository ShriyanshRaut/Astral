import { createAccountStore } from "../store/useStore.js";

export function signInWithProvider(client, provider, redirectTo) {
  const options = { redirectTo };
  // Google's browser session survives signing out of Astral.
  if (provider === "google") options.queryParams = { prompt: "select_account" };
  return client.auth.signInWithOAuth({ provider, options });
}

// Attach exactly one listener after Supabase has finished processing any OAuth callback.
// All network work is outside the auth callback. Each identity gets a new store.
export function watchSession(client, publish, storage, events = globalThis.window) {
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
  let signOutAttempt = null;
  let lockedId = null;
  const timeout = setTimeout(() => {
    if (!closed) publish({ status: "unavailable" });
  }, 20000);

  function forget() {
    clearTimeout(loadTimer);
    current?.store.getState().dispose();
    current = null;
  }

  // Supabase broadcasts SIGNED_OUT only when sign-out succeeds. Other tabs
  // must stop showing this account's data even while the request is pending.
  function onStorage(event) {
    if (closed || event.key !== lockKey || !current || event.newValue !== current.id) return;
    if (pendingLogout() !== current.id) return;
    lockedId = current.id;
    forget();
    publish({ status: "logoutPending" });
  }

  function onAuth(event, session) {
    if (closed) return;
    clearTimeout(timeout);
    const user = session?.user;
    if (event === "SIGNED_OUT" || !user?.id) {
      const previousId = lockedId ?? current?.id;
      forget();
      signOutAttempt = null;
      lockedId = null;
      if (previousId && pendingLogout() === previousId) pendingLogout(null);
      publish({ status: "anonymous" });
      return;
    }
    if (lockedId === user.id) return;
    if (lockedId) {
      // A different account signed in. Ignore the old sign-out's eventual result.
      signOutAttempt = null;
      if (pendingLogout() === lockedId) pendingLogout(null);
      lockedId = null;
    }
    if (pendingLogout() === user.id) {
      forget();
      lockedId = user.id;
      publish({ status: "logoutError" });
      return;
    }
    if (current?.id !== user.id) {
      forget();
      const store = createAccountStore(client, user.id);
      current = { id: user.id, store };
      loadTimer = setTimeout(() => store.getState().fetchCloudTasks(), 0);
    }
    if (event === "TOKEN_REFRESHED" && current.store.getState().sessionExpired) {
      // Defer the read until Supabase releases the auth lock. Never repeat a write.
      const { store } = current;
      clearTimeout(loadTimer);
      loadTimer = setTimeout(() => {
        if (store.getState().sessionExpired) store.getState().fetchCloudTasks();
      }, 0);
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
  events?.addEventListener("storage", onStorage);
  start();

  return {
    async signOut() {
      if (closed || signOutAttempt || (!current && !lockedId)) return;
      const attempt = Symbol();
      signOutAttempt = attempt;
      lockedId = current?.id ?? lockedId;
      forget();
      pendingLogout(lockedId);
      publish({ status: "signingOut" });
      try {
        const { error } = await client.auth.signOut({ scope: "local" });
        if (error) throw error;
        if (signOutAttempt === attempt) onAuth("SIGNED_OUT", null);
      } catch {
        if (closed || signOutAttempt !== attempt) return;
        // Keep private data hidden even if the server could not revoke the session.
        signOutAttempt = null;
        publish({ status: "logoutError" });
      }
    },
    close() {
      closed = true;
      clearTimeout(timeout);
      events?.removeEventListener("storage", onStorage);
      subscription?.unsubscribe();
      forget();
    },
  };
}

// A frozen history entry may miss a sign-out or account switch in another tab.
// Remove private UI before the browser caches the page and restore from Auth.
export function watchPageSession(client, publish, browser, flush) {
  let watcher = watchSession(client, publish, undefined, browser);
  function hide(event) {
    if (!event.persisted || !watcher) return;
    watcher.close();
    watcher = null;
    flush(() => publish({ status: "checking" }));
  }
  function show(event) {
    if (event.persisted && !watcher) watcher = watchSession(client, publish, undefined, browser);
  }
  browser.addEventListener("pagehide", hide);
  browser.addEventListener("pageshow", show);
  return {
    signOut: () => watcher?.signOut(),
    close() {
      browser.removeEventListener("pagehide", hide);
      browser.removeEventListener("pageshow", show);
      watcher?.close();
      watcher = null;
    },
  };
}
