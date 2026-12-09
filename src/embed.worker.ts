// Runs the small sentence model (all-MiniLM-L6-v2) off the main thread. Files are bundled in the app.
import { env, pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = "/models/";
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.wasmPaths = new URL("/ort/", self.location.origin).href;
  env.backends.onnx.wasm.numThreads = 1;
}

let model: Promise<FeatureExtractionPipeline> | undefined;
// Typed loosely: the library's overloads are too large for the type checker here.
const make = pipeline as unknown as (task: string, id: string, opts: object) => Promise<FeatureExtractionPipeline>;
const load = () => (model ??= make("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8", device: "wasm" }));

self.onmessage = async (event: MessageEvent<{ id: number; texts: string[] }>) => {
  const { id, texts } = event.data;
  try {
    const extractor = await load();
    const out = await extractor(texts, { pooling: "mean", normalize: true });
    const vectors = new Float32Array(out.data as Float32Array);
    (self as unknown as Worker).postMessage({ id, vectors, dim: out.dims[1] }, [vectors.buffer]);
  } catch (e) {
    (self as unknown as Worker).postMessage({ id, error: String(e) });
  }
};
