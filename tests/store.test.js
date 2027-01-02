import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { createAccountStore } from "../src/store/useStore.js";

const owner = "00000000-0000-4000-8000-000000000001";
const task = { id: crypto.randomUUID(), user_id: owner, text: "Review", date: "2026-12-24",
  tags: ["Work"], due_time: "09:00", priority: "high", completed: false, updated_at: "2026-12-24T00:00:00Z" };

function fixture() {
  const calls = [], responses = [], values = new Map();
  const storage = {
    get length(){return values.size}, key:i=>[...values.keys()][i],
    getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,v),
    removeItem: k => values.delete(k),
  };
  const client = createClient("https://fixture.invalid", "local-test", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (url, options) => {
      const call = { method: options.method, q: new URL(url).searchParams,
        body: options.body ? JSON.parse(options.body) : null };
      calls.push(call);
      const response = responses.shift();
      if (!response) return Response.json({ message: "Unexpected request" }, { status: 400 });
      return typeof response === "function" ? response(call) : Response.json(response);
    } },
  });
  const make = (id = owner) => createAccountStore(client, id, storage).getState;
  return { make, responses, values, calls };
}

test("shared legacy tasks and injected preferences cannot hydrate account data", async () => {
  const { make, responses, values, calls } = fixture();
  for (const name of ["astral-store-v1", "flashy-todo-v4"]) values.set(name, "legacy");
  values.set("astral-preferences-v2:" + owner, JSON.stringify({ state: { tasks: [task], loaded: true, theme: "pink" } }));
  const state = make();
  assert.deepEqual(state().tasks, []);
  assert.equal(state().loaded, false);
  assert.equal(state().theme, "pink");
  responses.push([]);
  await state().fetchCloudTasks();
  assert.deepEqual(calls.map(c => c.method), ["GET"]);
  assert.equal(calls[0].q.get("user_id"), "eq." + owner);
  state().setTheme("dark");
  assert.equal(make()().theme, "dark");
  assert.equal(make("B")().theme, "beige");
  assert.equal(values.get("flashy-todo-v4"), "legacy");
  assert.equal(values.get("astral-store-v1"), "legacy");
  assert.deepEqual(Object.keys(JSON.parse(values.get("astral-preferences-v2:" + owner)).state).sort(), ["settings","theme"]);
});

test("UUID create, conditional completion and scoped deletion require confirmed rows", async () => {
  const { make, responses, calls } = fixture();
  const state = make();
  responses.push([], ({body}) => Response.json(body));
  await state().fetchCloudTasks();
  assert.equal(await state().addTask({ ...task, user_id: "B", dueTime: "09:00" }), true);
  const row = calls[1].body;
  assert.equal(calls[1].method, "POST");
  assert.match(row.id, /^[a-f0-9-]{36}$/);
  assert.notEqual(row.id, task.id);
  assert.equal(row.user_id, owner);
  assert.equal(row.due_time, "09:00");
  assert.equal(state().tasks[0].dueTime, "09:00");
  responses.push({ ...row, completed: true }, [{id: row.id, user_id: owner}]);
  await state().toggleTask(row.id);
  assert.equal(state().tasks[0].completed, true);
  assert.deepEqual(calls[2].body, { completed: true });
  assert.equal(calls[2].q.get("id"), "eq." + row.id);
  await state().deleteTask(row.id);
  assert.equal(calls[3].q.get("id"), "in.(" + row.id + ")");
  for (const c of calls.slice(2)) assert.equal(c.q.get("user_id"), "eq." + owner);
  assert.deepEqual(state().tasks, []);
  assert.equal(state().syncStatus, "synced");
});

test("bulk clear only affects selected completed records on the requested day", async () => {
  const { make, responses, calls } = fixture();
  const state = make();
  const other = { ...task, id: crypto.randomUUID(), date: "2026-12-25", completed: true };
  responses.push([{...task, completed: true}, other], [task]);
  await state().fetchCloudTasks();
  await state().clearCompleted(task.date, [task.id]);
  assert.equal(calls[1].q.get("completed"), "eq.true");
  assert.equal(calls[1].q.get("date"), "eq." + task.date);
  assert.equal(calls[1].q.get("user_id"), "eq." + owner);
  assert.deepEqual(state().tasks.map(t => t.id), [other.id]);
});

