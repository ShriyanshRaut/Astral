import { useMemo, useState } from "react";
import { carryOver, earlierMissions } from "../lib/carryOver";

export function CarryOver({tasks,today,owner,theme,locked,reschedule}) {
  const key = "astral-carry-dismissed:" + owner;
  const [dismissed,setDismissed] = useState(() => {
    try { return localStorage.getItem(key) === today; }
    catch { return false; }
  });
  const [selection,setSelection] = useState(null);
  const [moving,setMoving] = useState(false);
  const [failed,setFailed] = useState(false);
  const earlier = useMemo(()=>earlierMissions(tasks,today),[tasks,today]);
  if (dismissed || !earlier.length) return null;

  function leave() {
    setDismissed(true);
    try { localStorage.setItem(key,today); } catch { /* Session only. */ }
  }
  const ids = earlier.filter(task => !selection || selection.includes(task.id)).map(t=>t.id);
  async function move() {
    if (locked || moving || !ids.length) return;
    setMoving(true);
    setFailed(false);
    try {
      const remaining = await carryOver(tasks,today,ids,reschedule);
      if (!remaining.length) leave();
      else {
        setSelection(remaining);
        setFailed(true);
      }
    } catch { setFailed(true); }
    finally { setMoving(false); }
  }
  const button = "rounded-full px-3 py-1.5 font-semibold " + theme.button;
  return <section aria-label="Earlier tasks" className={`mb-3 rounded-2xl border p-3 text-xs ${theme.card}`}>
    <p>Bring unfinished tasks from earlier days into today?</p>
    {selection && <div className="mt-2 max-h-44 overflow-y-auto">
      {earlier.map(task=><label key={task.id} className="flex items-center gap-2 py-1.5">
        <input type="checkbox" disabled={moving} checked={selection.includes(task.id)}
          onChange={e=>setSelection(e.target.checked ? [...selection,task.id] : selection.filter(id=>id!==task.id))}/>
        <span className="flex-1 min-w-0 break-words">{task.text}</span>
        <span className={theme.subtle}>{task.date} {task.dueTime}</span>
      </label>)}
    </div>}
    {failed && <p role="status" className="mt-2">Some tasks couldn’t move. Check the remaining dates and times before retrying.</p>}
    <div className="flex flex-wrap gap-2 items-center mt-2">
      <button className={button} disabled={locked || moving || !ids.length} onClick={move}>
        {moving ? "Moving…" : selection ? "Move selected" : "Move to today"}
      </button>
      <button disabled={moving} onClick={()=>setSelection(selection ? null : [])}
        className="px-1 py-1.5 underline underline-offset-2">{selection ? "Back" : "Pick some"}</button>
      <button disabled={moving} onClick={leave} className={`px-1 py-1.5 ${theme.subtle}`}>Leave them</button>
    </div>
  </section>;
}
