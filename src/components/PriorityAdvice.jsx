import { useState } from "react";

export function PriorityAdvice({ task, advice, theme, locked, save }) {
  const [previous, setPrevious] = useState(null);
  const undo = previous && previous.version === task.updatedAt && previous.saved === task.priority;
  const target = undo ? previous.priority : advice.priority;
  async function apply() {
    const confirmed = await save(task, target);
    if (confirmed) {
      setPrevious(undo ? null : {
        priority: task.priority, saved: confirmed.priority, version: confirmed.updatedAt,
      });
    }
  }
  return (
    <div className="mt-3 border-t border-current/10 pt-2 text-xs">
      <div className="flex items-center flex-wrap gap-2">
        <span className="font-semibold">#{advice.rank} · <span className="capitalize">{advice.priority}</span></span>
        {target !== task.priority && (
          <button type="button" disabled={locked} onClick={apply}
            aria-label={`${undo ? "Undo priority change" : "Apply " + target + " priority"} for ${task.text}`}
            className={`rounded-lg px-2 py-1 font-semibold disabled:opacity-50 ${theme.button}`}>
            {undo ? "Undo" : "Apply " + target}
          </button>
        )}
      </div>
      <p className={`mt-1 break-words ${theme.subtle}`}>{advice.reason}</p>
    </div>
  );
}
