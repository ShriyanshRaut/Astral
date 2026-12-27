import { useMemo } from "react";
import { productivityInsights } from "../lib/productivity";

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

export function ProductivityInsights({ counts, week, today, theme, openActive }) {
  const { periods, change, elapsed, busiest, peak } = useMemo(
    () => productivityInsights(counts, week, today), [counts, week, today]
  );
  const through = week.days[elapsed - 1]?.date.toLocaleDateString("en-US", { weekday: "long" });

  return (
    <details className="mt-3 text-xs">
      <summary className={`font-semibold cursor-pointer ${theme.subtle}`}>Productivity insights</summary>
      <div className={`mt-3 rounded-xl border p-3 space-y-3 ${theme.card}`}>
        {periods.length > 0 && (
          <section aria-label="Four-week completion trend">
            <div className="flex flex-wrap justify-between gap-1">
              <h3 className="font-bold">Four-week completion</h3>
              <span className={theme.subtle}>{elapsed === 1 ? "Mondays only" : "Monday through " + through}</span>
            </div>
            <ol className="my-3 space-y-2 tabular-nums">
              {periods.map(({ start, rate, done, total }, index) => (
                <li key={start} className={`flex items-center gap-3 ${index === 3 ? "font-bold" : ""}`}>
                  <time dateTime={start} className="w-14">{shortDate.format(new Date(start + "T12:00:00"))}</time>
                  <span aria-hidden="true" className="flex-1 rounded-full bg-current/10 h-2">
                    <span className={`block h-full rounded-full bg-gradient-to-r ${theme.progress}`}
                      style={{ width: (rate ?? 0) + "%" }}/>
                  </span>
                  <span className="text-right">{total ? done + " / " + total : "No missions"}</span>
                  <span className="text-right w-10">{rate == null ? "—" : rate + "%"}</span>
                </li>
              ))}
            </ol>
            <p>{change == null ? "Both weeks need scheduled missions for a comparison."
              : change === 0 ? "Same completion rate as the previous week."
              : `${Math.abs(change)} percentage ${Math.abs(change) === 1 ? "point" : "points"} ${change > 0 ? "higher" : "lower"} than the previous week.`}</p>
          </section>
        )}
        <section className="border-t border-current/10 pt-2">
          <h3 className="font-bold">Most unfinished missions · Full week</h3>
          {peak ? (
            <div className="flex flex-wrap gap-2 items-center mt-2">
              {busiest.map(day => (
                <button key={day.iso} type="button" onClick={() => openActive(day.iso)}
                  className={`rounded-lg border px-3 py-2 font-semibold ${theme.button}`}>
                  {shortDate.format(day.date)} · {peak} open
                </button>
              ))}
            </div>
          ) : <p>{week.total ? "All missions complete." : "No missions scheduled."}</p>}
        </section>
        <p className={theme.subtle}>Based on scheduled dates and current status. Cleared missions are excluded.</p>
      </div>
    </details>
  );
}
