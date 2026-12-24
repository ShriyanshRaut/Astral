// Browser preferences only. Keep mission text and task IDs out of notifications and storage.
export const preferenceKey = owner => "astral-reminders:" + owner;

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
    new browser.Notification("Astral", {
      body: "You have missions due now.", silent: true, tag: key + minute,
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
export function testReminder(browser, report) {
  if (permissionStatus(browser) !== "granted") {
    report("blocked");
    return;
  }
  try {
    const notice = new browser.Notification("Astral", {
      body: "Test reminder from Astral.", silent: true, tag: "astral-reminder-test",
    });
    report("requested");
    notice.onshow = () => report("shown");
    notice.onerror = () => report("failed");
  } catch {
    report("failed");
  }
}
