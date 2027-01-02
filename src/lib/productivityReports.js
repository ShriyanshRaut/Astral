import { durationMinutes, getLocalIsoDate, shiftDay } from "./productivity.js";

export const completionPrefix = owner => "astral-done-v1:" + owner + ":";

// Independent keys keep concurrent tabs from overwriting other missions.
// Only a confirmed completion transition can make updated_at a completion time.
export function recordCompletion(storage, owner, task, now = Date.now()) {
  const key = completionPrefix(owner) + task.id;
  const tagKey = "astral-tags-v1:"+owner+":"+task.id;
  if (!task.completed) {
    storage.removeItem(key);
    return storage.removeItem(tagKey);
  }
  const stamp = Date.parse(task.updatedAt);
  const end=Number.isFinite(stamp) ? stamp : now;
  storage.setItem(key,String(end));
  if (Array.isArray(task.tags)) storage.setItem(tagKey,JSON.stringify({end,tags:task.tags}));
}

export function readCompletions(storage, owner) {
  const prefix = completionPrefix(owner);
  const events = [];
  for (let i=0; i<storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const end = Number(storage.getItem(key));
    if (!(end>0 && Number.isFinite(new Date(end).getTime()))) continue;
    const id=key.slice(prefix.length);
    const event={id,end};
    try {
      const snapshot=JSON.parse(storage.getItem("astral-tags-v1:"+owner+":"+id));
      if (snapshot?.end===end && Array.isArray(snapshot.tags) && snapshot.tags.every(t=>typeof t==="string"))
        event.tags=snapshot.tags;
    } catch { /* A missing tag snapshot need not hide the completion. */ }
    events.push(event);
  }
  return events;
}

export const localDate = iso => new Date(iso+"T12:00:00");
export function periodStart(iso, yearly, offset=0) {
  const date = localDate(iso);
  date.setDate(1);
  if (yearly) date.setMonth(0);
  date.setMonth(date.getMonth() + offset*(yearly ? 12 : 1));
  return getLocalIsoDate(date);
}

export function ranges(anchor, yearly, today) {
  const start = periodStart(anchor,yearly);
  const previous = periodStart(start,yearly,-1);
  const last = shiftDay(periodStart(start,yearly,1),-1);
  const partial = last>today;
  let previousEnd = shiftDay(start,-1);
  if (partial) {
    const month = yearly ? previous.slice(0,4)+today.slice(4,7) : previous.slice(0,7);
    const monthEnd = shiftDay(periodStart(month+"-01",false,1),-1);
    const equivalent = month + today.slice(7);
    previousEnd = equivalent>monthEnd ? monthEnd : equivalent;
  }
  return {start,end:partial?today:last,previous,previousEnd,partial,last};
}

export function activityDays(completions,history,tasks) {
  const days = new Map();
  const missions = new Map(tasks.map(t=>[t.id,t]));
  function add(item,done) {
    const iso = getLocalIsoDate(new Date(item.end));
    const day = days.get(iso) ?? {iso,done:0,seconds:0,events:[]};
    if (done) day.done++;
    else day.seconds += item.seconds;
    day.events.push(item);
    days.set(iso,day);
  }
  for (const event of completions) {
    const mission = missions.get(event.id);
    if (!mission || mission.completed) add({...event,title:mission?.text || "Cleared mission"},true);
  }
  for (const session of history) add(session,false);
  for (const day of days.values()) day.events.sort((a,b)=>b.end-a.end);
  return days;
}

export function totals(days,start,end) {
  const result = {done:0,seconds:0,active:0,subjects:[],best:[]};
  const subjects = new Map();
  for (const day of days.values()) {
    if (day.iso<start || day.iso>end) continue;
    result.done+=day.done;
    result.seconds+=day.seconds;
    result.active++;
    result.best.push(day);
    for (const session of day.events) {
      if (!session.seconds) continue;
      const key = session.subject.toLowerCase();
      const row = subjects.get(key) ?? {subject:session.subject,seconds:0,rounds:0,finished:0};
      row.seconds+=session.seconds;
      row.rounds++;
      if (session.complete) row.finished++;
      subjects.set(key,row);
    }
  }
  result.subjects = [...subjects.values()].sort((a,b)=>b.finished-a.finished || b.seconds-a.seconds);
  result.best.sort((a,b)=>b.done-a.done || b.seconds-a.seconds || b.iso.localeCompare(a.iso));
  return result;
}

export function chartBars(days,range,yearly) {
  const bars = [];
  for (let iso=range.start; iso<=range.last; iso=yearly?periodStart(iso,false,1):shiftDay(iso,1)) {
    const next = yearly ? periodStart(iso,false,1) : shiftDay(iso,1);
    let done=0, seconds=0;
    for (let date=iso;date<next && date<=range.end;date=shiftDay(date,1)) {
      const day = days.get(date);
      if (day) { done+=day.done; seconds+=day.seconds; }
    }
    bars.push({iso,done,seconds,future:iso>range.end});
  }
  return bars;
}

export function calendarGrid(year) {
  const start = year+"-01-01";
  const monday = shiftDay(start,-((localDate(start).getDay()+6)%7));
  const cells = [];
  for (let iso=monday;iso<=year+"-12-31";iso=shiftDay(iso,1)) cells.push(iso);
  return cells;
}

// Each tag receives the full event. Multi-tag rows aren't additive.
export function tagStats(days,tasks,{start,end}) {
  const labels = new Map(tasks.map(t=>[t.id,t.tags]));
  const result = new Map();
  function record(tags,event) {
    const seen = new Set();
    for (const label of tags) {
      const key = label.trim().toLowerCase();
      if (!key || seen.has(key) || durationMinutes(key)) continue;
      seen.add(key);
      const row = result.get(key) ?? {label,done:0,seconds:0};
      if (event?.title) row.done++;
      else if (event) row.seconds += event.seconds;
      result.set(key,row);
    }
  }
  // Include subjects that were scheduled but never studied.
  for (const task of tasks) {
    if (task.date >= start && task.date <= end) record(task.tags);
  }
  for (const [iso,day] of days) {
    if (iso < start || iso > end) continue;
    for (const event of day.events) record(event.tags ?? labels.get(event.mission ?? event.id) ?? [],event);
  }
  return [...result.values()].sort((a,b)=>b.seconds-a.seconds || b.done-a.done);
}
