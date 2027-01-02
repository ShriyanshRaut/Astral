import test from "node:test";
import assert from "node:assert/strict";
import {createClient} from "@supabase/supabase-js";
import {connect,validSlot,mergeHistory,completionHistory} from "../src/lib/workspace.js";

test("focus merges device history without duplicating sessions or restoring cleared entries",()=>{
  const a={end:10,mission:"a"},b={end:20,mission:"b"},c={end:30,mission:"c"};
  assert.deepEqual(mergeHistory({history:[a,b]},{history:[b,c],cleared:15}),{history:[c,b],cleared:15});
  assert.equal(validSlot("preferences",{dailyGoal:1,weekdayGoals:{},forgivingStreak:true,volume:99}),false);
  assert.equal(validSlot("order:2027-01-02",["a","b"]),true);
  assert.equal(validSlot("order:2027-01-02",[{}]),false);
  assert.equal(validSlot("focus",{history:[{}],cleared:0}),false);
});

test("completion snapshots replace local duplicates and exclude carry markers",()=>{
  assert.deepEqual(completionHistory([{id:"a",end:1}],[
    {task_id:"a",recorded_at:"2027-01-02T12:00Z",tags:["Study"],source_day:""},
    {task_id:"b",source_day:"2027-01-01"}]),
    [{id:"a",end:Date.parse("2027-01-02T12:00Z"),tags:["Study"]}]);
});

test("stale devices cannot overwrite newer mission order",async()=>{
  let row, writes=0;
  const client=createClient("https://fixture.invalid","test",{auth:{persistSession:false,autoRefreshToken:false},
    global:{fetch:async(url,opts)=>{
      const u=new URL(url);
      if (opts.method==="GET") {
        assert.equal(u.searchParams.get("user_id"),"eq.owner");
        const data=row && u.pathname.endsWith("astral_workspace")?[row]:[];
        return Response.json(data,{headers:{"content-range":"*/"+data.length}});
      }
      const body=JSON.parse(opts.body);
      if(row) assert.equal(u.searchParams.get("revision"),"eq."+row.revision);
      row={...row,...body}; writes++;
      return Response.json({revision:row.revision});
    }}});
  let last;
  const one=connect(client,"owner",()=>{}),two=connect(client,"owner",s=>last=s);
  await one.sync();await two.sync();
  const slot="order:2027-01-02";
  one.save(slot,["a","b"]);
  await new Promise(r=>setTimeout(r,30));
  two.save(slot,["b","a"]);
  await new Promise(r=>setTimeout(r,30));
  assert.equal(writes,1);
  assert.match(last.status,/Changed elsewhere/);
  assert.deepEqual(last.values[slot],["a","b"]);
  one.save(slot,["b","a"]);
  await new Promise(r=>setTimeout(r,30));
  await two.sync();
  assert.deepEqual(last.values[slot],["b","a"]);
  one.close();two.close();
});
