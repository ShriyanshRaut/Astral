// Browser preferences only. Keep mission text and task IDs out of notifications and storage.
export const preferenceKey = owner => "astral-reminders:" + owner;

export const soundKey = owner => "astral-reminder-sound:" + owner;

export function soundEnabled(browser, owner) {
  try {
    return browser.localStorage.getItem(soundKey(owner)) !== "off";
  } catch {
    return false;
  }
}

function deliverReminder(browser, owner, options, onSoundError) {
  const audible = soundEnabled(browser, owner);
  const canPlay = audible && typeof browser.Audio === "function";
  // Suppress duplicate system sounds when Astral plays its own chime.
  const notice = new browser.Notification("Astral", { ...options, silent: !audible || canPlay });
  if (canPlay) {
    const failed = () => onSoundError?.("Sound could not play. Unmute this tab, allow site audio and try again.");
    try {
      const audio = new browser.Audio("/astral-reminder.ogg");
      audio.volume = 0.7;
      audio.play().catch(failed);
    } catch {
      failed();
    }
  }
  return notice;
}

export function remindersEnabled(browser, owner) {
  try {
    return browser.Notification?.permission === "granted" &&
      browser.localStorage.getItem(preferenceKey(owner)) === "on";
  } catch {
    return false;
  }
}

export async function notifyDue(browser, owner, minute, active) {
  const key = "astral-notified:" + owner;
  function deliver() {
    if (!active() || !remindersEnabled(browser, owner)) return false;
    if (browser.localStorage.getItem(key) === minute) return false;
    deliverReminder(browser, owner, {
      body: "You have missions due now.", tag: key + minute,
    });
    browser.localStorage.setItem(key, minute);
    return true;
  }
  try {
    // Serialize same-profile tabs when Web Locks is available.
    return browser.navigator.locks
      ? await browser.navigator.locks.request(key, deliver)
      : deliver();
  } catch {
    return false;
  }
}

export function permissionStatus(browser) {
  return browser.Notification?.requestPermission ? browser.Notification.permission : "unsupported";
}

// Test delivery separately so it never consumes the scheduled reminder for this minute.
export function testReminder(browser, report, owner, onSoundError) {
  if (permissionStatus(browser) !== "granted") {
    report("blocked");
    return;
  }
  try {
    const notice = deliverReminder(browser, owner, {
      body: "Test reminder from Astral.", tag: "astral-reminder-test",
    }, onSoundError);
    report("requested");
    notice.onshow = () => report("shown");
    notice.onerror = () => report("failed");
  } catch {
    report("failed");
  }
}
