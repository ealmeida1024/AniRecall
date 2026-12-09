// Puts the on-device search model and the ONNX runtime files into public/ (git-ignored).
// Runs before dev and build; does nothing when the files are already there.
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const MODEL = "Xenova/all-MiniLM-L6-v2";
const REV = "main";
const files = ["config.json", "tokenizer.json", "tokenizer_config.json", "onnx/model_quantized.onnx"];
const modelDir = path.join(root, "public", "models", MODEL);
const ortDir = path.join(root, "public", "ort");

async function main() {
  for (const f of files) {
    const out = path.join(modelDir, f);
    if (fs.existsSync(out) && fs.statSync(out).size > 0) continue;
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const url = `https://huggingface.co/${MODEL}/resolve/${REV}/${f}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`);
    fs.writeFileSync(out, Buffer.from(await res.arrayBuffer()));
    console.log("model:", f);
  }
  fs.mkdirSync(ortDir, { recursive: true });
  const dist = path.join(root, "node_modules", "onnxruntime-web", "dist");
  for (const f of ["ort-wasm-simd-threaded.jsep.mjs", "ort-wasm-simd-threaded.jsep.wasm"]) {
    const out = path.join(ortDir, f);
    if (!fs.existsSync(out)) fs.copyFileSync(path.join(dist, f), out);
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