test("permission errors, empty deletion and stale updates preserve confirmed state", async () => {
  const { make, responses, calls } = fixture();
  const state = make();
  const denied = () => Response.json({ code: "42501", message: "denied" }, { status: 403 });
  responses.push(denied, [task], denied, [task], [], [task], denied);
  assert.equal(await state().fetchCloudTasks(), false);
  assert.equal(state().loaded, false);
  for (const op of [() => state().toggleTask(task.id), () => state().deleteTask(task.id), () => state().addTask(task)]) {
    await state().fetchCloudTasks();
    assert.equal(await op(), false);
    assert.equal(state().syncStatus, "error");
    assert.equal(state().tasks[0].completed, false);
  }
  assert.equal(calls[2].q.get("updated_at"), "eq." + task.updated_at);
  assert.ok(state().pendingId);
  assert.equal(await state().addTask(task), false);
  assert.equal(calls.length, 7);
});

test("no simultaneous fetch or write, and no data from a disposed session", async () => {
  const { make, responses, calls } = fixture();
  const state = make();
  const delayed = Promise.withResolvers();
  responses.push(() => delayed.promise);
  const load = state().fetchCloudTasks();
  assert.equal(await state().fetchCloudTasks(), false);
  assert.equal(await state().addTask(task), false);
  state().dispose();
  delayed.resolve(Response.json([task]));
  assert.equal(await load, false);
  assert.deepEqual(state().tasks, []);
  assert.equal(await state().fetchCloudTasks(), false);
  assert.ok(calls.length <= 1);
});

test("wrong-owner results fail closed and pagination respects server row limits", async () => {
  const { make, responses, calls } = fixture();
  const state = make();
  responses.push([{...task,user_id:"B"}]);
  assert.equal(await state().fetchCloudTasks(), false);
  assert.deepEqual(state().tasks, []);
  const page = (n, row) => () => Response.json([row], { headers: { "content-range": n+"-"+n+"/2" } });
  responses.push(page(0,task), page(1,{ ...task,id:crypto.randomUUID() }));
  assert.equal(await state().fetchCloudTasks(), true);
  assert.equal(state().tasks.length, 2);
  assert.equal(calls[2].q.get("offset"), "1");
});

test("a stale single delete checks its timestamp and a reload recovers the newer version", async () => {
  const { make, responses, calls } = fixture();
  const state = make();
  const newer = { ...task, completed: true, updated_at: "2026-12-24T00:00:30Z" };
  responses.push([task], [], [newer]);
  await state().fetchCloudTasks();
  assert.equal(await state().deleteTask(task.id), false);
  assert.equal(calls[1].q.get("updated_at"), "eq." + task.updated_at);
  assert.match(state().error, /changed elsewhere/);
  assert.equal(state().tasks[0].completed, false);
  assert.equal(await state().deleteTask(task.id), false);
  const load = state().fetchCloudTasks();
  assert.equal(state().refreshing, true);
  await load;
  assert.equal(state().refreshing, false);
  assert.equal(state().tasks[0].completed, true);
  assert.deepEqual(calls.map(c => c.method), ["GET", "DELETE", "GET"]);
});

test("an uncertain insert can be reconciled by its UUID without sending it twice", async () => {
  const { make, responses, calls } = fixture();
  const state = make();
  let stored;
  responses.push([], ({ body }) => {
    stored = body;
    return Response.json({ message: "lost acknowledgement" }, { status: 400 });
  }, () => Response.json([stored]));
  await state().fetchCloudTasks();
  assert.equal(await state().addTask(task), false);
  assert.equal(state().pendingId, stored.id);
  assert.equal(await state().addTask(task), false);
  assert.equal(await state().fetchCloudTasks(), true);
  assert.deepEqual(state().tasks.map(t => t.id), [stored.id]);
  assert.equal(state().pendingId, null);
  assert.deepEqual(calls.map(c => c.method), ["GET", "POST", "GET"]);
});

test("retrying a delayed insert after an empty read reuses the original UUID", async () => {
  const { make, responses, calls } = fixture();
  const state = make();
  const lost = () => Response.json({ message: "timeout" }, { status: 408 });
  responses.push([], lost, [], ({ body }) => Response.json(body), ({ body }) => Response.json(body));
  await state().fetchCloudTasks();
  await state().addTask(task);
  await state().fetchCloudTasks();
  await state().addTask({ ...task });
  assert.equal(calls[1].body.id, calls[3].body.id);
  await state().addTask(task);
  assert.notEqual(calls[3].body.id, calls[4].body.id);
});

test("changing a draft after a failed insert starts a new operation", async () => {
  const { make, responses, calls } = fixture();
  const state = make();
  responses.push([], () => Response.json({}, { status: 400 }), [], ({body}) => Response.json(body));
  await state().fetchCloudTasks();
  await state().addTask(task);
  await state().fetchCloudTasks();
  await state().addTask({ ...task, dueTime: "11:30" });
  assert.notEqual(calls[1].body.id, calls[3].body.id);
});

