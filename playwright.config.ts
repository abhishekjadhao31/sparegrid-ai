import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:3100";
export default defineConfig({
  testMatch: "**/*.spec.ts",
  use: { baseURL, channel: "chromium" },
  webServer: { command: "npm run start -- -H 127.0.0.1 -p 3100", url: baseURL },
  projects: [
    { name: "desktop" },
    { name: "mobile", use: { viewport: { width: 375, height: 812 } } },
  ],
});
