import test from "node:test";
import assert from "node:assert/strict";
import { createAssistant } from "../src/lib/planner/assistant.js";
import { contextFor } from "../src/lib/planner/chat.js";
import { resolvePreview } from "../src/lib/planner/capture.js";

const context = contextFor([], "2026-12-30", new Date("2026-12-28T12:00"), 5);

test("casual add requests preview on the selected day or a parsed date", async () => {
  const chat = createAssistant();
  const {draft} = await chat.ask("add finish DBMS notes tomorrow at 6pm",context);
  assert.deepEqual(draft,{text:"finish DBMS notes", date:"2026-12-29", dueTime:"18:00", priority:"medium", tags:[]});
  const reply = await chat.ask("ok add another task for work",context);
  assert.equal(reply.draft.text,"work");
  assert.equal(reply.draft.date,context.date);
  const missing = await chat.ask("ok add another task",context);
  assert.ok(missing.awaitingTitle);
  assert.equal((await chat.ask("Call Sam",context,[missing])).draft.text,"Call Sam");
  assert.ok((await chat.ask("add tomorrow at 6pm",context)).awaitingTitle);
  assert.match((await chat.ask("add study at 25:00",context)).text,/time/);
  chat.close();
});

test("cancel never writes and failed confirmation retains the preview for review", async t => {
  const addTask = t.mock.fn(async()=>false);
  const store = {getState:()=>({addTask,pendingId:"pending"})};
  const draft = {text:"Work"};
  assert.equal((await resolvePreview(draft,"cancel",store)).draft,undefined);
  assert.equal(addTask.mock.callCount(),0);
  assert.deepEqual(await resolvePreview(draft,"add",store),{draft,failed:true,pendingId:"pending"});
  assert.equal(addTask.mock.callCount(),1);
});

test("greetings and unrelated questions get a capability reply even with an empty day", async () => {
  const chat = createAssistant();
  for (const message of ["Hloo","Hello","What is the weather today?","Who won the World Cup?","What's the capital of France?"]) {
    assert.match((await chat.ask(message,context)).text,/I can add a task/);
  }
  chat.close();
});
