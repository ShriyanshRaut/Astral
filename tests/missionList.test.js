import test from "node:test";
import assert from "node:assert/strict";
import { distinctTags, matchesTag, sortMissions } from "../src/lib/missionList.js";

test("priority and local time sorts preserve ties, default order and the source array", () => {
  const tasks = [
    { priority:"low", dueTime:"" }, { priority:"critical", dueTime:"11:00" },
    { priority:"medium", dueTime:"00:00" }, { priority:"critical", dueTime:"11:00" },
  ];
  const original = [...tasks];
  const ids = order => sortMissions(tasks, order).map(task => original.indexOf(task));
  assert.deepEqual(ids("priority"), [1,3,2,0]);
  assert.deepEqual(ids("time"), [2,1,3,0]);
  assert.deepEqual(ids("newest"), [0,1,2,3]);
});

test("category filters match existing mixed-case tags without rewriting the stored values", () => {
  const tags = [" Work ", "work", "FOCUS", "", "Focus "];
  assert.deepEqual(distinctTags(tags), ["Work", "FOCUS"]);
  assert.ok(matchesTag({tags}, "fOcUs"));
  assert.ok(matchesTag({tags:[]}, null));
  assert.equal(matchesTag({tags}, "home"), false);
  assert.equal(tags.length, 5);
});
