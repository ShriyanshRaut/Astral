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
  assert.match(answer.text,/15 min · DSA/);
  assert.match(answer.text,/15 min · DBMS/);
  assert.equal(planAnswer("What next?",context,answer.memory).memory.first,1);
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
  assert.match(plan.text,/10 min · DBMS/);
  assert.match(planAnswer("make it shorter",context,plan.memory).text,/5 min · DBMS/);
});

test("the 45-minute action plan uses saved priorities even with browser AI present", async t => {
  const availability = t.mock.fn(async () => "available");
  const original = Object.getOwnPropertyDescriptor(globalThis, "LanguageModel");
  Object.defineProperty(globalThis, "LanguageModel", { configurable:true, value:{availability} });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "LanguageModel", original);
    else delete globalThis.LanguageModel;
  });
  const day = ["AI","ML","DBMS"].map((text,id) => ({...tasks[id],text,priority:["low","high","medium"][id]}));
  const assistant = createAssistant();
  const ctx = contextFor(day,date,now,5);
  const reply = await assistant.ask("I have 45 minutes. How should I study?",ctx,[]);
  assert.deepEqual(reply.plan.blocks.map(b => [b.title,b.minutes,b.start,b.end]),
    [["ML",20,0,20],["DBMS",15,20,35],["AI",10,35,45]]);
  assert.match(reply.plan.reason,/ML gets 20 minutes/);
  assert.match(reply.text,/precision and recall/);
  assert.match(reply.text,/LEFT JOIN/);
  assert.match(reply.text,/BFS and DFS/);
  const thanks = await assistant.ask("hmm thanks",ctx,[reply]);
  assert.deepEqual(thanks,{text:"You’re welcome!"});
  assert.match((await assistant.ask("Thanks, what next?",ctx,[reply,thanks])).text,/DBMS for 15 min/);
  assert.equal(availability.mock.callCount(),0);
  assistant.close();
});

test("standalone thanks work even on an empty day, while requests still get answered", async () => {
  const assistant = createAssistant();
  const empty = contextFor([],date,now,5);
  for (const message of ["thanks", "Hmm, thanks!", "OK thank you so much 🙏", "thx"]) {
    assert.deepEqual(await assistant.ask(message,empty,[]),{text:"You’re welcome!"});
  }
  assert.equal((await assistant.ask("Thanks! Plan 30 minutes",context,[])).plan.budget,30);
  assistant.close();
});

test("integer minute allocations cover all open missions and exactly exhaust the budget", () => {
  for (let n=3; n<=100; n++) {
    const result = planAnswer("Plan "+n+" minutes",context);
    assert.equal(result.plan.blocks.length,3);
    assert.equal(result.plan.blocks.reduce((sum,b)=>sum+b.minutes,0),n);
    assert.ok(result.plan.blocks.every(b=>b.minutes>=1));
  }
  assert.match(planAnswer("Plan 2 minutes",context).text,/at least 3 minutes/);
  assert.equal(planAnswer("Plan 1 hour 30 minutes",context).plan.budget,90);
});

const modules = [2,1,7,6,5].map(n => ({
  ...tasks[0], id:"se-"+n, text:`Module ${n} SE questions and answers`,
  priority:n>2 ? "high" : "medium",
}));
const study = contextFor(modules,date,now,5);

