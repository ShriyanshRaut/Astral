import test from "node:test";
import assert from "node:assert/strict";
import { checkChannelAccess } from "../supabase/staging/channelCheck.js";

for (const [status, message, expected] of [
  ["CHANNEL_ERROR", "You do not have permissions to read from this topic", "passed"],
  ["CHANNEL_ERROR", "Unauthorized", "passed"],
  ["SUBSCRIBED", "", "failed"],
  ["TIMED_OUT", "", "unknown"],
  ["CHANNEL_ERROR", "network error", "unknown"],
]) {
  test("staging channel check: " + (message || status), async () => {
    const removed = [];
    const client = {
      auth: { getUser: async () => ({data: {user: {id: "owner"}}}) },
      channel(topic, options) {
        assert.equal(options.config.private, true);
        return {
          topic, on() { return this; },
          subscribe(cb) {
            if (topic === "astral:tasks:owner") cb("SUBSCRIBED");
            else cb(status, new Error(message));
          },
        };
      },
      removeChannel(c) { removed.push(c.topic); },
    };
    assert.equal(await checkChannelAccess(client), expected);
    assert.equal(removed[0], "astral:tasks:owner");
    assert.match(removed[1], /^astral:tasks:[a-f0-9-]{36}$/);
  });
}
