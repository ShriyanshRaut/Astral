export function getLocalIsoDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

// Local noon keeps calendar arithmetic away from most daylight saving transitions.
export function shiftDay(iso, days) {
  const date = new Date(iso + "T12:00:00");
  date.setDate(date.getDate() + days);
  return getLocalIsoDate(date);
}

export function countByDay(tasks, moves = new Set()) {
  const counts = new Map();
  for (const task of tasks) {
    if (!task.date) continue;
    const day = counts.get(task.date) ?? { total: 0, done: 0 };
    day.total++;
    if (task.completed) day.done++;
    counts.set(task.date, day);
  }
  // Historical attempts count toward that day's percentage only. A returned
  // mission already occupies its original slot, even if it moves again later.
  const present = new Set(tasks.map(task=>task.date+":"+task.id));
  for (const marker of moves) {
    if (present.has(marker)) continue;
    const date = marker.slice(0,10);
    const day = counts.get(date) ?? {total:0,done:0};
    day.moved = (day.moved ?? 0)+1;
    counts.set(date,day);
  }
  return counts;
}

export function dayProgress({total=0,done=0,moved=0}={}) {
  const planned = total + moved;
  return {planned,percent:planned ? Math.round(done/planned*100) : 0};
}

export function durationMinutes(tag) {
  const minutes = Number(/^(\d{1,3})min$/i.exec(tag)?.[1]);
  return minutes >= 1 && minutes <= 180 ? minutes : 0;
}

export function goalFor(date, base, goals = {}) {
  return goals[new Date(date+"T12:00:00").getDay()] ?? base;
}

export function streakDays(counts, today, forgiving, goals = {}) {
  let date = today;
  if (forgiving && !counts.get(date)?.done) date = shiftDay(date, -1);
  let streak = 0;
  if (Array.from({length:7},(_,i)=>goals[i]).every(n=>n===0)) return 0;
  while (counts.get(date)?.done || goalFor(date,1,goals)===0) {
    if (goalFor(date,1,goals)) streak++;
    date = shiftDay(date, -1);
  }
  return streak;
}

export function weekSummary(counts, selected) {
  const weekday = new Date(selected + "T12:00:00").getDay();
  const monday = shiftDay(selected, -((weekday + 6) % 7));
  let total = 0, done = 0;
  const days = Array.from({ length: 7 }, (_, index) => {
    const iso = shiftDay(monday, index);
    const stats = counts.get(iso) ?? { total: 0, done: 0 };
    total += stats.total;
    done += stats.done;
    return { iso, date: new Date(iso + "T12:00:00"), ...stats };
  });
  return { days, total, done, percent: total ? Math.round(100 * done / total) : 0 };
}

// These are scheduled-date statistics. Clearing a mission removes it from the totals.
export function weekInsights(counts, week, goal, goals) {
  const previous = weekSummary(counts, shiftDay(week.days[0].iso, -7));
  return {
    remaining: week.total - week.done,
    goalDays: week.days.filter(day => {
      const target = goalFor(day.iso,goal,goals);
      return target > 0 && day.done >= target;
    }).length,
    activeDays: week.days.filter(day => day.done > 0).length,
    previousDone: previous.done,
    previousTotal: previous.total,
  };
}

// Compare the same weekdays in each week. A future week has no elapsed days.
export function productivityInsights(counts, week, today) {
  const elapsed = week.days.filter(day => day.iso <= today).length;
  const periods = [];
  for (let offset = 3; elapsed && offset >= 0; offset--) {
    const start = shiftDay(week.days[0].iso, -7 * offset);
    let done = 0, total = 0;
    for (let i = 0; i < elapsed; i++) {
      const day = counts.get(shiftDay(start, i));
      if (day) {
        done += day.done;
        total += day.total;
      }
    }
    periods.push({ start, done, total, rate: total ? Math.round(100 * done / total) : null });
  }
  const current = periods.at(-1)?.rate;
  const previous = periods.at(-2)?.rate;
  const change = current == null || previous == null ? null : current - previous;
  const peak = Math.max(...week.days.map(day => day.total - day.done));
  const busiest = peak ? week.days.filter(day => day.total - day.done === peak) : [];
  return { periods, change, elapsed, busiest, peak };
}
