import test from "node:test";
import assert from "node:assert/strict";
import { trainPriorityModel, rankPriorities } from "../src/lib/priorityModel.js";

const now = new Date("2026-12-25T23:30:15");
function task(id, text, extra = {}) {
  return { id, text, date:"2026-12-25", dueTime:"", priority:"medium", tags:[], ...extra };
}

test("cold start recognizes similar titles and abstains on unfamiliar missions", () => {
  const predict = trainPriorityModel([]);
  assert.equal(predict(task(1,"Submit the assignment for maths")).priority, "high");
  assert.equal(predict(task(2,"Organize my screenshots")).priority, "low");
  assert.equal(predict(task(3,"Restore production outage")).priority, "critical");
  assert.equal(predict(task(4,"Miscellaneous")), null);
  assert.equal(predict(task(5,"Check the server CPU")), null);
});

test("completed examples use tags and title, scoped to one model, with no stored feedback", () => {
  const history = task(1,"Revise thermodynamics", {priority:"high", completed:true, tags:["GATE"]});
  const query = task(2,"REVISE calculus", {tags:["gate"]});
  const predict = trainPriorityModel([history]);
  assert.equal(predict(query).priority, "high");
  assert.equal(trainPriorityModel([])(query), null);
  assert.equal(trainPriorityModel([{...history,completed:false}])(query), null);
  const other = trainPriorityModel([{...history,priority:"low"}]);
  assert.equal(other(query).priority, "low");
  assert.equal(predict(query).priority, "high");
  assert.equal(trainPriorityModel([history,{...history,priority:"low"}])(query),null);
});

test("personal examples outweigh starters, including non-English titles", () => {
  const training = [
    task(1,"Submit assignment",{completed:true,priority:"low"}),
    task(2,"अभ्यास करा",{completed:true,priority:"high"}),
  ];
  const predict = trainPriorityModel(training);
  assert.equal(predict(task(3,"Submit assignment")).priority, "low");
  assert.equal(predict(task(4,"अभ्यास करा")).priority, "high");
});

test("due times across midnight outrank later reminders and exclude completed items", () => {
  const visible = Object.freeze([
    task(1,"Done",{completed:true, priority:"critical"}),
    task(2,"Read",{date:"2026-12-26",dueTime:"00:31"}),
    task(3,"Pack",{date:"2026-12-26",dueTime:"00:30:00",priority:"low"}),
    task(4,"Call",{dueTime:"23:30"}),
    task(5,"Leave",{dueTime:"23:29"}),
    task(6,"Protected",{priority:"critical"}),
  ].map(item => Object.freeze(item)));
  const { ordered, suggestions } = rankPriorities(visible,trainPriorityModel([]),now);
  assert.deepEqual(ordered.map(t => t.id),[6,5,4,3,2,1]);
  assert.equal(suggestions.has(1),false);
  assert.equal(suggestions.get(3).priority,"high");
  assert.equal(suggestions.get(2).priority,"medium");
  assert.equal(suggestions.get(4).reason,"Due now");
  assert.equal(suggestions.get(5).reason,"Past due");
  assert.equal(suggestions.get(6).rank,1);
});

test("explicit priorities survive predictions and equal scores preserve current ordering", () => {
  const visible = [task(1,"Submit assignment",{priority:"low"}), task(2,"Sort photos",{priority:"high"}),
    task(3,"Watch movie",{priority:"high"}), task(4,"No deadline",{dueTime:"25:00"})];
  const result = rankPriorities(visible,trainPriorityModel([]),now);
  assert.deepEqual(result.ordered.map(t => t.id), [2,3,4,1]);
  assert.equal(result.suggestions.get(1).priority,"low");
  assert.equal(result.suggestions.get(4).priority,"medium");
});
