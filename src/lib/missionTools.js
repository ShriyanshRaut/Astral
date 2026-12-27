import { distinctTags } from "./missionList.js";
import { validSchedule } from "./schedule.js";

export const repeatOptions = {none:"Never",daily:"Daily",weekdays:"Weekdays",weekly:"Weekly",monthly:"Monthly"};

export function missionFields(draft, extended) {
  const {text,date,priority,tags,dueTime,notes,checklist,repeat} = draft;
  if (typeof text !== "string" || !text.trim() || !validSchedule(date,dueTime)
    || !["low","medium","high","critical"].includes(priority)
    || !Array.isArray(tags) || tags.some(t=>typeof t!=="string")) return null;
  const fields = {text:text.trim(),date,priority,tags:distinctTags(tags),due_time:dueTime||null};
  if (!extended) return fields;
  if (typeof notes !== "string" || notes.length>4000 || !Object.hasOwn(repeatOptions,repeat)
    || !Array.isArray(checklist) || checklist.length>50 ||
    checklist.some(item=>typeof item?.text!=="string" || !item.text.trim() || item.text.length>240 || typeof item.done!=="boolean")) return null;
  return {...fields,notes,repeat_rule:repeat,checklist:checklist.map(({text,done})=>({text:text.trim(),done}))};
}

function portableTask(task) {
  const {text,date,priority,tags,completed,notes,repeat,checklist}=task;
  const dueTime=task.dueTime ?? "";
  return {text,date,priority,tags,completed,dueTime:dueTime.length===8 && dueTime.endsWith(":00")?dueTime.slice(0,5):dueTime,
    notes,repeat,checklist:checklist.map(({text,done})=>({text,done}))};
}

export function exportMissions(tasks) {
  return JSON.stringify({format:"astral-missions-v1",missions:tasks.filter(t=>!t.trashedAt).map(portableTask)},null,2);
}

export function previewImport(contents,tasks) {
  const parsed=JSON.parse(contents);
  if (parsed?.format!=="astral-missions-v1" || !Array.isArray(parsed.missions)) throw Error("Invalid mission file");
  const known=new Set(tasks.filter(t=>!t.trashedAt).map(t=>JSON.stringify(portableTask(t))));
  const additions=[];
  for (const raw of parsed.missions) {
    if (!raw || typeof raw.completed!=="boolean" || !missionFields(raw,true)) throw Error("Invalid mission");
    const task=portableTask(raw);
    const key=JSON.stringify(task);
    if (known.has(key)) continue;
    known.add(key);
    additions.push(task);
  }
  return {additions,skipped:parsed.missions.length-additions.length};
}
