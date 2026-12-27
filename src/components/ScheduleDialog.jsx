import { useEffect, useRef, useState } from "react";
import { CalendarDays, X } from "lucide-react";
import { getLocalIsoDate, shiftDay } from "../lib/productivity";
import { validSchedule } from "../lib/schedule";

export function ScheduleDialog({ task, today, theme, locked, save, close }) {
  const dialog = useRef(null);
  const [date, setDate] = useState(task.date);
  const [time, setTime] = useState(task.dueTime.slice(0, 5));
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const valid = validSchedule(date, time);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  function inTwoMinutes() {
    const target = new Date(Date.now() + 120000);
    setDate(getLocalIsoDate(target));
    setTime(target.toTimeString().slice(0, 5));
  }

  async function submit(event) {
    event.preventDefault();
    if (saving || locked || !valid) return;
    setSaving(true);
    if (!await save(task, date, time)) {
      setSaving(false);
      setFailed(true);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="schedule-title" onCancel={e => {
      e.preventDefault();
      if (!saving) close();
    }} className="w-[26rem] max-w-[95vw] rounded-3xl bg-slate-950 text-white shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm cursor-auto [color-scheme:dark]">
      <form onSubmit={submit} className="p-6 border border-white/15 rounded-3xl space-y-5">
        <div className="flex items-center justify-between">
          <h2 id="schedule-title" className="text-xl font-bold flex gap-2 items-center"><CalendarDays size={20}/>Reschedule mission</h2>
          <button aria-label="Close schedule" type="button" disabled={saving} onClick={close}><X size={18}/></button>
        </div>
        <p className="text-sm text-slate-300 break-words max-h-24 overflow-auto">{task.text}</p>
        <fieldset disabled={saving} className="space-y-4">
          <div className="flex gap-2">
            {[[0,"Today"],[1,"Tomorrow"],[7,"In a week"]].map(([offset, label]) =>
              <button key={label} type="button" onClick={() => setDate(shiftDay(today, offset))}
                className="rounded-full bg-white/10 hover:bg-white/20 px-3 py-2 text-xs">{label}</button>)}
          </div>
          <div className="flex gap-3 text-sm flex-wrap">
            <label className="flex-1">Date
              <input required type="date" min="1000-01-01" max="9999-12-31" className="mt-1 block w-full bg-white/10 rounded-xl p-3" value={date} onChange={e => setDate(e.target.value)} />
            </label>
            <label className="flex-1">Time (optional)
              <input type="time" className="mt-1 block w-full bg-white/10 rounded-xl p-3" value={time} onChange={e => setTime(e.target.value)} />
            </label>
          </div>
          <div className="flex items-center justify-between">
            <button type="button" onClick={inTwoMinutes} className="text-xs underline">In 2 minutes</button>
            {time && <button type="button" className="text-xs underline" onClick={() => setTime("")}>Clear time</button>}
          </div>
          <p className="text-sm text-slate-300">{date} · {time ? "Due at " + time + " local time" : "No time set · No reminder"}</p>
        </fieldset>
        {!valid && <p role="alert">Choose a valid local date and time.</p>}
        {failed && <p role="alert">Save unconfirmed. Close this window and reload missions to review the latest schedule.</p>}
        <button type="submit" disabled={saving || locked || !valid || failed || (date === task.date && time === task.dueTime)}
          className={`w-full rounded-xl py-3 font-semibold text-white disabled:opacity-50 bg-gradient-to-r ${theme.accent || "from-indigo-500 to-violet-600"}`}>
          {saving ? "Saving…" : "Save schedule"}
        </button>
      </form>
    </dialog>
  );
}
