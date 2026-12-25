import { validSchedule } from "../lib/schedule.js";
import { createStore } from "zustand/vanilla";
import { persist, createJSONStorage } from "zustand/middleware";

export const themeOrder = ["beige", "pink", "dark"];

const COLUMNS = "id,user_id,text,completed,date,priority,tags,due_time,updated_at";
const PAGE_SIZE = 500;
const defaults = { dailyGoal: 5, userName: "Operator", forgivingStreak: true, volume: 0.25 };

function preferences(saved) {
  const s = saved?.settings;
  return {
    theme: themeOrder.includes(saved?.theme) ? saved.theme : themeOrder[0],
    settings: {
      dailyGoal: Number.isSafeInteger(s?.dailyGoal) && s.dailyGoal > 0 ? s.dailyGoal : defaults.dailyGoal,
      userName: typeof s?.userName === "string" ? s.userName : defaults.userName,
      reducedEffects: s?.reducedEffects === true,
      forgivingStreak: typeof s?.forgivingStreak === "boolean" ? s.forgivingStreak : defaults.forgivingStreak,
      volume: Number.isFinite(s?.volume) && s.volume >= 0 && s.volume <= 1 ? s.volume : defaults.volume,
    },
  };
}

function fromRow(row, owner) {
  if (!row?.id || row.user_id !== owner) throw new Error("Unexpected task owner");
  return {
    id: row.id, text: row.text, completed: !!row.completed, date: row.date,
    priority: row.priority ?? "medium", tags: row.tags?.filter(tag => typeof tag === "string") ?? [], dueTime: row.due_time ?? "",
    updatedAt: row.updated_at,
  };
}

// The UI treats nullable completion values as active. Guard that same state
// on the server even when a legacy timestamp is missing or hasn't advanced.
function matchSnapshot(query, task) {
  const version = task.updatedAt == null
    ? query.is("updated_at", null)
    : query.eq("updated_at", task.updatedAt);
  return task.completed ? version.is("completed", true) : version.not("completed", "is", true);
}

class TaskConflict extends Error {}

function checked({ data, error }) {
  if (error) throw error;
  if (!data) throw new Error("Missing task response");
  return data;
}

async function loadTasks(client, owner, signal) {
  const tasks = [];
  let count;
  do {
    const start = tasks.length;
    const response = await client.from("tasks").select(COLUMNS, { count: "exact" })
      .eq("user_id", owner).order("created_at", { ascending: false })
      .order("id").range(start, start + PAGE_SIZE - 1).abortSignal(signal);
    const rows = checked(response);
    const total = response.count ?? start + rows.length;
    if (count !== undefined && count !== total) throw new TaskConflict();
    count = total;
    if (!rows.length && start < count) throw new Error("Incomplete task response");
    tasks.push(...rows.map(row => fromRow(row, owner)));
  } while (tasks.length < count);
  if (tasks.length !== count || new Set(tasks.map(t => t.id)).size !== count) {
    throw new Error("Tasks changed during loading");
  }
  return tasks;
}

