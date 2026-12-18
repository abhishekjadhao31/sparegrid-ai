// Static assets only. The application never fetches a model during a server request.
import { readFile, writeFile, mkdir, copyFile, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
const revision = "751bff37182d3f1213fa05d7196b954e230abad9";
const model = "Xenova/all-MiniLM-L6-v2";
const root = "public/minilm";
const files = {
  "config.json":
    "7135149f7cffa1a573466c6e4d8423ed73b62fd2332c575bf738a0d033f70df7",
  "tokenizer.json":
    "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0",
  "tokenizer_config.json":
    "9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3",
  "onnx/model_quantized.onnx":
    "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1",
};
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
async function prepare() {
  await mkdir(join(root, model, "onnx"), { recursive: true });
  await copyFile(
    "node_modules/@huggingface/transformers/dist/transformers.min.js",
    join(root, "transformers.min.mjs"),
  );
  for (const ext of ["wasm", "mjs"]) {
    const name = "ort-wasm-simd-threaded.asyncify." + ext;
    await copyFile(
      join("node_modules/onnxruntime-web/dist", name),
      join(root, name),
    );
  }
  await Promise.all(
    Object.entries(files).map(async ([name, sha]) => {
      const target = join(root, model, name);
      if (hash(await readFile(target).catch(() => Buffer.alloc(0))) !== sha) {
        // Never serve an invalid cached file if the replacement download fails.
        await rm(target, { force: true });
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            const res = await fetch(
              `https://huggingface.co/${model}/resolve/${revision}/${name}`,
              { signal: AbortSignal.timeout(120000) },
            );
            if (!res.ok) throw Error("HTTP " + res.status);
            const bytes = Buffer.from(await res.arrayBuffer());
            if (hash(bytes) !== sha) throw Error("Checksum mismatch");
            await writeFile(target, bytes);
            break;
          } catch (error) {
            if (attempt === 3)
              throw Error(name + " unavailable", { cause: error });
            await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
          }
        }
      }
    }),
  );
  console.log("Verified MiniLM model and staged browser runtime");
}
try {
  await prepare();
} catch (error) {
  console.warn(error.message, error.cause?.message ?? "");
  console.warn("MiniLM assets unavailable. Lexical search remains enabled.");
  if (!process.argv.includes("--optional")) process.exitCode = 1;
}
