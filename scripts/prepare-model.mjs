import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import process from "node:process";

const revision = "751bff37182d3f1213fa05d7196b954e230abad9";
const source = "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/" + revision + "/";
const folder = new URL("../public/models/astral-751bff3/", import.meta.url);
const files = {
  "tokenizer.json": "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0",
  "tokenizer_config.json": "9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3",
  "onnx/model_quantized.onnx": "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1",
};
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

async function prepare(path, expected) {
  const file = new URL(path.split("/").pop(), folder);
  const existing = await readFile(file).catch(error => {
    if (error.code !== "ENOENT") throw error;
  });
  if (existing && digest(existing) === expected) return;
  if (existing) throw new Error("Model checksum mismatch for " + path);
  if (process.env.ASTRAL_SKIP_MODEL_DOWNLOAD === "1") return;
  console.log("Preparing MiniLM", path);
  const response = await fetch(source + path, { signal: AbortSignal.timeout(90000) });
  if (!response.ok) throw new Error("Model download failed with HTTP " + response.status);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (digest(bytes) !== expected) throw new Error("Model checksum mismatch for " + path);
  const temp = new URL(file.href + "." + process.pid + ".tmp");
  await writeFile(temp, bytes);
  await rename(temp, file);
}

await mkdir(folder, { recursive: true });
try {
  for (const [path, expected] of Object.entries(files)) await prepare(path, expected);
} catch (error) {
  if (!process.argv.includes("--optional") || error.message.includes("checksum")) throw error;
  console.warn("MiniLM unavailable. Astral will use basic ranking.", error.message);
}
