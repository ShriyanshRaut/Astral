import { Buffer } from "node:buffer";

// Configuration sanity check only. Supabase validates credentials at sign-in.
export function checkReleaseConfig(env) {
  const ref = env.ASTRAL_PRODUCTION_REF;
  if (!/^[a-z0-9]{20}$/.test(ref ?? "")) {
    throw Error("Set ASTRAL_PRODUCTION_REF from the production project dashboard.");
  }
  if (env.VITE_SUPABASE_URL !== `https://${ref}.supabase.co`) {
    throw Error("VITE_SUPABASE_URL must match the production project origin.");
  }
  const key = env.VITE_SUPABASE_ANON_KEY ?? "";
  if (!/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key)) {
    let claims;
    if (/^[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) {
      try {
        claims = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString());
      } catch { /* Report only the setting name. */ }
    }
    if (claims?.role !== "anon" || claims.ref !== ref) {
      throw Error("Use the production publishable key or legacy anon key in VITE_SUPABASE_ANON_KEY.");
    }
  }
  if (!["true", "false", undefined].includes(env.VITE_ASTRAL_REALTIME)) {
    throw Error("VITE_ASTRAL_REALTIME must be true or false when set.");
  }
}

// Public project identifier verified independently against the Seoul dashboard.
// Keep the client key in the hosting environment. Explicit flags win on rollback.
export function vercelProductionConfig(env) {
  return {
    ...env,
    ASTRAL_PRODUCTION_REF: env.ASTRAL_PRODUCTION_REF ?? "biefxnbldfzyyzpefpbb",
    VITE_ASTRAL_REALTIME: env.VITE_ASTRAL_REALTIME ?? "true",
  };
}
