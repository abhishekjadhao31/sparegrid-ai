import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";
const config = [
  ...next,
  ...ts,
  { ignores: ["public/ocr/**","public/minilm/**", "test-results/**", "playwright-report/**"] },
];
export default config;
