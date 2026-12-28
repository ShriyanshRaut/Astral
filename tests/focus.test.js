import test from "node:test";
import assert from "node:assert/strict";
import { changeFocus, initialFocus, focusKey, readFocus, remaining, focusStats, focusAdvice, formatClock } from "../src/lib/focus.js";
import { createAssistant } from "../src/lib/planner/assistant.js";
import { getLocalIsoDate } from "../src/lib/productivity.js";

const now = new Date("2026-12-25T12:00:00").getTime();
const start = {type:"start",work:2,rest:1,subject:"ML",mission:"a"};
const running = changeFocus(initialFocus,start,now);
const tick = (state,ms)=>changeFocus(state,{type:"tick"},now+ms);

test("focus rejects invalid durations and a second start",()=>{
  for (const bad of [{work:0},{work:1.5},{work:181},{rest:61},{rest:-1},{subject:" "}]) {
    assert.equal(changeFocus(initialFocus,{...start,...bad},now),initialFocus);
  }
  assert.equal(changeFocus(running,start,now+5000),running);
  assert.equal(formatClock(10800),"180:00");
});

test("paused rounds persist across reload, excluding paused time from early finishes",()=>{
  const paused = changeFocus(running,{type:"pause"},now+30000);
  const saved = readFocus(JSON.stringify(paused));
  assert.equal(remaining(saved.active,now+300000),90000);
  const resumed = changeFocus(saved,{type:"resume"},now+300000);
  const done = changeFocus(resumed,{type:"finish"},now+315000);
  assert.equal(done.active,null);
  assert.deepEqual(done.history,[{subject:"ML",mission:"a",complete:false,seconds:45,end:now+315000}]);
});

test("late or duplicate ticks keep original deadline and never count break minutes",()=>{
  const rest = tick(running,135000);
  assert.equal(remaining(rest.active,now+135000),45000);
  assert.equal(rest.history[0].end,now+120000);
  assert.equal(tick(rest,135000),rest);
  const ready = tick(rest,180000);
  assert.equal(ready.active,null);
  assert.equal(ready.history.length,1);
  assert.equal(ready.history[0].seconds,120);
  assert.deepEqual(ready.history,tick(running,900000).history);
  assert.equal(tick(running,900000).active,null);
  assert.equal(changeFocus(rest,{type:"finish"},now+140000).history.length,1);
  assert.equal(changeFocus(ready,{type:"clear"},now+200000).history.length,0);
});

test("per-account history groups subjects by local end date",()=>{
  assert.notEqual(focusKey("one"),focusKey("two"));
  assert.throws(()=>readFocus('{"active":{}}'));
  const history = [{subject:"ML",seconds:60,end:now},{subject:"ml",seconds:15,end:now},
    {subject:"AI",seconds:600,end:now-86400000}];
  const stats = focusStats(history,"2026-12-25","2026-12-25");
  assert.deepEqual(stats.subjects,[{subject:"ML",seconds:75}]);
  assert.equal(stats.seconds,75);
});

test("Ask Astral uses finished round lengths and breaks priority ties by time logged",async()=>{
  const open = [{id:"a",text:"ML",priority:"high"},{id:"b",text:"AI",priority:"high"}];
  const history = tick(running,120000).history;
  assert.match(focusAdvice(history,open,"2026-12-25"),/Try 2 minutes on AI/);
  assert.match(focusAdvice(history,open,"2027-01-01"),/No focus time/);
  const assistant = createAssistant();
  const reply = await assistant.ask("What should I study today?",{open,focusHistory:[{...history[0],end:Date.now()}]},[]);
  assert.match(reply.text,/Try 2 minutes on AI/);
  assert.match(focusAdvice([],open,getLocalIsoDate()),/No focus time/);
  assistant.close();
});

test("a short start preserves preferences, active rounds and actual minutes in history", () => {
  const previous = {...initialFocus,work:45};
  const quick = changeFocus(previous,{...start,quick:true,work:10,rest:previous.rest},now);
  assert.equal(quick.work,45);
  assert.equal(quick.active.mission,"a");
  assert.equal(remaining(quick.active,now),600000);
  assert.equal(changeFocus(quick,start,now+1000),quick);
  const restored = readFocus(JSON.stringify(quick));
  assert.equal(changeFocus(restored,{type:"finish"},now+75000).history[0].seconds,75);
  const finished = tick(restored,600000);
  assert.equal(finished.history[0].seconds,600);
  assert.equal(finished.active.phase,"break");
  assert.equal(finished.work,45);
});
