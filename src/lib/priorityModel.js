import { validSchedule } from "./schedule.js";

const levels = ["low", "medium", "high", "critical"];
const examples = {
  low: [
    "Browse wallpapers", "Watch movie", "Watch optional tutorial", "Organize screenshots",
    "Organize bookmarks", "Sort photos", "Clean downloads folder", "Explore hobby ideas",
    "Read optional articles", "Try new theme", "Play video games", "Update playlist",
  ],
  medium: [
    "Study DSA", "Review lecture notes", "Practice coding", "Plan next week",
    "Buy groceries", "Go to gym", "Read chapter", "Prepare meeting notes",
    "Clean room", "Check email", "Take a break", "Write project notes",
  ],
  high: [
    "Submit assignment", "Finish homework", "Submit final report", "Meet project deadline",
    "Pay rent", "Pay electricity bill", "Pay tuition fees", "File taxes",
    "Prepare for exam", "Revise for final exam", "Register for exam", "Attend job interview",
    "Submit application", "Renew passport", "Deliver client project", "Fix blocking bug",
  ],
  critical: [
    "Restore production outage", "Fix critical incident", "Resolve server outage",
    "Restore lost data", "Stop payment fraud", "Respond to emergency",
  ],
};
const starter = Object.entries(examples).flatMap(([priority, titles]) =>
  titles.map(text => ({ text, priority })));
const stop = new Set("a an the and to for of in my with on at".split(" "));

function features(task) {
  const words = task.text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const keys = new Set(words.filter(word => !stop.has(word)));
  for (const tag of task.tags ?? []) {
    const label = tag.trim().normalize("NFKC").toLowerCase();
    if (label) keys.add("#" + label);
  }
  return keys;
}

// Sparse cosine k-nearest neighbors. Build an inverted index only for the
// current account. Each training row contributes one vote, even for repeated words.
function train(rows) {
  const index = new Map();
  for (const row of rows) {
    const keys = features(row);
    const example = { priority: row.priority, size: keys.size, title: row.text };
    for (const key of keys) {
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(example);
    }
  }
  return keys => {
    const overlaps = new Map();
    for (const key of keys) {
      for (const example of index.get(key) ?? []) {
        overlaps.set(example, (overlaps.get(example) ?? 0) + 1);
      }
    }
    const neighbors = [];
    for (const [example, matches] of overlaps) {
      const weight = matches ** 2 / (keys.size * example.size);
      // A lone shared word in two longer titles is weak evidence.
      if (weight >= 0.36) neighbors.push({ ...example, weight });
    }
    neighbors.sort((a,b) => b.weight - a.weight);
    const votes = new Map();
    let total = 0;
    for (const { priority, weight } of neighbors.slice(0, 3)) {
      votes.set(priority, (votes.get(priority) ?? 0) + weight);
      total += weight;
    }
    for (const [priority, vote] of votes) {
      if (vote >= 0.65 * total) {
        return { priority, example: neighbors.find(row => row.priority === priority).title };
      }
    }
    return null;
  };
}

const predictStarter = train(starter);

export function trainPriorityModel(tasks) {
  const personal = train(tasks.filter(task => task.completed && levels.includes(task.priority)));
  return task => {
    const keys = features(task);
    const learned = personal(keys);
    if (learned) return { priority: learned.priority, reason: "Similar to your completed missions" };
    const fallback = predictStarter(keys);
    if (!fallback) return null;
    return { priority: fallback.priority, reason: "Similar to “" + fallback.example + "”" };
  };
}

// Deadlines are a transparent rule layered on top of the classifier.
// Preserve explicit levels, except for elevating an imminent low priority.
export function rankPriorities(visible, predict, now) {
  const suggestions = new Map();
  const active = [], completed = [];
  for (const task of visible) {
    if (task.completed) {
      completed.push(task);
      continue;
    }
    const time = task.dueTime?.slice(0, 5);
    const due = time && validSchedule(task.date, time)
      ? new Date(task.date + "T" + time).getTime() : Infinity;
    const minutes = Math.ceil((due - now.getTime()) / 60000);
    const prediction = task.priority === "medium" ? predict(task) : null;
    let priority = prediction?.priority ?? task.priority;
    let reason = prediction?.reason ?? (task.priority === "medium"
      ? "No close match. Keeping your priority." : "Your saved priority");
    if (minutes <= 60 && priority !== "critical") {
      priority = "high";
      reason = minutes < 0 ? "Past due" : minutes === 0 ? "Due now" : "Due within an hour";
    }
    suggestions.set(task.id, { priority, reason, rank: 0 });
    active.push({ task, due, level: levels.indexOf(priority) });
  }
  // Stable sort preserves the user's chosen order for equivalent items.
  active.sort((a,b) => b.level - a.level || a.due - b.due);
  const ordered = active.map(({ task }, i) => {
    suggestions.get(task.id).rank = i + 1;
    return task;
  });
  return { ordered: ordered.concat(completed), suggestions };
}
