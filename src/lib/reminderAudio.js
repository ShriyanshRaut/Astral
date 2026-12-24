// One player per document. Only decode the bundled bell, never mission data.
const players = new WeakMap();
const file = "/astral-reminder.ogg";

function player(browser) {
  if (!players.has(browser)) {
    const audio = new browser.Audio(file);
    audio.preload = "auto";
    audio.volume = 0.9;
    players.set(browser, { audio });
  }
  return players.get(browser);
}

// Run synchronously from a user gesture. A timer alone may not unlock audio.
export function prepareBell(browser) {
  try {
    const state = player(browser);
    if (!browser.AudioContext) return;
    if (!state.context || state.context.state === "closed") {
      const context = new browser.AudioContext();
      state.context = context;
      state.buffer = null;
      state.ready = browser.fetch(file)
        .then(response => response.arrayBuffer())
        .then(bytes => context.decodeAudioData(bytes))
        .then(buffer => { if (state.context === context) state.buffer = buffer; })
        .catch(() => {}); // The media element remains available.
    }
    if (state.context.state === "suspended") state.context.resume().catch(() => {});
  } catch {
    // Unsupported audio must never prevent a desktop banner.
  }
}

export function releaseBell(browser) {
  const state = players.get(browser);
  if (!state) return;
  players.delete(browser);
  state.audio.pause?.();
  state.context?.close().catch(() => {});
}

export async function playBell(browser) {
  try {
    const state = player(browser);
    const { audio, context } = state;
    if (context?.state === "running" && !state.buffer && state.ready) {
      // Give the first test click a chance to use the same player as later reminders.
      await Promise.race([state.ready, new Promise(resolve => setTimeout(resolve, 350))]);
      if (players.get(browser) !== state) return false;
    }
    const { buffer } = state;
    if (context?.state === "running" && buffer) {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start(context.currentTime + 0.2);
      return true;
    }
    // Keep this call synchronous with the test button click where possible.
    audio.currentTime = 0;
    const started = audio.play();
    if (!started) return true;
    let timeout;
    try {
      await Promise.race([started, new Promise((_, reject) => {
        timeout = setTimeout(reject, 2500);
      })]);
      return true;
    } catch {
      audio.pause?.();
      return false;
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return false;
  }
}
