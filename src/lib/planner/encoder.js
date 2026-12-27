import { Tokenizer } from "@huggingface/tokenizers";
import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";

// MiniLM returns a vector per token. Mean-pool only real tokens and normalize
// so a dot product gives cosine similarity between two short descriptions.
export async function createEncoder(model, json, config, wasmUrl) {
  env.wasm.numThreads = 1;
  if (wasmUrl) env.wasm.wasmPaths = { wasm: wasmUrl };
  const tokenizer = new Tokenizer(json, config);
  const session = await InferenceSession.create(model, { executionProviders: ["wasm"] });
  return async texts => {
    const result = [];
    for (let start = 0; start < texts.length; start += 8) {
      const rows = texts.slice(start, start + 8).map(text => {
        const { ids } = tokenizer.encode(text.slice(0, 384));
        return ids.length <= 64 ? ids : [...ids.slice(0, 63), ids.at(-1)];
      });
      const width = Math.max(...rows.map(row => row.length));
      const shape = [rows.length, width];
      const tokens = new BigInt64Array(rows.length * width);
      const mask = new BigInt64Array(tokens.length);
      rows.forEach((row, i) => {
        tokens.set(row.map(BigInt), i * width);
        mask.fill(1n, i * width, i * width + row.length);
      });
      const { last_hidden_state: output } = await session.run({
        input_ids: new Tensor("int64", tokens, shape),
        attention_mask: new Tensor("int64", mask, shape),
        token_type_ids: new Tensor("int64", new BigInt64Array(tokens.length), shape),
      });
      const size = output.dims[2];
      const values = output.data;
      rows.forEach((row, i) => {
        const vector = new Float32Array(size);
        const base = i * width * size;
        for (let j = 0; j < row.length * size; j++) vector[j % size] += values[base + j];
        const norm = Math.hypot(...vector);
        if (!norm || !Number.isFinite(norm)) throw new Error("Invalid embedding");
        result.push(vector.map(x => x / norm));
      });
      output.dispose();
    }
    return result;
  };
}
