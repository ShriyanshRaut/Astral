import wasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import { createEncoder } from "./encoder.js";
import { createMatcher } from "./semantics.js";

async function asset(name) {
  const url = new URL(import.meta.env.BASE_URL + "models/astral-751bff3/" + name, self.location.origin);
  const result = await fetch(url, { mode: "same-origin", credentials: "omit" });
  if (!result.ok) throw new Error("Model unavailable");
  return name.endsWith(".json") ? result.json() : new Uint8Array(await result.arrayBuffer());
}

async function load() {
  const [model, json, config] = await Promise.all([
    asset("model_quantized.onnx"), asset("tokenizer.json"), asset("tokenizer_config.json"),
  ]);
  return createMatcher(await createEncoder(model, json, config, new URL(wasm, self.location.href).href));
}

// Serialize inference and coalesce queued views while the model is loading.
let pending, busy = false, match;
self.onmessage = async ({ data }) => {
  pending = data;
  if (busy) return;
  busy = true;
  try {
    match ??= await load();
    while (pending) {
      const { id, items, goal } = pending;
      pending = null;
      const matches = await match(items, goal);
      if (!pending) self.postMessage({ id, matches });
    }
  } catch {
    self.postMessage({ failed: true });
  } finally {
    busy = false;
  }
};
