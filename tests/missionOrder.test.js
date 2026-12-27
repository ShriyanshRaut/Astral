import test from "node:test";
import assert from "node:assert/strict";
import { moveMission, sortMissions } from "../src/lib/missionList.js";

const day = ["a","b","c","d"].map(id => ({id}));
test("drag up and down and ignore unchanged or stale drops", () => {
  assert.deepEqual(moveMission(day,day,"a","c",true), {ids:["b","c","a","d"],to:2});
  assert.deepEqual(moveMission(day,day,"d","b",false), {ids:["a","d","b","c"],to:1});
  assert.equal(moveMission(day,day,"a","b",false),null);
  assert.equal(moveMission(day,day,"b","b",true),null);
  assert.equal(moveMission(day,day,"missing","b",true),null);
});
test("hidden missions keep their slots and new missions appear first", () => {
  const {ids} = moveMission(day,[day[0],day[2]],"c","a",false);
  assert.deepEqual(ids,["c","b","a","d"]);
  const updated = [{id:"new"}, ...day.slice(0,3)];
  assert.deepEqual(sortMissions(updated,"manual",ids).map(t=>t.id),["new","c","b","a"]);
  assert.deepEqual(sortMissions(updated,"newest",ids).map(t=>t.id),["new","a","b","c"]);
});
