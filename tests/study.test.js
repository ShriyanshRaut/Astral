import test from "node:test";
import assert from "node:assert/strict";
import { changeFocus, elapsed, initialFocus, readFocus } from "../src/lib/focus.js";
import { durationMinutes, goalFor, streakDays, weekInsights, weekSummary } from "../src/lib/productivity.js";
import { tagStats, activityDays } from "../src/lib/productivityReports.js";

test("stopwatch survives reload and ignores paused time and duplicate resume",()=>{
  const started = changeFocus(initialFocus,{type:"start",stopwatch:true,work:25,rest:5,mission:"m",subject:"Math"},100);
  const saved = readFocus(JSON.stringify(started));
  const paused = changeFocus(saved,{type:"pause"},4100);
  assert.equal(elapsed(paused.active,12000),4000);
  const resumed = changeFocus(paused,{type:"resume"},14000);
  assert.equal(changeFocus(resumed,{type:"resume"},15000),resumed);
  const done = changeFocus(resumed,{type:"finish"},20000);
  assert.equal(done.history[0].seconds,10);
  assert.equal(done.active,null);
  assert.equal(done.work,25);
});

test("rest days bridge streaks without counting as goals or looping",()=>{
  const goals = {0:0,6:0,1:2};
  const counts = new Map([["2026-12-25",{done:1,total:1}],["2026-12-28",{done:2,total:2}]]);
  assert.equal(streakDays(counts,"2026-12-28",false,goals),2);
  assert.equal(streakDays(counts,"2026-12-28",false,Array(7).fill(0)),0);
  assert.equal(goalFor("2026-12-29",5,goals),5);
  assert.equal(weekInsights(counts,weekSummary(counts,"2026-12-28"),5,goals).goalDays,1);
});

test("tag activity combines case variants, skips duration labels and respects report dates",()=>{
  const end = new Date("2026-12-30T11:00").getTime();
  const days = activityDays([{id:"a",end}],[{mission:"a",end,seconds:50},{mission:"a",end:end-86400000,seconds:99}],
    [{id:"a",completed:true,text:"Study"}]);
  assert.deepEqual(tagStats(days,[{id:"a",tags:["Math","math","30min"]}],{start:"2026-12-30",end:"2026-12-30"}),
    [{label:"Math",done:1,seconds:50}]);
  assert.equal(durationMinutes("30min"),30);
  assert.equal(durationMinutes("200min"),0);
});

test("scheduled subjects with no activity stay visible",()=>{
  const date="2026-12-30";
  assert.deepEqual(tagStats(new Map(),[{date,tags:["DBMS"]}],{start:date,end:date}),
    [{label:"DBMS",done:0,seconds:0}]);
});