// An account switch destroys this store. No task data is ever hydrated from browser storage.
export function createAccountStore(client, owner, storage) {
  if (!owner) throw new Error("A task store requires an authenticated account");
  const lifetime = new AbortController();
  const key = 'astral-preferences-v2:' + owner;
  const browserStorage = () => storage ?? globalThis.window?.localStorage;

  return createStore(persist((set, get) => {
    // Only the current in-memory draft can reuse an unconfirmed insert ID.
    // A read can reach Postgres before a timed-out write finishes committing.
    let retryInsert = null;

    // Serialize reads and writes. Keep the last confirmed snapshot until the server acknowledges.
    async function run(operation, { load = false, pendingId = null } = {}) {
      const state = get();
      if (lifetime.signal.aborted || state.busy || (!load && state.syncStatus !== "synced")) return false;
      const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(20000)]);
      set({ busy: true, refreshing: load && state.loaded, sessionExpired: false, syncStatus: state.loaded ? "syncing" : "loading", error: null });
      try {
        const tasks = await operation(state.tasks, signal);
        if (lifetime.signal.aborted) return false;
        set({ tasks, loaded: true,
          writeRevision: state.writeRevision + (!load && tasks !== state.tasks ? 1 : 0),
          busy: false, refreshing: false, syncStatus: "synced", pendingId: null });
        return true;
      } catch (error) {
        if (lifetime.signal.aborted) return false;
        const offline = globalThis.navigator?.onLine === false;
        const expired = error?.code === "PGRST301" || error?.code === "PGRST303";
        const message = offline ? "Offline. Reconnect and reload missions."
          : error?.code === "42501" ? "Access denied. Check your account and permissions."
          : expired ? "Session expired. Retry after reconnecting or sign in again."
          : !load && (error instanceof TaskConflict || error?.code === "PGRST116")
            ? "Missions changed elsewhere. Reload to review the latest list."
          : load ? "Could not load missions. Try again."
          : "Change unconfirmed. Reload missions before trying again.";
        set({ busy: false, refreshing: false, syncStatus: offline ? "offline" : "error", error: message,
          sessionExpired: expired && !state.pendingId,
          pendingId: load ? state.pendingId : expired ? null : pendingId });
        return false;
      }
    }

    async function remove(tasks, signal, ids, date) {
      const selected = new Set(ids);
      if (!ids.length || ids.length > 100 || selected.size !== ids.length ||
          ids.some(id => !tasks.some(t => t.id === id && (!date || (t.completed && t.date === date))))) {
        throw new Error("Invalid deletion selection");
      }
      let query = client.from("tasks").delete().eq("user_id", owner).in("id", ids);
      if (date) query = query.eq("date", date).eq("completed", true);
      if (!date && ids.length === 1) {
        const task = tasks.find(t => t.id === ids[0]);
        query = matchSnapshot(query, task);
      }
      const rows = checked(await query.select("id,user_id").abortSignal(signal));
      for (const row of rows) {
        if (row.user_id !== owner || !selected.delete(row.id)) throw new Error("Unexpected deletion");
      }
      if (selected.size) throw new TaskConflict();
      const removed = new Set(ids);
      return tasks.filter(t => !removed.has(t.id));
    }

    return {
      ...preferences(), tasks: [], writeRevision: 0, liveStatus: null, sessionExpired: false, busy: false, refreshing: false, loaded: false, syncStatus: "loading",
      error: null, pendingId: null,
      setSettings: update => set(s => ({ settings: update(s.settings) })),
      setTheme: theme => set({ theme }),
      dispose() {
        lifetime.abort();
        retryInsert = null;
        set({ tasks: [], sessionExpired: false, loaded: false, busy: false, refreshing: false, syncStatus: "local", error: null, pendingId: null });
      },
      fetchCloudTasks: () => run(async (_, signal) => {
        const tasks = await loadTasks(client, owner, signal);
        if (retryInsert && get().pendingId === retryInsert.id && tasks.some(t => t.id === retryInsert.id)) {
          retryInsert = null;
        }
        return tasks;
      }, { load: true }),
      addTask(input) {
        const values = {
          user_id: owner, text: input.text, date: input.date, completed: false,
          priority: input.priority, tags: input.tags, due_time: input.dueTime || null,
        };
        const draft = JSON.stringify(values);
        const id = retryInsert?.draft === draft ? retryInsert.id : crypto.randomUUID();
        return run(async (tasks, signal) => {
          if (tasks.some(task => task.id === id)) {
            retryInsert = null;
            return tasks;
          }
          retryInsert = { id, draft };
          const row = checked(await client.from("tasks").insert({ id, ...values })
            .select(COLUMNS).abortSignal(signal).single());
          if (row.id !== id) throw new Error("Unexpected insert");
          const saved = fromRow(row, owner);
          retryInsert = null;
          return [saved, ...tasks];
        }, { pendingId: id });
      },
      toggleTask: id => run(async (tasks, signal) => {
        const task = tasks.find(t => t.id === id);
        if (!task) throw new Error("Unknown task");
        let query = client.from("tasks").update({ completed: !task.completed })
          .eq("id", id).eq("user_id", owner);
        query = matchSnapshot(query, task);
        const row = checked(await query.select(COLUMNS).abortSignal(signal).single());
        if (row.id !== id || row.completed !== !task.completed) throw new Error("Unexpected update");
        const updated = fromRow(row, owner);
        return tasks.map(t => t.id === id ? updated : t);
      }),
      setTaskPriority(original, priority) {
        if (!original || !["low", "medium", "high", "critical"].includes(priority)) {
          return Promise.resolve(false);
        }
        return run(async (tasks, signal) => {
          const task = tasks.find(t => t.id === original.id);
          if (!task || task.completed || task.updatedAt !== original.updatedAt ||
              task.priority !== original.priority || task.date !== original.date ||
              task.dueTime !== original.dueTime) throw new TaskConflict();
          if (priority === task.priority) return tasks;
          let query = client.from("tasks").update({ priority })
            .eq("id", task.id).eq("user_id", owner).eq("date", task.date);
          // Legacy null priorities display as medium.
          query = task.priority === "medium" ? query.or("priority.eq.medium,priority.is.null")
            : query.eq("priority", task.priority);
          const row = checked(await matchSnapshot(query, task).select(COLUMNS).abortSignal(signal).single());
          const updated = fromRow(row, owner);
          if (updated.id !== task.id || updated.priority !== priority || updated.completed) {
            throw new Error("Unexpected priority update");
          }
          return tasks.map(t => t.id === task.id ? updated : t);
        });
      },
      rescheduleTask(original, date, dueTime) {
        if (!original || !validSchedule(date, dueTime)) return Promise.resolve(false);
        return run(async (tasks, signal) => {
          const task = tasks.find(t => t.id === original.id);
          if (!task || task.completed || task.updatedAt !== original.updatedAt ||
              task.date !== original.date || task.dueTime !== original.dueTime) throw new TaskConflict();
          if (date === task.date && dueTime === task.dueTime) return tasks;
          const query = client.from("tasks").update({ date, due_time: dueTime || null })
            .eq("id", task.id).eq("user_id", owner).eq("date", task.date);
          const row = checked(await matchSnapshot(query, task).select(COLUMNS).abortSignal(signal).single());
          const updated = fromRow(row, owner);
          if (updated.id !== task.id || updated.date !== date || updated.dueTime !== dueTime) {
            throw new Error("Unexpected schedule");
          }
          return tasks.map(t => t.id === task.id ? updated : t);
        });
      },
      deleteTask: id => run((tasks, signal) => remove(tasks, signal, [id])),
      clearCompleted: (date, ids) => date && run((tasks, signal) => remove(tasks, signal, ids, date)),
    };
  }, {
    name: key,
    partialize: ({ theme, settings }) => ({ theme, settings }),
    merge: (saved, state) => ({ ...state, ...preferences(saved) }),
    storage: createJSONStorage(() => ({
      getItem(name) {
        try { return browserStorage()?.getItem(name); } catch { return null; }
      },
      setItem(name, value) {
        try { browserStorage()?.setItem(name, value); }
        catch { console.warn("Astral could not persist display preferences."); }
      },
      removeItem: name => browserStorage()?.removeItem(name),
    })),
  }));
}
