import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { preferenceKey, remindersEnabled, notifyDue } from "../lib/reminders";

export function ReminderDelivery({ owner, minute, due }) {
  useEffect(() => {
    if (!due) return;
    let active = true;
    const check = () => notifyDue(window, owner, minute, () => active);
    check();
    window.addEventListener("astral-reminders", check);
    return () => {
      active = false;
      window.removeEventListener("astral-reminders", check);
    };
  }, [owner, due, minute]);
  return null;
}

export function ReminderSettings({ owner, theme }) {
  const [enabled, setEnabled] = useState(() => remindersEnabled(window, owner));
  const [message, setMessage] = useState("");
  const supported = !!window.Notification?.requestPermission;
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    const update = () => setEnabled(remindersEnabled(window, owner));
    window.addEventListener("storage", update);
    window.addEventListener("focus", update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener("focus", update);
    };
  }, [owner]);

  async function toggle() {
    setMessage("");
    setWaiting(true);
    try {
      if (!enabled && Notification.permission !== "granted" &&
          await Notification.requestPermission() !== "granted") {
        setMessage("Allow notifications in browser settings to use reminders.");
        return;
      }
      localStorage.setItem(preferenceKey(owner), enabled ? "off" : "on");
      setEnabled(remindersEnabled(window, owner));
      window.dispatchEvent(new Event("astral-reminders"));
    } catch {
      setMessage("Your browser could not enable reminders. Check site permissions.");
    } finally {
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
      <p className={`text-xs mt-2 ${theme.subtle}`}>{supported
        ? "While Astral is open and synced, notify me when a mission is due in local time. Titles stay private."
        : "This browser does not support desktop notifications."}</p>
      {message && <p role="status" className="mt-2 text-xs">{message}</p>}
    </div>
  );
}
