import test from "node:test";
import assert from "node:assert/strict";
import { earlierMissions, carryOver } from "../src/lib/carryOver.js";

const today = "2026-12-28";
const task = {id:"a", date:"2026-12-27", dueTime:"10:15", completed:false};
const other = {...task,id:"b",dueTime:""};

test("only valid, earlier, unfinished tasks are offered, including the last occurrence only", () => {
  const series = {...task,id:"s",repeat:"daily"};
  const child = {...other,repeatParent:"s",repeat:"daily"};
  const tasks = [task, {...task,completed:true}, {...task,trashedAt:today}, {...task,date:""},
    {...task,date:today}, {...task,date:"2027-01-01"}, series, child];
  assert.deepEqual(earlierMissions(tasks,today),[task,child]);
  assert.deepEqual(earlierMissions([series,{...child,date:today}],today),[]);
  assert.deepEqual(earlierMissions([series,{...child,trashedAt:today}],today),[]);
});

test("carry-over moves chosen originals once with their due times, never on an empty selection",async t=>{
  const move = t.mock.fn(async()=>true);
  await carryOver([task,other],today,[],move);
  assert.equal(move.mock.callCount(),0);
  assert.deepEqual(await carryOver([task,other],today,["a","a"],move),[]);
  assert.equal(move.mock.callCount(),1);
  assert.deepEqual(move.mock.calls[0].arguments,[task,today,"10:15"]);
});

test("a conflicting move stops the batch and leaves unconfirmed IDs for review",async t=>{
  const move=t.mock.fn(async row=>row.id!=="b");
  const pending=await carryOver([task,other,{...other,id:"c"}],today,["a","b","c"],move);
  assert.deepEqual(pending,["b","c"]);
  assert.equal(move.mock.callCount(),2);
});

import { countByDay, dayProgress, weekSummary } from "../src/lib/productivity.js";
test("two completed out of four stays 50% after partial and full carry, return and completion",()=>{
  const date="2026-12-29";
  const rows=[1,2,3,4].map(id=>({id,date,completed:id<=2}));
  const moved=new Set();
  const progress=()=>dayProgress(countByDay(rows,moved).get(date)).percent;
  assert.equal(progress(),50);
  for(const row of rows.slice(2)){
    moved.add(date+":"+row.id);
    row.date="2026-12-30";
    assert.equal(progress(),50);
  }
  assert.equal(weekSummary(countByDay(rows,moved),date).total,4);
  rows[2].date=date;
  assert.equal(progress(),50);
  rows[3].completed=true;
  assert.equal(progress(),50);
});
