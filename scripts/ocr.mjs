import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public/ocr", { recursive: true });
for (const path of [
  "tesseract.js/dist/worker.min.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
]) {
  copyFileSync("node_modules/" + path, "public/ocr/" + path.split("/").pop());
}
