import { validSchedule } from "./schedule.js";

export function earlierMissions(tasks, today) {
  // Reopening an occurrence does not remove its successor. Even an archived
  // successor still owns that slot in the series.
  const parents = new Set(tasks.map(task => task.repeatParent).filter(Boolean));
  return tasks.filter(task => !task.completed && !task.trashedAt && !parents.has(task.id)
    && task.date < today && validSchedule(task.date, ""));
}

export async function carryOver(tasks, today, selected, reschedule) {
  const remaining = new Set(selected);
  for (const task of earlierMissions(tasks, today)) {
    if (!remaining.has(task.id)) continue;
    const time = task.dueTime || "";
    const due = /^\d\d:\d\d:00$/.test(time) ? time.slice(0,5) : time;
    if (!validSchedule(today,due) || !await reschedule(task, today, due)) break;
    remaining.delete(task.id);
  }
  return [...remaining];
}