test("a shrinking result set mid-read keeps the last complete snapshot", async () => {
  const { make, responses } = fixture();
  const state = make();
  const other = { ...task, id: crypto.randomUUID() };
  responses.push([task],
    () => Response.json([other], { headers: { "content-range": "0-0/2" } }),
    () => Response.json([], { headers: { "content-range": "*/1" } }));
  await state().fetchCloudTasks();
  assert.equal(await state().fetchCloudTasks(), false);
  assert.deepEqual(state().tasks.map(t => t.id), [task.id]);
});

test("nullable entries in a PostgreSQL text array cannot break mission search", async () => {
  const { make, responses } = fixture();
  const state = make();
  responses.push([{...task, tags: [null, "Work", null]}]);
  await state().fetchCloudTasks();
  assert.deepEqual(state().tasks[0].tags, ["Work"]);
});

test("a late insert that appears on a second read is recognized without a second POST", async () => {
  const { make, responses, calls } = fixture();
  const state = make();
  let stored;
  responses.push([], ({ body }) => {
    stored = body;
    return Response.json({}, { status: 408 });
  }, [], () => Response.json([stored]));
  await state().fetchCloudTasks();
  await state().addTask(task);
  await state().fetchCloudTasks();
  assert.equal(state().tasks.length, 0);
  await state().fetchCloudTasks();
  assert.equal(await state().addTask(task), true);
  assert.equal(state().tasks.length, 1);
  assert.deepEqual(calls.map(c => c.method), ["GET", "POST", "GET", "GET"]);
});

test("an expired token blocks changes until a read succeeds and never replays the insert", async () => {
  const { make, responses, calls } = fixture();
  const state = make();
  responses.push([], () => Response.json({ code: "PGRST303" }, { status: 401 }), []);
  await state().fetchCloudTasks();
  assert.equal(await state().addTask(task), false);
  assert.equal(state().sessionExpired, true);
  assert.equal(state().pendingId, null);
  assert.equal(await state().addTask(task), false);
  await state().fetchCloudTasks();
  assert.equal(state().sessionExpired, false);
  assert.deepEqual(calls.map(c => c.method), ["GET", "POST", "GET"]);
});

test("rows without timestamps still reject stale completion and deletion", async () => {
  const { make, responses, calls } = fixture();
  const state = make();
  const old = { ...task, updated_at: null, completed: null };
  const newer = { ...old, completed: true };
  responses.push([old], () => Response.json({code: "PGRST116"}, {status: 406}), [newer], []);
  await state().fetchCloudTasks();
  assert.equal(await state().toggleTask(task.id), false);
  assert.equal(calls[1].q.get("completed"), "not.is.true");
  assert.equal(calls[1].q.get("updated_at"), "is.null");
  await state().fetchCloudTasks();
  assert.equal(await state().deleteTask(task.id), false);
  assert.equal(calls[3].q.get("completed"), "is.true");
  assert.equal(calls[3].q.get("updated_at"), "is.null");
  assert.equal(state().tasks.length, 1);
});

test("rescheduling is scoped, conditional and does not rewrite other fields", async () => {
  const { make, responses, calls } = fixture();
  const state = make();
  const date = "2026-12-25";
  responses.push([task], { ...task, date, priority:"critical", due_time: null, updated_at: "2026-12-24T02:00:00Z" });
  await state().fetchCloudTasks();
  const original = state().tasks[0];
  assert.equal(await state().rescheduleTask(original, date, "25:00"), false);
  assert.equal(await state().rescheduleTask(original, task.date, "09:00"), true);
  assert.equal(calls.length, 1);
  assert.equal(await state().rescheduleTask(original, date, ""), true);
  assert.deepEqual(calls[1].body, { date, due_time: null, priority:"critical" });
  for (const key of ["user_id", "date", "id", "updated_at"]) assert.equal(calls[1].q.get(key), "eq." + task[key]);
  assert.equal(calls[1].q.get("completed"), "not.is.true");
  assert.equal(state().tasks[0].dueTime, "");
  assert.equal(state().writeRevision, 1);
  assert.equal(await state().rescheduleTask(original, date, "11:00"), false);
  assert.match(state().error, /changed elsewhere/);
  assert.equal(calls.length, 2);
});

test("stale scheduling response leaves the last confirmed date in place", async () => {
  const { make, responses } = fixture();
  const state = make();
  responses.push([task], () => Response.json({ code: "PGRST116" }, {status: 406}));
  await state().fetchCloudTasks();
  assert.equal(await state().rescheduleTask(state().tasks[0], "2026-12-25", "10:15"), false);
  assert.match(state().error, /changed elsewhere/);
  assert.equal(state().tasks[0].date, task.date);
  assert.equal(state().writeRevision, 0);
  assert.equal(state().moves.size,0);
});

