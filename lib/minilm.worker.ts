import {
  description,
  model,
  semantic,
  dimensions,
  type DocumentPart,
} from "./semantic";
type Encoder = (
  texts: string[],
  opts: { pooling: "mean"; normalize: boolean },
) => Promise<{ tolist: () => number[][] }>;
async function load() {
  const root = self.location.origin + "/minilm/";
  const { env, pipeline } = await import(
    /* webpackIgnore: true */ root + "transformers.min.mjs"
  );
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = "/minilm/";
  env.useBrowserCache = false;
  env.useWasmCache = false;
  const wasm = env.backends.onnx.wasm;
  wasm.numThreads = 1;
  wasm.proxy = false;
  wasm.wasmPaths = {
    mjs: root + "ort-wasm-simd-threaded.asyncify.mjs",
    wasm: root + "ort-wasm-simd-threaded.asyncify.wasm",
  };
  return (await pipeline("feature-extraction", model, {
    dtype: "q8",
    device: "wasm",
    local_files_only: true,
  })) as Encoder;
}
let extractor: Promise<Encoder> | undefined;
const cache = new Map<string, number[]>();
let queue = Promise.resolve();
self.onmessage = ({
  data,
}: {
  data: { query: string; parts: DocumentPart[]; id: number };
}) => {
  queue = queue
    .then(async () => {
      const start = performance.now();
      let encoded = 0;
      // Persist only a content digest and vectors. Queries never enter persistent storage.
      const docs = data.parts.map(description);
      const active = new Set(docs);
      for (const doc of cache.keys()) {
        if (!active.has(doc)) cache.delete(doc);
      }
      let store: Cache | undefined;
      let url = "";
      if (docs.length <= 500)
        try {
          const digest = await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(JSON.stringify(docs)),
          );
          url =
            self.location.origin +
            "/minilm/catalogue/" +
            Array.from(new Uint8Array(digest)).join("-");
          store = await caches.open("sparegrid-minilm-751bff37-q8-mean-384");
          const saved = await store.match(url);
          if (saved) {
            const vectors = new Float32Array(await saved.arrayBuffer());
            if (vectors.length === docs.length * dimensions)
              docs.forEach((doc, i) => {
                const v = Array.from(
                  vectors.subarray(i * dimensions, (i + 1) * dimensions),
                );
                if (v.every(Number.isFinite) && v.some((n) => n !== 0))
                  cache.set(doc, v);
              });
          }
        } catch {
          store = undefined;
        }
      const scores = new Map<string, number>();
      for (let offset = 0; offset < data.parts.length; offset += 500) {
        const batch = await semantic(
          data.query,
          data.parts.slice(offset, offset + 500),
          async (texts) => {
            const encode = await (extractor ??= load());
            const out = await encode(texts, {
              pooling: "mean",
              normalize: true,
            });
            encoded += texts.length;
            return {
              model,
              data: out
                .tolist()
                .map((embedding, index) => ({ index, embedding })),
            };
          },
          cache,
        );
        if (!batch) throw Error("Inference unavailable");
        for (const [id, score] of batch) scores.set(id, score);
      }
      if (!scores.size) throw Error("No matching catalogue entries");
      if (store && encoded > 1)
        try {
          const vectors = new Float32Array(docs.flatMap((d) => cache.get(d)!));
          await store.put(url, new Response(vectors.buffer));
          for (const old of await store.keys())
            if (old.url !== url) await store.delete(old);
        } catch {
          /* Private browsing and storage quotas must not prevent inference. */
        }
      self.postMessage({
        id: data.id,
        dimensions,
        encoded,
        ms: performance.now() - start,
        results: [...scores]
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .slice(0, 5),
      });
    })
    .catch(() => {
      extractor = undefined;
      self.postMessage({ id: data.id, error: true });
    });
};
