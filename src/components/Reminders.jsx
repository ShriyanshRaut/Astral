import { useEffect, useState } from "react";
import { prepareBell, releaseBell } from "../lib/reminderAudio";
import { Bell } from "lucide-react";
import { soundEnabled, soundKey, preferenceKey, remindersEnabled, notifyDue, permissionStatus, testReminder } from "../lib/reminders";

export function ReminderDelivery({ owner, minute, due }) {
  const [blockedMinute, setBlockedMinute] = useState(null);
  useEffect(() => {
    const unlock = () => {
      if (remindersEnabled(window, owner) && soundEnabled(window, owner)) prepareBell(window);
    };
    window.addEventListener("click", unlock);
    window.addEventListener("keydown", unlock);
    window.addEventListener("astral-reminders", unlock);
    return () => {
      window.removeEventListener("click", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("astral-reminders", unlock);
      releaseBell(window);
    };
  }, [owner]);

  useEffect(() => {
    if (!due) return;
    let active = true;
    const check = () => notifyDue(window, owner, minute, () => active,
      played => setBlockedMinute(played ? null : minute));
    const otherTab = event => {
      if (event.key === "astral-played:" + owner && event.newValue === minute) setBlockedMinute(null);
    };
    check();
    window.addEventListener("astral-reminders", check);
    window.addEventListener("storage", otherTab);
    return () => {
      active = false;
      window.removeEventListener("astral-reminders", check);
      window.removeEventListener("storage", otherTab);
    };
  }, [owner, due, minute]);
  if (!due || blockedMinute !== minute) return null;
  return (
    <div role="status" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[99991] rounded-xl bg-slate-900 text-white px-4 py-3 shadow-lg">
      Reminder sound couldn’t play.{" "}
      <button className="underline" onClick={() => {
        prepareBell(window);
        window.dispatchEvent(new Event("astral-reminders"));
      }}>Retry sound</button>
    </div>
  );
}

const guidance = {
  unsupported: "Desktop notifications are unavailable here. Try a regular browser window on localhost.",
  denied: "Blocked by your browser. Allow notifications for this site in site permissions, then reload.",
  default: "Permission pending. Turn on reminders and choose Allow in the browser prompt.",
  granted: "Browser permission granted. Keep Astral open and synced. Mission titles stay private.",
};
const testResults = {
  requested: "Test requested. If no banner appears, check Ubuntu Settings → Notifications and Do Not Disturb.",
  shown: "The browser reported a notification. If you missed the banner, check Ubuntu’s notification history.",
  failed: "The browser could not show the notification. Check browser and Ubuntu notification settings.",
  blocked: "Notification permission is missing. Check site permissions and reload.",
};

export function ReminderSettings({ owner, theme }) {
  const [enabled, setEnabled] = useState(() => remindersEnabled(window, owner));
  const [sound, setSound] = useState(() => soundEnabled(window, owner));
  const [soundError, setSoundError] = useState("");
  const [message, setMessage] = useState("");
  const [permission, setPermission] = useState(() => permissionStatus(window));
  const supported = permission !== "unsupported";
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    const update = () => {
      setSound(soundEnabled(window, owner));
      setPermission(permissionStatus(window));
      setEnabled(remindersEnabled(window, owner));
    };
    window.addEventListener("storage", update);
    window.addEventListener("focus", update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener("focus", update);
    };
  }, [owner]);

  function toggleSound() {
    try {
      localStorage.setItem(soundKey(owner), sound ? "off" : "on");
      if (!sound) prepareBell(window);
      else releaseBell(window);
      setSound(!sound);
      setSoundError("");
    } catch {
      setSoundError("Unable to save sound preferences. Check site storage permissions.");
    }
  }

  async function toggle() {
    setMessage("");
    setWaiting(true);
    try {
      if (!enabled && Notification.permission !== "granted" &&
          await Notification.requestPermission() !== "granted") {
        setPermission(permissionStatus(window));
        return;
      }
      if (enabled) releaseBell(window);
      localStorage.setItem(preferenceKey(owner), enabled ? "off" : "on");
      setEnabled(remindersEnabled(window, owner));
      window.dispatchEvent(new Event("astral-reminders"));
    } catch {
      setMessage("Your browser could not enable reminders. Check site permissions.");
    } finally {
      setPermission(permissionStatus(window));
      setWaiting(false);
    }
  }
  return (
    <div className={`p-4 rounded-xl border ${theme.input}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold flex gap-2 items-center"><Bell size={16}/>Due reminders</span>
        <button role="switch" aria-label="Due reminders" aria-checked={enabled} disabled={!supported || waiting}
          className={`px-3 py-1 rounded-full text-xs ${enabled ? "bg-emerald-700 text-white" : theme.button}`} onClick={toggle}>
          {enabled ? "On" : "Off"}
        </button>
      </div>
      <p className={`text-xs mt-2 ${theme.subtle}`}>{guidance[permission]}</p>
      {enabled && permission === "granted" && (
        <>
          <div className="mt-3 flex items-center justify-between gap-2 text-sm">
            Reminder sound
            <button type="button" role="switch" aria-label="Reminder sound" aria-checked={sound}
              className={`px-3 py-1 rounded-full text-xs ${sound ? "bg-emerald-700 text-white" : theme.button}`}
              onClick={toggleSound}>{sound ? "On" : "Off"}</button>
          </div>
          <button type="button" className={`mt-3 rounded-lg px-3 py-2 text-xs font-semibold ${theme.button}`}
            onClick={() => {
              setSoundError("");
              testReminder(window, result => setMessage(testResults[result]), owner, setSoundError);
            }}>
            Send test notification
          </button>
          {soundError && <p role="alert" className="mt-2 text-xs">{soundError}</p>}
        </>
      )}
      {message && <p role="status" className="mt-2 text-xs">{message}</p>}
    </div>
  );
}
