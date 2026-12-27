import test from "node:test";
import assert from "node:assert/strict";
import { missionFields,exportMissions,previewImport } from "../src/lib/missionTools.js";
const draft={text:"Practice",date:"2026-12-28",dueTime:"16:00",priority:"high",tags:["ML"],notes:"Lecture 2",
  checklist:[{text:"Read",done:false}],repeat:"weekly",completed:false};

test("invalid fields cannot be submitted",()=>{
  for(const bad of [{text:" "},{repeat:"sometimes"},{checklist:[{text:"",done:true}]},{date:"2026-02-29"},{notes:"a".repeat(4001)}]) {
    assert.equal(missionFields({...draft,...bad},true),null);
  }
  assert.deepEqual(missionFields(draft,false),{text:"Practice",date:"2026-12-28",priority:"high",tags:["ML"],due_time:"16:00"});
});

test("export excludes account details and Trash, import previews duplicates",()=>{
  const json=exportMissions([{...draft,user_id:"private",id:"private",dueTime:"16:00:00"},{...draft,trashedAt:"yesterday",text:"deleted"},draft]);
  assert.doesNotMatch(json,/private|deleted/);
  assert.deepEqual(previewImport(json,[]),{additions:[draft],skipped:1});
  assert.deepEqual(previewImport(json,[draft]),{additions:[],skipped:2});
  assert.throws(()=>previewImport(json.replace("weekly","invalid"),[]));
  assert.throws(()=>previewImport("{}",[]));
});
