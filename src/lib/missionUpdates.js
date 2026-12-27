// Supabase reuses channels by topic. Wait for any previous subscription to
// finish leaving before a new component joins the same client's channel.
const leaving = new WeakMap();

export function watchMissionUpdates({ client, owner, store, browser, schedule }) {
  const topic = "astral:tasks:" + owner;
  let closed = false;
  let tab;
  let channel;
  let retry;
  let failures = 0;
  const seen = new Set();
  const active = () => !closed && store.getState().syncStatus !== "local";

  // This channel also works when the hosted broadcast migration is pending.
  // Nothing from a message is written into the store. Read back under RLS.
  if (browser.BroadcastChannel) {
    try {
      tab = new browser.BroadcastChannel(topic);
      tab.onmessage = ({ data }) => {
        if (active() && data === "changed") schedule();
      };
    } catch {
      // Browser privacy restrictions may disable same-origin messaging.
    }
  }

  const unsubscribe = store.subscribe((state, previous) => {
    if (state.syncStatus === "local") return close();
    if (tab && state.writeRevision !== previous.writeRevision) {
      try { tab.postMessage("changed"); } catch { tab.close(); tab = null; }
    }
  });

  function leave() {
    if (!channel) return;
    const old = channel;
    channel = null;
    const done = Promise.resolve().then(() => client.removeChannel(old)).catch(() => {});
    leaving.set(client, done);
  }

  function disconnected() {
    if (!active()) return;
    leave();
    store.setState({ liveStatus: "fallback" });
    const delay = Math.min(60000, 2000 * 2 ** failures++);
    retry = setTimeout(connect, delay);
  }

  async function connect() {
    await leaving.get(client);
    if (!active()) return;
    try {
      const joined = client.channel(topic, { config: { private: true } });
      channel = joined;
      joined.on("broadcast", { event: "changed" }, ({ payload }) => {
        if (!active() || channel !== joined) return;
        const id = payload?.change_id;
        if (typeof id !== "string" || !id || id.length > 64 || seen.has(id)) return;
        seen.add(id);
        if (seen.size > 128) seen.delete(seen.values().next().value);
        schedule();
      }).subscribe(status => {
        if (!active() || channel !== joined) return;
        if (status === "SUBSCRIBED") {
          failures = 0;
          store.setState({ liveStatus: "connected" });
          schedule(); // Cover the gap between the previous read and this join.
        } else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
          disconnected();
        }
      });
    } catch {
      disconnected();
    }
  }

  function close() {
    if (closed) return;
    closed = true;
    unsubscribe();
    clearTimeout(retry);
    tab?.close();
    leave();
  }

  if (client) connect();
  return close;
}
