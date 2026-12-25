import test from "node:test";
import assert from "node:assert/strict";
import { contextFor, factualAnswer, planAnswer } from "../src/lib/planner/chat.js";
import { createAssistant } from "../src/lib/planner/assistant.js";

const date = "2026-12-25";
const now = new Date(date + "T11:10");
const tasks = ["DBMS","AI","DSA"].map((text,id) => ({id,text,date,completed:false,tags:[],dueTime:""}));
const context = contextFor(tasks,date,now,5);

test("chat uses only the chosen date, including completed work and deadlines", () => {
  const data = contextFor([{...tasks[0],completed:true},{...tasks[1],dueTime:"11:00"},
    {...tasks[2],dueTime:"12:00"},{...tasks[0],text:"Other day",date:"2026-12-26"}],date,now,5);
  const text = factualAnswer("Summarize my day",data);
  assert.match(text,/1 of 3 done/);
  assert.match(text,/1 past due/);
  assert.match(text,/12:00/);
  assert.doesNotMatch(text,/Other day/);
  assert.match(factualAnswer("Show deadlines",data),/AI \(11:00\)/);
  assert.doesNotMatch(planAnswer("plan my day",data).text,/DBMS/);
});

test("a study session respects its time budget and supports a next-step follow-up", () => {
  const answer = planAnswer("I have 45 minutes",context);
  assert.match(answer.text,/25 min · DSA/);
  assert.match(answer.text,/20 min · DBMS/);
  assert.equal(planAnswer("What next?",context,answer.memory).memory.first,0);
  assert.match(planAnswer("Start with AI",context).text,/AI for 15 min/);
  assert.deepEqual(tasks.map(t=>t.text),["DBMS","AI","DSA"]);
});

test("empty and finished days are handled without made-up work", () => {
  assert.match(factualAnswer("Plan my day",contextFor([],date,now,5)),/no missions/);
  assert.match(factualAnswer("Plan my day",contextFor(tasks.map(t=>({...t,completed:true})),date,now,5)),/complete/);
});

test("read-only fallback works without native browser AI or workers", async () => {
  const assistant = createAssistant();
  const reply = await assistant.ask("Plan 30 minutes",context,[]);
  assert.match(reply.text,/30-minute/);
  assert.match((await assistant.ask("Delete my missions",context,[])).text,/can’t edit/);
  assistant.close();
});

test("execution and shorter follow-ups keep the requested subject and budget", () => {
  const plan = planAnswer("How do I execute my plan in 30 minutes starting with DBMS?", context);
  assert.match(plan.text,/30-minute plan/);
  assert.match(plan.text,/20 min · DBMS/);
  assert.match(planAnswer("make it shorter",context,plan.memory).text,/15 min · DBMS/);
});
