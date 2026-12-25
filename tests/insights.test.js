import test from "node:test";
import assert from "node:assert/strict";
import { productivityInsights, weekSummary } from "../src/lib/productivity.js";

function insights(entries, today = "2027-01-01") {
  const counts = new Map(entries.map(([date,done,total]) => [date,{done,total}]));
  return productivityInsights(counts, weekSummary(counts,"2027-01-01"), today);
}

test("matches elapsed weekdays across years and keeps future work in the workload view", () => {
  const result = insights([["2026-12-21",1,4],["2026-12-26",10,10],
    ["2026-12-28",1,1],["2027-01-01",1,3],["2027-01-02",0,6]]);
  assert.equal(result.elapsed,5);
  assert.deepEqual(result.periods.map(p => p.rate),[null,null,25,50]);
  assert.equal(result.change,25);
  assert.equal(result.peak,6);
  assert.equal(result.busiest[0].iso,"2027-01-02");
});

test("distinguishes zero completion from missing data and keeps ties", () => {
  const result = insights([["2026-12-28",0,2],["2026-12-29",0,2]]);
  assert.equal(result.periods.at(-1).rate,0);
  assert.equal(result.change,null);
  assert.deepEqual(result.busiest.map(d => d.iso),["2026-12-28","2026-12-29"]);
  assert.deepEqual(insights([]).busiest,[]);
});

test("future weeks show workload only and completed weeks include Sunday", () => {
  const rows = [["2027-01-03",1,1],["2026-12-27",1,2]];
  assert.deepEqual(insights(rows,"2026-12-27").periods,[]);
  const past = insights(rows,"2027-01-04");
  assert.equal(past.elapsed,7);
  assert.equal(past.change,50);
  assert.equal(past.peak,0);
});
