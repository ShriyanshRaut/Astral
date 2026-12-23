// A tab can receive focus, visibilitychange and pageshow together. Coalesce
// them into one read, and never replay a write after a lost response.
export function watchMissionRefresh(store, reload, browser = window, delay = 250) {
  const { document, navigator } = browser;
  let timer;
  let waiting = false;

  function available() {
    return !document.hidden && navigator.onLine !== false;
  }

  function refresh() {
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
    clearTimeout(timer);
    waiting = false;
    if (available()) timer = setTimeout(refresh, delay);
  }

  function restored(event) {
    if (event.persisted) schedule();
  }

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
    browser.removeEventListener("online", schedule);
    browser.removeEventListener("focus", schedule);
    browser.removeEventListener("pageshow", restored);
    document.removeEventListener("visibilitychange", schedule);
  };
}
