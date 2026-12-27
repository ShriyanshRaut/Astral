import { test } from "node:test";
import assert from "node:assert/strict";
import { shortcutAction, missionPage, pageSize } from "../src/lib/desktop.js";

test("dashboard shortcuts respect typing, composition and browser commands", () => {
  assert.equal(shortcutAction({key:"?", shiftKey:true}), "guide");
  assert.equal(shortcutAction({key:"n"}), "compose");
  assert.equal(shortcutAction({key:"/"}), "search");
  for (const flag of ["defaultPrevented","isComposing","repeat","ctrlKey","metaKey","altKey","shiftKey"]) {
    assert.equal(shortcutAction({key:"n", [flag]:true}), null);
  }
  assert.equal(shortcutAction({key:"/", target:{closest:()=>true}}), null);
});

test("paging keeps every sorted mission once and clamps after filtering or removal", () => {
  const missions = Array.from({length:2*pageSize+1}, (_,i)=>({id:i}));
  const pages = [1,2,3].map(n=>missionPage(missions,n));
  assert.deepEqual(pages.flatMap(p=>p.items),missions);
  assert.equal(pages[2].items.length,1);
  assert.equal(missionPage(missions.slice(0,-1),3).page,2);
  assert.equal(missionPage(missions,0).page,1);
  assert.deepEqual(missionPage([],3),{page:1,pages:1,items:[]});
});
