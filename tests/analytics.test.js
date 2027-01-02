import test from "node:test";
import assert from "node:assert/strict";
import { activityDays, calendarGrid, chartBars, localDate, ranges, readCompletions, recordCompletion, totals } from "../src/lib/productivityReports.js";

test("calendar aligns Mondays, leap days and the 54th week column",()=>{
  const cells = calendarGrid("2012");
  assert.equal(cells[6],"2012-01-01");
  assert.equal(cells.at(-1),"2012-12-31");
  assert.equal(cells.length,372);
  assert.ok(cells.includes("2012-02-29"));
  assert.equal(calendarGrid("2026").filter(d=>d.startsWith("2026")).length,365);
});

test("comparison dates align partial periods, clamp leap years and handle year changes",()=>{
  assert.equal(ranges("2024-02-29",true,"2024-02-29").previousEnd,"2023-02-28");
  assert.equal(ranges("2024-03-30",false,"2024-03-30").previousEnd,"2024-02-29");
  assert.equal(ranges("2026-01-15",false,"2026-01-15").previousEnd,"2025-12-15");
  assert.equal(ranges("2024-01-01",true,"2026-03-04").previousEnd,"2023-12-31");
});

test("records are isolated, survive cleared missions and retract on reopening",()=>{
  const m = new Map();
  const storage = {get length(){return m.size;},key:i=>[...m.keys()][i],
    getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
  const row = {id:"unique",text:"secret",completed:true,updatedAt:"2026-01-02T12:00:00Z"};
  recordCompletion(storage,"A",row);
  recordCompletion(storage,"A",row);
  assert.equal(readCompletions(storage,"AB").length,0);
  const events = readCompletions(storage,"A");
  assert.deepEqual(events,[{id:"unique",end:Date.parse(row.updatedAt)}]);
  assert.equal(activityDays(events,[],[]).size,1);
  assert.equal(activityDays([],[],[row]).size,0);
  assert.equal(activityDays(events,[],[{...row,completed:false}]).size,0);
  recordCompletion(storage,"A",{...row,completed:false});
  assert.equal(readCompletions(storage,"A").length,0);
});

test("reports rank days and subjects and roll up local dates without double counting",()=>{
  const end = +localDate("2024-02-29");
  const first = +localDate("2024-02-01");
  const days = activityDays([{id:"a",end},{id:"b",end:first}],
    [{end,seconds:600,subject:"ML",complete:true},{end,seconds:300,subject:"ml",complete:true},
     {end:first,seconds:700,subject:"AI",complete:false}],[]);
  const r = totals(days,"2024-02-01","2024-02-29");
  assert.equal(r.done,2);
  assert.equal(r.active,2);
  assert.equal(r.best[0].iso,"2024-02-29");
  assert.deepEqual(r.subjects[0],{subject:"ML",seconds:900,finished:2,rounds:2});
  const month = chartBars(days,ranges("2024-02-01",false,"2024-02-29"),false);
  assert.equal(month.length,29);
  assert.equal(month[28].seconds,900);
  const year = chartBars(days,ranges("2024-02-01",true,"2024-02-29"),true);
  assert.equal(year[1].seconds,1600);
  assert.equal(year[2].future,true);
});

test("completion tags stay fixed after edits and disappear on reopening",()=>{
  const m=new Map();
  const storage={get length(){return m.size;},key:i=>[...m.keys()][i],
    getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
  const row={id:"t",completed:true,tags:["Study"]};
  recordCompletion(storage,"A",row,1000);
  row.tags[0]="Work";
  assert.deepEqual(readCompletions(storage,"A"),[{id:"t",end:1000,tags:["Study"]}]);
  assert.deepEqual(readCompletions(storage,"B"),[]);
  recordCompletion(storage,"A",{...row,completed:false});
  assert.equal(m.size,0);
});
