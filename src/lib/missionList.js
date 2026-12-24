const ranks = new Map(["critical", "high", "medium", "low"].map((name, i) => [name, i]));

export function sortMissions(tasks, order) {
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
