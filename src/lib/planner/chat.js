import { dailySummary } from "../dailySummary.js";
import { topicFor, topics } from "./topics.js";

const clock = task => task.dueTime?.slice(0,5);
const describe = task => task.text + (clock(task) ? " (" + clock(task) + ")" : "");
const names = tasks => tasks.slice(0,8).map(describe).join(", ") +
  (tasks.length > 8 ? " and " + (tasks.length - 8) + " more" : "");

export function contextFor(tasks, date, now, goal) {
  const day = tasks.filter(t => t.date === date);
  return {
    date, goal, day, open: day.filter(t => !t.completed),
    summary: dailySummary(day, date, now, goal),
  };
}

export function timeBudget(question) {
  const match = question.match(/\b(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/i);
  if (match) return Math.round(Number(match[1]) * (/^h/i.test(match[2]) ? 60 : 1));
  if (/half an hour/i.test(question)) return 30;
  if (/\b(an|one) hour\b/i.test(question)) return 60;
  return null;
}

// Facts come directly from the latest selected day. No model can write to the store.
export function factualAnswer(question, { open, day, goal, summary: s }) {
  if (/^(?:please )?(?:delete|add|remove|complete|reschedule|move|mark|change|create|set)\b/i.test(question)) {
    return "I can help plan, but I can’t edit missions. Use the controls in Missions to make that change.";
  }
  if (!day.length) return "This day has no missions. Add a task to the calendar and I can help break it down.";
  if (/\b(summary|summarize|recap|progress|how much have i|how many|what.?s left|what is left|list my)\b/i.test(question)) {
    return [s.recap, `${s.done} of ${s.total} done. ` + (s.toGoal ? `${s.toGoal} more to reach your goal of ${goal}.` : "Daily goal reached."),
      s.overdue ? s.overdue + " past due." : "", s.next ? `Next at ${s.next.time} — ${s.next.title}.` : ""].filter(Boolean).join(" ");
  }
  if (!open.length) return "All missions on this date are complete. " + s.recap;
  if (/\b(deadlines?|due|overdue|timed)\b/i.test(question) && !/\bplan\b/i.test(question)) {
    const timed = open.filter(clock).sort((a,b) => clock(a).localeCompare(clock(b)));
    return timed.length ? `${s.overdue} past due, ${s.due} due now. Scheduled times in local time — ${names(timed)}.`
      : "None of your open missions have a due time. Tell me how much time you have and I’ll suggest a session.";
  }
  return null;
}

export function planAnswer(question, context, previous = {}, matches = []) {
  const { open } = context;
  const duration = timeBudget(question);
  const shorter = /\b(shorter|less time|quick plan)\b/i.test(question);
  const lastBudget = previous.minutes ?? 60;
  const budget = duration ?? (shorter ? Math.max(1, Math.floor(lastBudget / 2)) : lastBudget);
  if (budget < 1 || budget > 1440) return { text:"How many minutes do you have? Choose between 1 and 1,440.", memory:previous };
  const lower = question.toLowerCase();
  const words = lower.match(/[\p{L}\p{N}]+/gu) ?? [];
  const candidates = open.map((task,i) => {
    const match = matches[i];
    const profile = topics[topicFor(task.text) ?? match?.topic];
    const title = task.text.toLowerCase().trim();
    const named = words.includes(title) || (title.length > 2 && lower.includes(title));
    return { task, profile, relevance: named ? 1 : match?.relevance ?? 0 };
  });
  const direct = candidates.reduce((best, item) => item.relevance > (best?.relevance ?? 0.4) ? item : best, null);
  const prior = candidates.find(item => item.task.id === previous.first);
  const following = /\b(what next|what.?s next|after that|then what|next one|skip it)\b/i.test(question);
  const single = following || (duration === null && !/\b(plan|execute|session)\b/i.test(question) && /\b(first|start|break .*down|step.by.step|how (do|should|can)|focus on|explain)\b/i.test(question));
  if (!direct && !single && !shorter && duration === null && !/\b(plan|tasks?|missions?|study|suggest|schedule|session|execute|help|shorter|next|today|work|organize)\b/i.test(question)) {
    return { text:`I can help with ${names(open)}. Try “Plan 30 minutes” or “How do I start ${open[0].text}?”`, memory:previous };
  }
  // Work with a copy. Never reorder the dashboard or alter a saved priority.
  const list = candidates.slice().sort((a,b) =>
    (clock(a.task) || "99:99").localeCompare(clock(b.task) || "99:99") ||
    (b.profile?.minutes ?? 15) - (a.profile?.minutes ?? 15));
  const next = previous.queue?.map(id => list.find(item => item.task.id === id)).find(Boolean);
  const first = direct || (following ? next : prior) || list[0];
  if (!first) return { text:"There are no open missions for this date.", memory:{} };
  if (following && !direct && !next && prior && previous.queue) {
    return { text:"That was the last step of this plan. Mark anything you finished in Missions, then ask for a fresh plan.", memory:previous };
  }
  const rest = list.filter(item => item !== first && !(following && previous.seen?.includes(item.task.id)));
  const sequence = [first, ...rest];
  const memory = { minutes:budget, first:first.task.id, queue:rest.map(x => x.task.id),
    seen:[...(following ? previous.seen ?? [] : []), first.task.id] };
  const step = item => item.profile?.step || "Choose a small, visible result. Start with the first action that moves it forward.";
  const reminder = list.find(item => clock(item.task));
  const note = reminder && first !== reminder ? `\n\nKeep ${describe(reminder.task)} in mind.` : "";
  if (single || (direct && !/\bplan\b/i.test(question) && duration === null)) {
    return { text:`Try ${describe(first.task)} for ${Math.min(budget, first.profile?.minutes ?? 15)} min.\n\n${step(first)}\n\nFinish by noting what’s left.${rest.length ? " Next up — " + describe(rest[0].task) + "." : ""}` + note, memory };
  }
  let left = budget;
  const blocks = [];
  for (const item of sequence.slice(0,6)) {
    if (left < 5 && blocks.length) break;
    const minutes = Math.min(left, item.profile?.minutes ?? 15);
    blocks.push(`${minutes} min · ${describe(item.task)}\n${step(item)}`);
    left -= minutes;
  }
  const more = sequence.length - blocks.length;
  const tail = more ? `Leave ${more} more for another block.` : "Check off each mission as you finish it.";
  return { text:`Here’s a ${budget - left}-minute plan for ${context.date}.\n\n${blocks.join("\n\n")}\n\n${tail}` + note, memory };
}
