import { getLocalIsoDate } from "./productivity.js";

export function validSchedule(date, time) {
  if (typeof date !== "string" || !/^[1-9]\d{3}-\d\d-\d\d$/.test(date) ||
      typeof time !== "string" || (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))) return false;
  const local = new Date(date + "T" + (time || "12:00"));
  // Reject invalid month lengths and times skipped by a daylight saving change.
  return getLocalIsoDate(local) === date && (!time || local.toTimeString().slice(0,5) === time);
}

export function dueCounts(tasks, now) {
  const today = getLocalIsoDate(now);
  const minute = now.toTimeString().slice(0,5);
  let due = 0, overdue = 0;
  for (const task of tasks) {
    if (task.completed || task.date !== today || !task.dueTime) continue;
    if (!/^\d{2}:\d{2}(:00)?$/.test(task.dueTime)) continue;
    const time = task.dueTime.slice(0,5);
    if (!validSchedule(today, time)) continue;
    if (time === minute) due++;
    if (time < minute) overdue++;
  }
  return { due, overdue };
}
