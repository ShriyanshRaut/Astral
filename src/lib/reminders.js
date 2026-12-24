import { playBell, prepareBell } from "./reminderAudio.js";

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

function banner(browser, owner, options, test = false) {
  const silent = !soundEnabled(browser, owner) || (test && typeof browser.Audio === "function");
  return new browser.Notification("Astral", { ...options, silent });
}

export function remindersEnabled(browser, owner) {
  try {
    return browser.Notification?.permission === "granted" &&
      browser.localStorage.getItem(preferenceKey(owner)) === "on";
  } catch {
    return false;
  }
}

export async function notifyDue(browser, owner, minute, active, report = () => {}) {
  const key = "astral-notified:" + owner;
  const playedKey = "astral-played:" + owner;
  async function deliver() {
    if (!active() || !remindersEnabled(browser, owner)) return false;
    const storage = browser.localStorage;
    const first = storage.getItem(key) !== minute;
    if (first) {
      banner(browser, owner, { body: "You have missions due now.", tag: key + minute });
      storage.setItem(key, minute);
    }
    // A tab denied playback must not suppress an unlocked tab's chime.
    if (soundEnabled(browser, owner) && typeof browser.Audio === "function" &&
        storage.getItem(playedKey) !== minute) {
      const played = await playBell(browser);
      if (played) storage.setItem(playedKey, minute);
      if (active()) report(played);
    }
    return first;
  }
  try {
    return browser.navigator.locks
      ? await browser.navigator.locks.request(key, deliver)
      : await deliver();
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
    const notice = banner(browser, owner, {
      body: "Test reminder from Astral.", tag: "astral-reminder-test",
    }, true);
    if (soundEnabled(browser, owner) && typeof browser.Audio === "function") {
      prepareBell(browser);
      playBell(browser).then(played => {
        if (!played) onSoundError?.("Sound could not play. Unmute this tab and allow site audio.");
      });
    }
    report("requested");
    notice.onshow = () => report("shown");
    notice.onerror = () => report("failed");
  } catch {
    report("failed");
  }
}
