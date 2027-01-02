import { dayProgress, weekInsights } from "../lib/productivity";

export function WeekInsights({ counts, week, goal, goals, theme, selectDay }) {
  const stats = weekInsights(counts, week, goal, goals);
  return (
    <details className="mt-3 text-xs">
      <summary className={`font-semibold cursor-pointer ${theme.subtle}`}>Weekly breakdown</summary>
      <div className="grid grid-cols-3 gap-2 mt-3 text-center">
        {[[stats.remaining, "Remaining"], [stats.activeDays, "Active days"], [stats.goalDays, "Goal days"]].map(([value,label]) =>
          <div key={label} className={`rounded-xl border py-2 ${theme.card}`}>
            <div className="font-bold text-lg">{value}</div><span className={theme.subtle}>{label}</span>
          </div>)}
      </div>
      <div className="mt-3 space-y-1">
        {week.days.map(({iso,date,total,done,moved}) => {
          const {planned,percent} = dayProgress({total,done,moved});
          return (
          <button key={iso} type="button" onClick={() => selectDay(iso)}
            className="flex w-full items-center gap-3 rounded-lg hover:bg-white/10 py-1.5 px-1">
            <span className="w-9 text-left">{date.toLocaleDateString("en-US",{weekday:"short"})}</span>
            <span className="h-2 flex-1 rounded-full bg-current/10 overflow-hidden">
              <span className={`block h-full bg-gradient-to-r ${theme.progress}`} style={{width: `${percent}%`}}/>
            </span>
            <span className="w-16 text-right tabular-nums">{planned ? `${done} / ${planned}` : "—"}</span>
          </button>
        )})}
      </div>
      <p className="mt-3">Previous week · {stats.previousTotal ? `${stats.previousDone} of ${stats.previousTotal} done` : "No missions scheduled"}</p>
      <p className={`mt-1 ${theme.subtle}`}>Daily bars include tasks moved forward. Weekly totals count each mission once. Cleared missions are excluded. Default goal · {goal}. Rest days excluded from goal days.</p>
    </details>
  );
}
