import test from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { checkReleaseConfig } from "../scripts/release-config.mjs";

const ref = "a".repeat(20);
const config = {
  ASTRAL_PRODUCTION_REF:ref,
  VITE_SUPABASE_URL:`https://${ref}.supabase.co`,
  VITE_SUPABASE_ANON_KEY:"sb_publishable_"+"x".repeat(32),
};
function legacy(role, project=ref) {
  return "header."+Buffer.from(JSON.stringify({role,ref:project})).toString("base64url")+".signature";
}

test("release settings accept public key formats and optional realtime", () => {
  checkReleaseConfig(config);
  checkReleaseConfig({...config,VITE_SUPABASE_ANON_KEY:legacy("anon"),VITE_ASTRAL_REALTIME:"true"});
});

test("release refuses other origins, missing settings and privileged keys without logging their values", () => {
  for (const name of Object.keys(config)) {
    assert.throws(()=>checkReleaseConfig({...config,[name]:undefined}),new RegExp(name));
  }
  for (const key of ["sb_secret_example",legacy("service_role"),legacy("anon","staging"),"bad.payload.key"]) {
    assert.throws(()=>checkReleaseConfig({...config,VITE_SUPABASE_ANON_KEY:key}),
      err=>err.message.includes("VITE_SUPABASE_ANON_KEY") && !err.message.includes(key));
  }
  assert.throws(()=>checkReleaseConfig({...config,VITE_SUPABASE_URL:"https://staging.supabase.co"}),/URL/);
  assert.throws(()=>checkReleaseConfig({...config,VITE_ASTRAL_REALTIME:"yes"}),/REALTIME/);
});
