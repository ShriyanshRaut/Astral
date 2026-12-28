import { suggestMission } from "../smartEntry.js";
import { getLocalIsoDate } from "../productivity.js";

export const help = "I can add a task with your approval, plan your day or check deadlines. Try “add finish notes tomorrow at 6pm”.";

export function commandText(message) {
  return message.trim().replace(/^(?:(?:ok(?:ay)?|hey|hloo|hi|please|astral|can you|could you|would you)[\s,!.]+)+/i, "");
}

export function captureMission(message, {date, now}, awaitingTitle = false) {
  const command = commandText(message);
  const add = /^(?:add|create)\b/i.test(command);
  if (!add && !awaitingTitle) return null;
  if (!add && /^(?:cancel|never mind|nevermind|stop)$/i.test(command)) return {text:"Cancelled."};
  const input = (add ? command.replace(/^(?:add|create)\b[\s:,-]*/i,"")
    .replace(/^(?:(?:a|an|another|new|one more)\s+)*(?:task|mission|todo|to-do)\b[\s:,-]*(?:(?:called|named|for|to)\b[\s:,-]*)?/i,"")
    : message).trim().replace(/[?.]+$/, "");
  const draft = suggestMission({
    input, now, today:getLocalIsoDate(now), selectedDate:date,
    priority:"medium", tagInput:"", dueTime:"", allowPlain:true,
  });
  if (!input || draft.error === "Start with a mission title." ||
      (!draft.error && (!/[\p{L}\p{N}]/u.test(draft.text) || /^(?:another|a|new|for|to|please|something)$/i.test(draft.text)))) {
    return {text:"What would you like to call the task?", awaitingTitle:true};
  }
  return draft.error ? {text:draft.error + " Try “add” again with the corrected details."} : {draft};
}

// Only the preview buttons call this function. A missing acknowledgement
// must be reconciled by ID before the preview can offer another write.
export async function resolvePreview(draft, action, store) {
  if (action !== "add") return {text:"Cancelled. Nothing added."};
  try {
    if (await store.getState().addTask(draft, "chat")) return savedReply(draft);
  } catch { /* Retain the preview on unexpected failures too. */ }
  return {draft, failed:true, pendingId:store.getState().pendingId};
}

export function savedReply(draft) {
  return {text:`Added “${draft.text}” for ${draft.date}${draft.dueTime ? " at " + draft.dueTime : ""}.`};
}
