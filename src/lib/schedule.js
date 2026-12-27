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

// Missions have due times but no duration. Leave a half-hour between reminders.
export function suggestTimes(tasks, date, now, preferred = "") {
  const today = getLocalIsoDate(now);
  if (date < today || !validSchedule(date, "")) return [];
  const gap = 30 * 60000;
  const occupied = [];
  for (const task of tasks) {
    if (task.completed || !task.dueTime) continue;
    const time = task.dueTime.slice(0, 5);
    if (validSchedule(task.date, time)) occupied.push(new Date(task.date + "T" + time).getTime());
  }
  const start = preferred && validSchedule(date, preferred)
    ? preferred : date === today ? now.toTimeString().slice(0, 5) : "09:00";
  const [hour, minute] = start.split(":").map(Number);
  const anchor = hour * 60 + minute;
  const candidates = [];
  for (let i = 0; i < 1440; i += 15) {
    const time = String(Math.floor(i / 60)).padStart(2, "0") + ":" + String(i % 60).padStart(2, "0");
    if (time === preferred || !validSchedule(date, time)) continue;
    const stamp = new Date(date + "T" + time).getTime();
    if (stamp < now.getTime() + 5 * 60000) continue;
    candidates.push({ time, stamp, distance: Math.abs(i - anchor) });
  }
  candidates.sort((a,b) => a.distance - b.distance || b.stamp - a.stamp);
  const choices = [];
  for (const {time, stamp} of candidates) {
    if (occupied.some(other => Math.abs(other - stamp) < gap)) continue;
    choices.push(time);
    occupied.push(stamp);
    if (choices.length === 3) break;
  }
  return choices.sort();
}
