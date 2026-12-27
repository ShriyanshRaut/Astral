import { getLocalIsoDate } from "./productivity.js";
import { validSchedule } from "./schedule.js";

const list = new Intl.ListFormat("en-US", { type: "conjunction" });

function describeTitles(titles) {
  const shown = [];
  let remaining = 100;
  for (const title of titles) {
    const chars = Array.from(title.trim());
    if (shown.length === 5 || (shown.length && chars.length > remaining)) break;
    shown.push(chars.length > remaining ? chars.slice(0, remaining).join("") + "…" : title.trim());
    remaining -= chars.length;
  }
  if (titles.length > shown.length) shown.push((titles.length - shown.length) + " more");
  return list.format(shown);
}

function recap(finished, pending, isToday) {
  if (!finished.length && !pending.length) return "";
  if (!finished.length) {
    return (isToday ? "Today’s plan includes " : "The plan for this day includes ") + describeTitles(pending) + ".";
  }
  const done = "You’ve finished " + describeTitles(finished) + ".";
  return pending.length ? done + " You still have " + describeTitles(pending) + " left." : done;
}

// Summarize the selected day's unfiltered missions. Dates are local, not UTC.
export function dailySummary(tasks, date, now, goal) {
  const today = getLocalIsoDate(now);
  const clock = now.toTimeString().slice(0, 5);
  const finished = [], pending = [];
  let overdue = 0, due = 0, untimed = 0;
  let next = null;
  for (const task of tasks) {
    if (task.date !== date) continue;
    if (task.completed) {
      finished.push(task.text);
      continue;
    }
    pending.push(task.text);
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
  const done = finished.length, open = pending.length;
  return { total: done + open, done, open, overdue, due, untimed, next,
    recap: recap(finished, pending, date === today),
    toGoal: Math.max(0, goal - done) };
}
