import test from "node:test";
import assert from "node:assert/strict";
import { linkedProviders } from "../src/lib/account.js";

test("a linked account shows each provider once regardless of sign-in order", () => {
  const account = {
    app_metadata: { provider: "github", providers: ["github", "google"] },
    identities: [{ provider: "google" }, { provider: "github" }],
  };
  assert.deepEqual(linkedProviders(account), ["Google", "GitHub"]);
  assert.deepEqual(linkedProviders({ identities: account.identities }), ["Google", "GitHub"]);
});

test("provider display falls back to metadata and never infers links from email", () => {
  assert.deepEqual(linkedProviders({ app_metadata: { provider: "github" } }), ["GitHub"]);
  assert.deepEqual(linkedProviders({ email: "test@example.com" }), []);
});