test("study conversation keeps explicit module order and budget across chat routes", async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "LanguageModel");
  const prompt = t.mock.fn(async () => "Software engineering is the practice of building and maintaining software.");
  Object.defineProperty(globalThis, "LanguageModel", {configurable:true, value:{
    availability:async () => "available", create:async () => ({prompt,destroy(){}}),
  }});
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "LanguageModel", original);
    else delete globalThis.LanguageModel;
  });
  const assistant = createAssistant();
  t.after(()=>assistant.close());
  const history = [];
  async function ask(question, ctx=study) {
    const result = await assistant.ask(question,ctx,history);
    history.push({question},result);
    return result;
  }
  assert.match((await ask("Summarize my day")).text,/0 of 5/);
  const initial = await ask("I have to complete all this in 10 hours, make me a study plan");
  assert.equal(initial.plan.budget,600);
  assert.match(initial.plan.blocks[0].action,/memory/);
  assert.match((await ask("how else can i study")).text,/closed-book/);
  assert.match((await ask("make a roadmap with arrows")).text,/→ Module 6/);
  assert.match((await ask("whats software engineering")).text,/Software engineering/);
  assert.equal(prompt.mock.calls[0].arguments[0],"whats software engineering");
  const plan = await ask("imma do 5 then 6 then 7 then 1 then 2");
  assert.equal(plan.plan.budget,600);
  assert.deepEqual(plan.plan.blocks.map(b=>b.id),["se-5","se-6","se-7","se-1","se-2"]);
  assert.match((await ask("start with 5")).text,/Module 5 .*134 min[\s\S]*Next up — Module 6/);
  assert.match((await ask("what next?")).text,/Module 6 .*133 min/);
  assert.match((await ask("then what")).text,/Module 7 .*133 min/);
  assert.match((await ask("what next?")).text,/Module 1 .*100 min/);
  const updated = contextFor(modules.filter(m=>m.id!=="se-6"),date,now,5);
  assert.deepEqual((await ask("plan 2 hours",updated)).plan.blocks.map(b=>b.id),["se-5","se-7","se-1","se-2"]);
  assert.equal(prompt.mock.callCount(),1);
});

test("module numbers are distinct from time, and unclear requests do not reset a plan", () => {
  const prior = planAnswer("plan 5 hours",study);
  assert.equal(prior.plan.budget,300);
  assert.match(planAnswer("start with 1",study,prior.memory).text,/^Try Module 1 /);
  assert.match(planAnswer("start with 55",study,prior.memory).text,/couldn’t find/);
  const ambiguous = contextFor([...modules,{...modules[0],id:"other",text:"Module 5 OS"}],date,now,5);
  const reply = planAnswer("start with 5",ambiguous,prior.memory);
  assert.match(reply.text,/Which one/);
  assert.equal(reply.memory,prior.memory);
  assert.match(planAnswer("start with Module 5 OS",ambiguous).text,/^Try Module 5 OS/);
  assert.deepEqual(planAnswer("1 → 2 → 5 → 6 → 7",study).plan.blocks.map(b=>b.id),
    ["se-1","se-2","se-5","se-6","se-7"]);
});

test("next skips completed modules and new conversations reset the order", async () => {
  const assistant = createAssistant();
  await assistant.ask("5 then 6 then 7 then 1 then 2",study,[]);
  const completed = modules.map(task => ({...task, completed:task.id==="se-6"}));
  const latest = contextFor(completed,date,now,5);
  assert.match((await assistant.ask("what next?",latest,[])).text,/^Try Module 7 .*Next up — Module 1/s);
  assistant.close();
  const fresh = createAssistant();
  assert.equal((await fresh.ask("Plan my day",study,[])).plan.blocks[0].id,"se-7");
  fresh.close();
});

test("manual list order controls study steps while priority controls minutes", async () => {
  const ordered = [5,6,7,1,2].map(n => modules.find(task => task.id === "se-"+n));
  const day = ordered.map((task,i) => i===0 ? {...task,priority:"low"} : task);
  const ctx = contextFor(day,date,now,5,"manual");
  const assistant = createAssistant();
  const ask = question => assistant.ask(question,ctx,[]);
  const result = await ask("I have 10 hours, make me a study plan");
  assert.deepEqual(result.plan.blocks.map(b=>b.id),day.map(t=>t.id));
  assert.ok(result.plan.blocks[0].minutes < result.plan.blocks[1].minutes);
  assert.equal(result.plan.blocks.reduce((sum,b)=>sum+b.minutes,0),600);
  assert.match((await ask("What next?")).text,/^Try Module 6/);
  assert.match((await ask("make a roadmap with arrows")).text,/Module 5.*\n→ Module 6/);
  assert.match((await ask("what should I study first?")).text,/^Try Module 5/);
  assert.match((await ask("start with 7")).text,/^Try Module 7/);
  assert.match((await ask("what next?")).text,/^Try Module 5/);
  assistant.close();
  const updated = contextFor(day.map((t,i)=>({...t,completed:i===0})),date,now,5,"manual");
  assert.equal(planAnswer("plan my day",updated).plan.blocks[0].id,"se-6");
  assert.equal(planAnswer("plan my day",contextFor(day,date,now,5,"newest")).plan.blocks[0].id,"se-6");
  assert.equal(planAnswer("where should I start?",ctx,{},[{}, {relevance:.95}]).memory.first,"se-5");
});
