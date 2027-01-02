import { getLocalIsoDate, shiftDay } from "./productivity.js";
import { orderSession } from "./planner/session.js";

export const initialFocus = { work:25, rest:5, active:null, history:[], notice:"" };
export const focusKey = owner => "astral-focus-v1:" + owner;
const valid = (minutes, max) => Number.isInteger(minutes) && minutes >= 1 && minutes <= max;

export function readFocus(raw) {
  const data = JSON.parse(raw);
  if (!data) return initialFocus;
  const a = data.active;
  if (!valid(data.work,180) || !valid(data.rest,60) || !Array.isArray(data.history)
    || !data.history.every(s => typeof s.subject === "string" && Number.isFinite(s.seconds) && Number.isFinite(s.end))
    || (a && (!["work","break"].includes(a.phase) || !Number.isFinite(a.left)
      || (a.stopwatch && (a.until !== null || (a.started !== null && !Number.isFinite(a.started))))
      || (a.until !== null && !Number.isFinite(a.until)) || typeof a.subject !== "string"))) {
    throw Error("Invalid focus data");
  }
  return data;
}

export function elapsed(a, now) {
  return a.left + (a.started == null ? 0 : Math.max(0, now - a.started));
}

export function remaining(a, now) {
  return a.until === null ? a.left : Math.max(0, Math.min(a.left, a.until - now));
}

export function formatClock(seconds) {
  return String(Math.floor(seconds/60)).padStart(2,"0") + ":" + String(seconds%60).padStart(2,"0");
}

export function durationLabel(seconds) {
  const min = Math.floor(seconds/60), sec = seconds%60;
  return [min && min+" min", sec && sec+" sec"].filter(Boolean).join(" ") || "0 min";
}

// Each transition is based on an absolute deadline. Never create unattended work cycles.
export function changeFocus(state, action, now) {
  const a = state.active;
  if (a?.stopwatch) {
    if (action.type === "resume" && a.started != null) return state;
    if (action.type === "pause" && a.started != null)
      return {...state,active:{...a,left:elapsed(a,now),started:null}};
    if (action.type === "resume" && a.started == null)
      return {...state,active:{...a,started:now}};
    if (action.type === "finish") {
      const seconds = Math.floor(elapsed(a,now)/1000);
      const session = {mission:a.mission,...(a.tags?{tags:a.tags}:{}),subject:a.subject,seconds,end:now,complete:true,stopwatch:true};
      return {...state,active:null,notice:seconds?"Session saved.":"",
        history:seconds?[session,...state.history]:state.history};
    }
  }
  if (a && a.until !== null && now >= a.until) {
    if (a.phase === "break") return {...state, active:null, notice:"Break over. Ready for another round?"};
    const until = a.until + state.rest*60000;
    const session = {mission:a.mission,...(a.tags?{tags:a.tags}:{}), subject:a.subject, end:a.until, seconds:state.work*60, complete:true};
    return {...state, history:[session,...state.history],
      active:until > now ? {...a,phase:"break",until,left:state.rest*60000} : null,
      notice:until > now ? "Focus complete. Take a break." : "Focus and break complete."};
  }
  switch (action.type) {
    case "start": {
      const {work,rest,mission,subject} = action;
      if (a || !valid(work,180) || !valid(rest,60) || !subject.trim()) return state;
      if (action.stopwatch) return {...state,notice:"",active:{
        mission,tags:action.tags,subject:subject.trim(),phase:"work",stopwatch:true,started:now,left:0,until:null}};
      const left = work*60000;
      return {...state,work,rest,notice:"",active:{mission,tags:action.tags,subject:subject.trim(),phase:"work",left,until:now+left}};
    }
    case "pause":
      return a?.until ? {...state,active:{...a,left:remaining(a,now),until:null}} : state;
    case "resume":
      return a?.until === null ? {...state,active:{...a,until:now+a.left}} : state;
    case "finish": {
      if (!a) return state;
      const seconds = Math.floor((state.work*60000-remaining(a,now))/1000);
      if (a.phase === "break" || seconds < 1) return {...state,active:null,notice:""};
      const session = {mission:a.mission,...(a.tags?{tags:a.tags}:{}),subject:a.subject,end:now,seconds,complete:false};
      return {...state,active:null,history:[session,...state.history],notice:"Session saved."};
    }
    case "dismiss": return {...state,notice:""};
    case "clear": return {...state,history:[],cloudCleared:action.cloud?now:state.cloudCleared,notice:""};
    default: return state;
  }
}

export function focusStats(history, start = "0000-01-01", end = "9999-12-31") {
  const sessions = history.filter(s => {
    const day = getLocalIsoDate(new Date(s.end));
    return day >= start && day <= end;
  });
  const totals = new Map();
  let seconds = 0;
  for (const session of sessions) {
    const key = session.subject.toLowerCase();
    const row = totals.get(key) || {subject:session.subject,seconds:0};
    row.seconds += session.seconds;
    totals.set(key,row);
    seconds += session.seconds;
  }
  return {seconds,sessions,subjects:[...totals.values()].sort((a,b)=>b.seconds-a.seconds)};
}

export function focusAdvice(history, open, today) {
  const {sessions,seconds,subjects} = focusStats(history,shiftDay(today,-6),today);
  if (!sessions.length) return "No focus time logged in this browser in the last seven days. Try a 25-minute round in Focus Mode.";
  const text = ["In the last seven days you logged " + durationLabel(seconds) + " of focus. " +
    subjects.slice(0,4).map(row => row.subject + " · " + durationLabel(row.seconds)).join(", ") + "."];
  const lengths = sessions.filter(s=>s.complete).map(s=>s.seconds/60).sort((a,b)=>a-b);
  const minutes = lengths.length ? lengths[Math.floor(lengths.length/2)] : 25;
  const ranked = orderSession(open.map(task => ({task})));
  const first = ranked[0]?.task;
  if (first) {
    const choices = ranked.filter(({task})=>task.priority===first.priority && task.dueTime===first.dueTime);
    const time = task => sessions.reduce((sum,s)=>sum+(s.mission===task.id ? s.seconds : 0),0);
    const pick = choices.reduce((best,{task})=>time(task)<time(best)?task:best,first);
    text.push("Try " + minutes + " minutes on " + pick.text + ". " +
      (lengths.length ? "That matches a typical round you finished." : "That’s a starter block.") +
      (choices.length>1 ? " Among equally urgent missions, it has the least logged time." : ""));
  }
  return text.join("\n\n");
}
