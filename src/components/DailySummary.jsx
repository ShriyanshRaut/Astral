import { useMemo } from "react";
import { dailySummary } from "../lib/dailySummary";

export function DailySummary({ tasks, date, now, goal, theme, showActive }) {
  const stats = useMemo(() => dailySummary(tasks, date, now, goal), [tasks, date, now, goal]);
  const { total, done, open, overdue, due, untimed, next, toGoal } = stats;
  const timing = [
    overdue > 0 && `${overdue} past due`,
    due > 0 && `${due} due now`,
    untimed > 0 && (untimed === open ? "No due times set" : `${untimed} without a time`),
  ].filter(Boolean).join(" · ");

  return (
    <details open className={`mb-3 rounded-2xl border p-4 text-xs ${theme.card}`}>
      <summary className="cursor-pointer text-sm font-bold">
        Daily summary
        <span className={`float-right text-xs font-semibold tabular-nums ${theme.subtle}`}>
          {total ? `${done} of ${total} done` : "No missions"}
        </span>
      </summary>
      {total === 0 ? (
        <p className={`mt-2 ${theme.subtle}`}>No missions scheduled for this day.</p>
      ) : (
        <div className="mt-3 space-y-2">
          <p className="text-sm leading-relaxed break-words">{stats.recap}</p>
          {done > 0 && (
            <div className="h-1.5 overflow-hidden rounded-full bg-current/10" aria-hidden="true">
              <div className={`h-full bg-gradient-to-r ${theme.progress}`} style={{width: 100 * done / total + "%"}}/>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span>{toGoal ? `Daily goal · ${done} / ${goal}` : "Daily goal reached"}</span>
            {open ? <button type="button" onClick={showActive}
              className={`rounded-lg border px-2 py-1 font-semibold ${theme.button}`}>View open ({open})</button>
              : <strong>All done</strong>}
          </div>
          {timing && <p className={theme.subtle}>{timing}</p>}
          {next && <p className="flex gap-2">
            <strong className="shrink-0">Next at {next.time}</strong>
            <span className="truncate" title={next.title}>{next.title}</span>
            {next.count > 1 && <span className="shrink-0">+{next.count - 1} more</span>}
          </p>}
        </div>
      )}
    </details>
  );
}