test("reduced effects preference stays scoped to the signed-in account", () => {
  const { make } = fixture();
  const state = make();
  assert.equal(state().settings.reducedEffects, false);
  state().setSettings(settings => ({...settings, reducedEffects:true}));
  assert.equal(make()().settings.reducedEffects,true);
  assert.equal(make("other")().settings.reducedEffects,false);
});

test("only successful toggles record local completion time and reopening removes it",async()=>{
  const {make,responses,values} = fixture();
  const key = "astral-done-v1:"+owner+":"+task.id;
  const state = make();
  responses.push([task],{...task,completed:true,user_id:"other"},[task],{...task,completed:true},task);
  await state().fetchCloudTasks();
  assert.equal(await state().toggleTask(task.id),false);
  assert.equal(values.has(key),false);
  await state().fetchCloudTasks();
  await state().toggleTask(task.id);
  assert.equal(values.get(key),String(Date.parse(task.updated_at)));
  await state().toggleTask(task.id);
  assert.equal(values.has(key),false);
});

test("legacy tasks support edits without requiring new columns or overwriting remote revisions",async()=>{
  const {make,responses,calls}=fixture();
  const state=make();
  responses.push([task],{...task,text:"Changed",updated_at:"2026-12-27T00:00:00Z"});
  await state().fetchCloudTasks();
  const original=state().tasks[0];
  const draft={...original,text:"Changed"};
  assert.equal(await state().editTask(original,draft),true);
  assert.equal(calls[1].q.get("updated_at"),"eq."+task.updated_at);
  assert.equal(calls[1].q.get("user_id"),"eq."+owner);
  assert.equal("notes" in calls[1].body,false);
  assert.equal(await state().editTask(original,draft),false);
  assert.equal(calls.length,2);
});

test("extended edits, trash and restore wait for cloud confirmation",async()=>{
  const {make,responses,calls}=fixture();
  const row={...task,notes:"",repeat_rule:"weekly",checklist:[],trashed_at:null};
  const state=make();
  responses.push([row],({body})=>Response.json({...row,...body}),
    ({body})=>Response.json([{...row,...body}]),[row],{...row,completed:true},[{...row,completed:true},{...row,id:"successor"}]);
  await state().fetchCloudTasks();
  const original=state().tasks[0];
  assert.equal(await state().editTask(original,{...original,notes:"Study",checklist:[{text:"Read",done:true}]}),true);
  assert.equal(state().tasks[0].checklist[0].done,true);
  assert.equal(await state().moveToTrash([row.id]),true);
  assert.ok(state().tasks[0].trashedAt);
  assert.equal(await state().restoreTasks([row.id]),true);
  assert.equal(state().tasks[0].trashedAt,null);
  assert.equal(await state().toggleTask(row.id),true);
  assert.equal(state().tasks[1].id,"successor");
  assert.equal(calls.at(-1).method,"GET");
});

test("mission import always assigns the current owner and ignores supplied IDs",async()=>{
  const {make,responses,calls}=fixture();
  const state=make();
  responses.push([],()=>new Response(null,{status:201}),[task]);
  await state().fetchCloudTasks();
  assert.equal(await state().importMissions([{...task,user_id:"someone",notes:"",checklist:[],repeat:"none",dueTime:""}]),true);
  assert.equal(calls[1].body[0].user_id,owner);
  assert.equal("id" in calls[1].body[0],false);
  assert.equal("updated_at" in calls[1].body[0],false);
  assert.equal(calls[2].method,"GET");
});

test("forward edits promote open missions, record one original slot and isolate history",async()=>{
  const {make,responses,calls}=fixture();
  const state=make();
  const date="2026-12-25";
  const moved={...task,date,priority:"critical"};
  responses.push([task],moved,[moved],[]);
  await state().fetchCloudTasks();
  const original=state().tasks[0];
  assert.ok(await state().editTask(original,{...original,date}));
  assert.equal(calls[1].body.priority,"critical");
  const reloaded=make();
  await reloaded().fetchCloudTasks();
  assert.deepEqual([...reloaded().moves],[task.date+":"+task.id]);
  const other=make("other");
  await other().fetchCloudTasks();
  assert.equal(other().moves.size,0);
});

test("time-only changes preserve priority and daily history",async()=>{
  const {make,responses,calls}=fixture();
  const state=make();
  responses.push([task],{...task,due_time:"11:00"});
  await state().fetchCloudTasks();
  assert.ok(await state().rescheduleTask(state().tasks[0],task.date,"11:00"));
  assert.equal("priority" in calls[1].body,false);
  assert.equal(state().moves.size,0);
});
