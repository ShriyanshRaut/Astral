// Return only the missing characters. Keep the draft, including its spacing, intact.
export function completionFor(draft, open) {
  const prefix = draft.trimStart().replace(/\s+/g, " ");
  if (!prefix.trim() || /[?!]$/.test(prefix.trimEnd())) return "";
  const lower = prefix.toLowerCase();
  const duration = lower.match(/^(i have|plan|i only have) (\d{1,4})\b/);
  const prompts = [
    ...(!duration ? ["I have 45 minutes. Help me plan."] : []),
    "Plan my day",
    "Focus advice",
    "What should I study today?",
    "What should I do first?",
    "What next?",
    "What is due?",
    "How should I study?",
    "How much have I done?",
    "Where should I start?",
    "Show deadlines",
    "Summarize my day",
    "Make it shorter",
    "Help me plan my day",
  ];
  if (duration) {
    const [,start,n] = duration;
    const end = start === "plan" ? "" : ". Help me plan.";
    for (const unit of ["minute", "hour", "min", "hr"]) {
      prompts.push(start + " " + n + " " + unit + (n === "1" ? "" : "s") + end);
    }
  }
  function suffix(prompt) {
    if (!prompt.toLowerCase().startsWith(lower)) return "";
    const tail = prompt.slice(prefix.length);
    return draft.length + tail.length <= 500 ? tail : "";
  }
  for (const prompt of prompts) {
    const tail = suffix(prompt);
    if (tail) return tail;
  }
  for (const task of open) {
    const title = task.text.trim().replace(/\s+/g, " ");
    for (const prompt of ["How do I start " + title + "?", "Start with " + title,
      "Break down " + title, title + " — how should I start?"]) {
      const tail = suffix(prompt);
      if (tail) return tail;
    }
  }
  return "";
}
