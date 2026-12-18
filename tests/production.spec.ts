import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { request } from "node:http";
import { createServer } from "node:https";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("production assets and public routes", async ({ request }) => {
  for (const [path, mime] of [
    ["/icon.svg", "image/svg+xml"],
    ["/minilm/transformers.min.mjs", "javascript"],
    ["/minilm/ort-wasm-simd-threaded.asyncify.mjs", "javascript"],
    ["/minilm/ort-wasm-simd-threaded.asyncify.wasm", "application/wasm"],
    ["/minilm/Xenova/all-MiniLM-L6-v2/onnx/model_quantized.onnx", ""],
    ["/ocr/worker.min.js", "javascript"],
    ["/ocr/tesseract-core-lstm.wasm.js", "javascript"],
    ["/ocr/eng.traineddata.gz", ""],
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["content-type"] ?? "", path).toContain(mime);
    expect((await response.body()).length, path).toBeGreaterThan(100);
    await response.dispose();
  }
  for (const path of [
    "/",
    "/login",
    "/register",
    "/demo/factory",
    "/demo/supplier",
  ]) {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain("SpareGrid AI");
  }
  expect((await request.get("/missing-sparegrid-page")).status()).toBe(404);
});

test("TLS proxy preserves secure sign-up, logout and password sign-in", async ({
  browser,
  baseURL,
}) => {
  const dir = mkdtempSync(join(tmpdir(), "sg-tls-"));
  const key = join(dir, "key.pem"),
    cert = join(dir, "cert.pem");
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  const host = "sparegrid.localhost:3143";
  const origin = "https://" + host;
  const server = createServer();
  try {
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-days",
        "1",
        "-subj",
        "/CN=sparegrid.localhost",
        "-keyout",
        key,
        "-out",
        cert,
      ],
      { stdio: "ignore" },
    );
    server.setSecureContext({
      key: readFileSync(key),
      cert: readFileSync(cert),
    });
    server.on("request", (req, res) => {
      const upstream = request(
        baseURL!,
        {
          path: req.url,
          method: req.method,
          headers: {
            ...req.headers,
            host,
            "x-forwarded-host": host,
            "x-forwarded-proto": "https",
          },
        },
        (response) => {
          res.writeHead(response.statusCode!, response.headers);
          response.pipe(res);
        },
      );
      upstream.on("error", () => res.destroy());
      req.pipe(upstream);
    });
    await new Promise<void>((resolve, reject) =>
      server.once("error", reject).listen(3143, "127.0.0.1", resolve),
    );
    const email = crypto.randomUUID() + "@example.test";
    const credentials = async () => {
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill("demo-only-password");
    };
    const session = async () =>
      (await context.cookies(origin)).filter(
        (c) => c.name.includes("-auth-token") && !c.name.includes("verifier"),
      );
    await page.goto(origin + "/register");
    await page.getByLabel("Your name").fill("Test Operator");
    await credentials();
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(origin + "/onboarding");
    expect((await session()).length).toBeGreaterThan(0);
    expect(
      (await session()).every((c) => c.secure && c.sameSite === "Lax"),
    ).toBe(true);
    await page.reload();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(origin + "/login");
    expect(await session()).toHaveLength(0);
    await page.goto(origin + "/factory");
    await expect(page).toHaveURL(/\/login/);
    await credentials();
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(origin + "/onboarding");
    expect((await session())[0].secure).toBe(true);
  } finally {
    await context.close();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
