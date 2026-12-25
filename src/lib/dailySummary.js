import { getLocalIsoDate } from "./productivity.js";
import { validSchedule } from "./schedule.js";

// Summarize the selected day's unfiltered missions. Dates are local, not UTC.
export function dailySummary(tasks, date, now, goal) {
  const today = getLocalIsoDate(now);
  const clock = now.toTimeString().slice(0, 5);
  let total = 0, done = 0, overdue = 0, due = 0, untimed = 0;
  let next = null;
  for (const task of tasks) {
    if (task.date !== date) continue;
    total++;
    if (task.completed) {
      done++;
      continue;
    }
    const time = task.dueTime?.slice(0, 5);
    if (!time || !validSchedule(date, time)) {
      untimed++;
    } else if (date < today || (date === today && time < clock)) {
      overdue++;
    } else if (date === today && time === clock) {
      due++;
    } else if (!next || time < next.time) {
      next = { time, title: task.text, count: 1 };
    } else if (time === next.time) {
      next.count++;
    }
  }
  return { total, done, open: total - done, overdue, due, untimed, next,
    toGoal: Math.max(0, goal - done) };
}
