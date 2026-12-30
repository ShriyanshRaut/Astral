import { commandText } from "./capture.js";
import { inSequence, requestedSequence } from "./sequence.js";
import { orderSession, sessionBlocks } from "./session.js";
import { dailySummary } from "../dailySummary.js";
import { topicFor, topics } from "./topics.js";

const clock = task => task.dueTime?.slice(0,5);
const describe = task => task.text + (clock(task) ? " (" + clock(task) + ")" : "");
const names = tasks => tasks.slice(0,8).map(describe).join(", ") +
  (tasks.length > 8 ? " and " + (tasks.length - 8) + " more" : "");

export function contextFor(tasks, date, now, goal, sort) {
  const day = tasks.filter(t => t.date === date);
  return {
    date, goal, now, day, manualOrder: sort === "manual", open: day.filter(t => !t.completed),
    summary: dailySummary(day, date, now, goal),
  };
}

const sessionRequest = /\b(plan|schedule|session|execute|prioriti[sz]e|priorities|assess|allocate|split|divide|time for all|how (should|can|do) i study(?=\s*\??\s*$))\b/i;
const followUp = /\b(what next|what.?s next|after that|then what|next one|skip it)\b/i;
const roadmap = /\b(road\s?map|with arrows|arrow diagram)\b/i;
const alternative = /\b(how else can i study|other ways? to study|another study (method|technique)|study differently)\b/i;
const reduceTime = /\b(shorter|less time|quick plan)\b/i;

export function isPlanning(question) {
  return roadmap.test(question) || alternative.test(question) || timeBudget(question) !== null || sessionRequest.test(question) || followUp.test(question)
    || reduceTime.test(question) || /\b(where should i start|what should i study|first|start with|begin with)\b/i.test(question);
}

