import test from "node:test";
import assert from "node:assert/strict";
import { completionFor } from "../src/lib/planner/completion.js";

test("chat completion preserves typed durations and spelling", () => {
  assert.equal(completionFor("i have 4", []), " minutes. Help me plan.");
  assert.equal(completionFor("I  have 27 min", []), "utes. Help me plan.");
  assert.equal(completionFor("Plan 1 h", []), "our");
  assert.equal(completionFor("What n", []), "ext?");
});

test("chat completion uses only supplied open missions and stays quiet on unrelated messages", () => {
  const open = [{text:"DBMS"}];
  assert.equal(completionFor("How do I start D", open), "BMS?");
  assert.equal(completionFor("DBM", open), "S — how should I start?");
  assert.equal(completionFor("DBM", []), "");
  for (const draft of ["", "  ", "hmm thanks", "What next?", "Plan my day"]) {
    assert.equal(completionFor(draft, open), "");
  }
  assert.equal(completionFor("DB", [{text:"DB".repeat(250)}]), "");
});
