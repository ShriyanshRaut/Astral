// Larger saved priorities get a larger share. Equal levels split evenly.
// Round by largest deficit/excess while reserving one minute per mission.
const weights = new Map([["critical",5],["high",4],["medium",3],["low",2]]);

export function orderSession(items) {
  return [...items].sort((a,b) => (weights.get(b.task.priority) ?? 3) - (weights.get(a.task.priority) ?? 3)
    || (a.task.dueTime || "99:99").localeCompare(b.task.dueTime || "99:99"));
}

export function sessionBlocks(items, minutes) {
  if (items.length > minutes || !items.length) return [];
  const shares = items.map(({task}) => weights.get(task.priority) ?? 3);
  const sum = shares.reduce((a,b) => a + b, 0);
  const ideal = shares.map(weight => minutes * weight / sum);
  const lengths = ideal.map(n => Math.max(1, Math.floor(n)));
  let left = minutes - lengths.reduce((a,b) => a + b, 0);
  while (left) {
    const direction = Math.sign(left);
    let best = -Infinity, index = 0;
    for (let i = 0; i < lengths.length; i++) {
      if (direction < 0 && lengths[i] === 1) continue;
      const deficit = direction * (ideal[i] - lengths[i]);
      if (deficit > best) {
        best = deficit;
        index = i;
      }
    }
    lengths[index] += direction;
    left -= direction;
  }
  let elapsed = 0;
  return items.map(({task,profile},i) => {
    const start = elapsed;
    elapsed += lengths[i];
    return { id:task.id, title:task.text, priority:task.priority || "medium",
      due:task.dueTime?.slice(0,5), start, end:elapsed, minutes:lengths[i],
      action: lengths[i] < 3 ? "Recall one key point and note the next step."
        : profile?.step || "Pick one small deliverable. Work on it, then check what remains." };
  });
}
