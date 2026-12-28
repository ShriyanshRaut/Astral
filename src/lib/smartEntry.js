import { getLocalIsoDate, shiftDay } from "./productivity.js";
import { distinctTags } from "./missionList.js";
import { validSchedule } from "./schedule.js";

const weekdays = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
const datePhrase = /^(?:today|tomorrow|sunday|monday|tuesday|wednesday|thursday|friday|saturday|\d{4}-\d{2}-\d{2})$/i;
const timePhrase = /^at (\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i;

function resolveDate(phrase, today) {
  const value = phrase.toLowerCase();
  if (value === "today") return today;
  if (value === "tomorrow") return shiftDay(today, 1);
  const day = weekdays.indexOf(value);
  if (day === -1) return value;
  const current = new Date(today + "T12:00:00").getDay();
  return shiftDay(today, (day - current + 7) % 7 || 7);
}

function resolveTime(match) {
  let hour = Number(match[1]);
  const suffix = match[3]?.toLowerCase();
  if (suffix) {
    if (hour < 1 || hour > 12) return null;
    hour = hour % 12 + (suffix === "pm" ? 12 : 0);
  } else if (!match[2] || hour > 23) return null;
  return String(hour).padStart(2, "0") + ":" + (match[2] || "00");
}

// Only consume complete trailing instructions. Earlier words belong to the title.
export function suggestMission({ input, today, now, selectedDate, priority, tagInput, dueTime, allowPlain = false }) {
  const words = input.trim().split(/\s+/);
  const tags = [];
  let date, time, level;
  let end = input.trimEnd().length;
  while (words.length) {
    const last = words.at(-1);
    let size = 1;
    if (/^#[\p{L}_][\p{L}\p{M}\p{N}_-]*$/u.test(last)) {
      tags.push(last.slice(1));
    } else if (/^!(low|medium|high|critical)$/i.test(last)) {
      if (level) return { error: "Choose one priority." };
      level = last.slice(1).toLowerCase();
    } else if (words.at(-3)?.toLowerCase() === "in" && /^(minutes?|mins?|hours?|hrs?)$/i.test(last)) {
      if (date || time) return { error: "Use either a relative time or a specific date and time." };
      const amount = words.at(-2);
      const minutes = Number(amount) * (/^h/i.test(last) ? 60 : 1);
      if (!/^\d+$/.test(amount) || !Number.isSafeInteger(minutes) || minutes < 1) {
        return { error: "Use a positive whole number, like in 20 minutes." };
      }
      const target = new Date(now.getTime() + minutes * 60000);
      date = getLocalIsoDate(target);
      time = target.toTimeString().slice(0, 5);
      size = 3;
    } else if (datePhrase.test(last)) {
      if (date) return { error: "Choose one date." };
      if (/^(next|last|this)$/i.test(words.at(-2))) {
        return { error: "Use a weekday alone for its next occurrence, or specify YYYY-MM-DD." };
      }
      if (words.at(-2)?.toLowerCase() === "on") size++;
      date = resolveDate(last, today);
    } else {
      size = /^(am|pm)$/i.test(last) ? 3 : 2;
      const match = words.slice(-size).join(" ").match(timePhrase);
      if (!match) break;
      if (time) return { error: "Choose one time." };
      time = resolveTime(match);
      if (!time) return { error: "Use a time like at 6pm or at 18:00." };
    }
    for (let i = 0; i < size; i++) {
      end -= words.pop().length;
      while (end > 0 && /\s/.test(input[end - 1])) end--;
    }
  }
  const text = input.slice(0, end).trim();
  if (!text) return { error: "Start with a mission title." };
  if (!allowPlain && !date && !time && !level && !tags.length) {
    return { error: "End with a date, time, #tag or !priority, or switch off Smart entry." };
  }
  const draft = {
    text, date: date ?? selectedDate, dueTime: time ?? dueTime, priority: level ?? priority,
    tags: distinctTags([...tagInput.split(","), ...tags.reverse()]),
  };
  if (!validSchedule(draft.date, draft.dueTime)) return { error: "Check the local date and time." };
  return draft;
}