export function timeBudget(question) {
  const combined = question.match(/\b(\d+)\s*(?:hours?|hrs?|h)\s*(?:and )?(\d+)\s*(?:minutes?|mins?|m)\b/i);
  if (combined) return Number(combined[1]) * 60 + Number(combined[2]);
  const match = question.match(/\b(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/i);
  if (match) return Math.round(Number(match[1]) * (/^h/i.test(match[2]) ? 60 : 1));
  if (/half an hour/i.test(question)) return 30;
  if (/\b(an|one) hour\b/i.test(question)) return 60;
  return null;
}

// Facts come directly from the latest selected day. No model can write to the store.
export function factualAnswer(question, { open, day, goal, summary: s }) {
  if (/^(?:delete|add|remove|complete|reschedule|move|mark|change|create|set)\b/i.test(commandText(question))) {
    return "I can add a new task after confirmation, but I can’t edit existing missions. Use the controls in Missions to make that change.";
  }
  if (!day.length) return "This day has no missions. Add a task to the calendar and I can help break it down.";
  if (!isPlanning(question) && /\b(summary|summarize|recap|progress|how much have i|how many|what.?s left|what is left|list my)\b/i.test(question)) {
    return [s.recap, `${s.done} of ${s.total} done. ` + (!goal ? "Rest day." : s.toGoal ? `${s.toGoal} more to reach your goal of ${goal}.` : "Daily goal reached."),
      s.overdue ? s.overdue + " past due." : "", s.next ? `Next at ${s.next.time} — ${s.next.title}.` : ""].filter(Boolean).join(" ");
  }
  if (!open.length) return "All missions on this date are complete. " + s.recap;
  if (!isPlanning(question) && /\b(deadlines?|due|overdue|timed)\b/i.test(question) && !/\bplan\b/i.test(question)) {
    const timed = open.filter(clock).sort((a,b) => clock(a).localeCompare(clock(b)));
    return timed.length ? `${s.overdue} past due, ${s.due} due now. Scheduled times in local time — ${names(timed)}.`
      : "None of your open missions have a due time. Tell me how much time you have and I’ll suggest a session.";
  }
  return null;
}

export function planAnswer(question, context, previous = {}, matches = [], selection = requestedSequence(question, context.open)) {
  const { open } = context;
  if (selection?.error) return {text:selection.error, memory:previous};
  const duration = timeBudget(question);
  const shorter = reduceTime.test(question);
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
  const following = !selection && followUp.test(question);
  const fullPlan = selection?.chain || roadmap.test(question) || duration !== null || shorter || sessionRequest.test(question);
  const single = /\b(where should i start|what should i study)\b/i.test(question) || !!selection || alternative.test(question) || following || (duration === null && !/\b(plan|execute|session)\b/i.test(question) && /\b(first|start|break .*down|step.by.step|how (do|should|can)|focus on|explain)\b/i.test(question));
  if (!fullPlan && !direct && !single && !shorter && duration === null && !/\b(plan|tasks?|missions?|study|suggest|schedule|session|execute|help|shorter|next|today|work|organize)\b/i.test(question)) {
    return { text:`I can help with ${names(open)}. Try “Plan 30 minutes” or “How do I start ${open[0].text}?”`, memory:previous };
  }
  // Work with a copy. Never reorder the dashboard or alter a saved priority.
  const ranked = context.manualOrder ? candidates : orderSession(candidates);
  const explicit = selection?.ids ?? [];
  const list = inSequence(inSequence(ranked, previous.order), explicit);
  if (alternative.test(question) && list.length) {
    const title = prior?.task.text ?? list[0].task.text;
    return {text:`Try a closed-book round for ${title}.\n\n1. Pick three questions and outline each answer from memory.\n2. Compare with your notes and mark only the missing points.\n3. Explain the hardest answer aloud, then retry it after the next module.\n\nIf writing feels repetitive, record a one-minute explanation and check it against your notes.`, memory:previous};
  }
  const next = previous.queue?.map(id => list.find(item => item.task.id === id)).find(Boolean);
  const requested = /\b(start(?:ing)? with|begin with|first)\b/i.test(question) && direct?.relevance === 1 ? direct : null;
  // A semantic match alone should never override a hand-picked sequence.
  let first = list[0];
  if (!explicit.length) {
    if (fullPlan) first = requested || (shorter && prior) || first;
    else if (following) first = next || first;
    else if (direct?.relevance === 1 || !(context.manualOrder || previous.order)) {
      first = direct || prior || first;
    }
  }
  if (!first) return { text:"There are no open missions for this date.", memory:{} };
  if (following && !next && previous.queue) {
    return { text:"That was the last step of this plan. Mark anything you finished in Missions, then ask for a fresh plan.", memory:previous };
  }
  const rest = list.filter(item => item !== first && !(following && previous.seen?.includes(item.task.id)));
  const sequence = [first, ...rest];
  const order = explicit.length || requested ? sequence.map(item => item.task.id) : previous.order;
  const memory = { order, minutes:budget, first:first.task.id, queue:rest.map(x => x.task.id),
    seen:[...(following ? previous.seen ?? [] : []), first.task.id] };
  const step = item => item.profile?.step || "Choose a small, visible result. Start with the first action that moves it forward.";
  const reminder = sequence.filter(item => clock(item.task)).sort((a,b)=>clock(a.task).localeCompare(clock(b.task)))[0];
  const note = reminder && first !== reminder ? `\n\nKeep ${describe(reminder.task)} in mind.` : "";
  if (!fullPlan && (single || direct)) {
    memory.blocks = previous.blocks;
    const minutes = previous.blocks?.find(b => b.id === first.task.id)?.minutes ?? Math.min(budget, first.profile?.minutes ?? 15);
    const pacing = minutes >= 60 ? " Split this block into 25-minute rounds with short breaks inside the time limit." : "";
    return { text:`Try ${describe(first.task)} for ${minutes} min.${pacing}\n\n${step(first)}\n\nFinish by noting what’s left.${rest.length ? " Next up — " + describe(rest[0].task) + "." : ""}` + note, memory };
  }
  const blocks = sessionBlocks(sequence,budget);
  if (!blocks.length) return { text:`There are ${sequence.length} open missions. Allow at least ${sequence.length} minutes for one minute each, or choose a single mission.`, memory:previous };
  memory.blocks = blocks;
  if (roadmap.test(question)) {
    const path = blocks.map(b => `${b.title} (${b.minutes} min)`).join("\n→ ");
    return {text: `${budget}-minute roadmap\n\n${path}`, memory};
  }
  const same = blocks.every(b => b.priority === blocks[0].priority);
  const lead = blocks.find(b => b.id === list[0].task.id);
  const reason = order && blocks.length > 1 ? "Following your order. Your saved priorities determine the time for each mission."
    : context.manualOrder && blocks.length > 1 ? "Following your Missions list from top to bottom. Priorities set the time for each mission."
    : blocks.length === 1 ? "Use the whole session for your one open mission."
    : same ? "Equal priorities get roughly equal time. Switch when each block ends."
    : `${lead.title} gets ${lead.minutes} minutes based on your saved ${lead.priority} priority. If you get stuck, jot down the sticking point and switch on time.`;
  const text = [`${budget}-minute plan · ${reason}`, ...blocks.map(b =>
    `${b.minutes} min · ${b.title} (${b.priority})\n${b.action}`)].join("\n\n");
  return { text, memory, plan:{budget,reason,blocks} };
}
