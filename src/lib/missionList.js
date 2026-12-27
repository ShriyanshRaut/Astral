const ranks = new Map(["critical", "high", "medium", "low"].map((name, i) => [name, i]));

export function sortMissions(tasks, order, ids = []) {
  if (order === "manual") {
    const positions = new Map(ids.map((id, i) => [id, i]));
    return [...tasks].sort((a,b) => (positions.get(a.id) ?? -1) - (positions.get(b.id) ?? -1));
  }
  if (order === "priority") {
    return [...tasks].sort((a,b) => (ranks.get(a.priority) ?? 4) - (ranks.get(b.priority) ?? 4));
  }
  if (order === "time") {
    return [...tasks].sort((a,b) => (a.dueTime || "99:99").localeCompare(b.dueTime || "99:99"));
  }
  return tasks;
}

export function distinctTags(tags) {
  const labels = new Map();
  for (const raw of tags) {
    const label = raw.trim();
    const key = label.toLowerCase();
    if (label && !labels.has(key)) labels.set(key, label);
  }
  return [...labels.values()];
}

export function matchesTag(task, tag) {
  return !tag || task.tags.some(label => label.trim().toLowerCase() === tag.toLowerCase());
}

// Reorder matching rows in their existing slots, leaving filtered-out rows in place.
export function moveMission(day, matches, source, target, after) {
  const ids = matches.map(task => task.id);
  const from = ids.indexOf(source);
  if (from < 0 || source === target || !ids.includes(target)) return null;
  ids.splice(from, 1);
  const to = ids.indexOf(target) + Number(after);
  if (from === to) return null;
  ids.splice(to, 0, source);
  const slots = new Set(ids);
  let i = 0;
  return { ids: day.map(task => slots.has(task.id) ? ids[i++] : task.id), to };
}
