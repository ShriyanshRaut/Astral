// Numbers refer to labels in mission titles, never positions in a sorted list.
const label = /\b(module|mod|unit|chapter|ch|lesson|section|part|task)\s*[-.#:]?\s*(\d+)\b/i;
const kind = word => ({mod:"module", ch:"chapter"}[word] ?? word);
const number = String.raw`(?:(?:module|mod|unit|chapter|ch|lesson|section|part|task)\s*[-.#:]?\s*)?\d+\b(?!\s*(?:hours?|hrs?|h|minutes?|mins?|m)\b|:\d)`;
const series = new RegExp(String.raw`\b${number}(?:\s*(?:,\s*(?:then\s+)?|then\s+|and\s+|->|→|>)\s*${number})+`,"i");
const start = new RegExp(String.raw`\b(?:start(?:ing)? with|begin with|focus on|do|study|work on)\s+(${number})|\b(${number})\s+first\b`,"i");

export function requestedSequence(question, open) {
  const chain = question.match(series);
  const first = question.match(start);
  const request = chain?.[0] ?? first?.[1] ?? first?.[2];
  if (!request) return null;
  if (!chain && !label.test(request) && /\b(?:do|study)\s+\d+\s+(?:questions?|exercises?|chapters?|modules?|tasks?|problems?|pages?)\b/i.test(question)) return null;
  const ids = [];
  let group;
  for (const [token] of request.matchAll(new RegExp(number,"gi"))) {
    const named = token.match(label);
    if (named) group = kind(named[1].toLowerCase());
    const value = Number(token.match(/\d+/)[0]);
    const choices = open.filter(task => {
      const match = task.text.match(label);
      return match && Number(match[2]) === value && (!group || kind(match[1].toLowerCase()) === group);
    });
    const exact = choices.filter(t => question.toLowerCase().endsWith(t.text.toLowerCase()));
    if (!chain && exact.length === 1) return {ids:[exact[0].id], chain:false};
    if (choices.length !== 1) {
      return {error: choices.length
        ? `Which one did you mean by ${value}? ${choices.map(t=>t.text).join(" or ")}? Say “start with” followed by the full title.`
        : `I couldn’t find an open mission numbered ${value} on this day. Which title did you mean?`};
    }
    if (!ids.includes(choices[0].id)) ids.push(choices[0].id);
  }
  return {ids, chain:!!chain};
}

export function inSequence(items, ids = []) {
  const rank = new Map(ids.map((id,i)=>[id,i]));
  return [...items].sort((a,b)=>(rank.get(a.task.id) ?? ids.length) - (rank.get(b.task.id) ?? ids.length));
}
