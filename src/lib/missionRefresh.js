import { remindersEnabled } from "./reminders.js";
import { watchMissionUpdates } from "./missionUpdates.js";

// A tab can receive focus, visibilitychange and pageshow together. Coalesce
// them into one read, and never replay a write after a lost response.
export function watchMissionRefresh(store, reload, browser = window, delay = 250, updates) {
  const { document, navigator } = browser;
  let timer;
  let waiting = false;

  function available() {
    // A background reminder must reflect remote completions and reschedules.
    return navigator.onLine !== false && (!document.hidden ||
      (updates?.owner && remindersEnabled(browser, updates.owner)));
  }

  function refresh() {
    timer = undefined;
    if (!available()) return;
    const state = store.getState();
    if (state.syncStatus === "local") return; // disposed account
    if (state.busy) {
      waiting = true;
      return;
    }
    // The session controller owns the very first load.
    if (state.loaded || state.error) reload();
  }

  function schedule() {
    if (!available()) {
      clearTimeout(timer);
      timer = undefined;
      waiting = false;
      return;
    }
    // Bound the wait even if another client is continuously editing.
    if (timer !== undefined) return;
    waiting = false;
    timer = setTimeout(refresh, delay);
  }

  function restored(event) {
    if (event.persisted) schedule();
  }

  const stopUpdates = updates && watchMissionUpdates({ ...updates, store, browser, schedule });
  const unsubscribe = store.subscribe(state => {
    if (waiting && !state.busy) schedule();
  });
  browser.addEventListener("online", schedule);
  browser.addEventListener("focus", schedule);
  browser.addEventListener("pageshow", restored);
  document.addEventListener("visibilitychange", schedule);
  return () => {
    clearTimeout(timer);
    unsubscribe();
    stopUpdates?.();
    browser.removeEventListener("online", schedule);
    browser.removeEventListener("focus", schedule);
    browser.removeEventListener("pageshow", restored);
    document.removeEventListener("visibilitychange", schedule);
  };
}
