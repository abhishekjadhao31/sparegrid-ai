import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:3100";
export default defineConfig({
  workers: 1,
  testMatch: "**/*.spec.ts",
  use: { baseURL, channel: "chromium" },
  webServer: [
    { command: "node tests/auth-service.mjs", url: "http://127.0.0.1:3101" },
    {
      command: "npm run start -- -H 127.0.0.1 -p 3100",
      url: baseURL,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3101",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local-test-only",
      },
    },
  ],
  projects: [
    { name: "desktop" },
    { name: "mobile", use: { viewport: { width: 375, height: 812 } } },
    {
      name: "marketplace",
      testMatch: "**/marketplace.flow.ts",
      use: { viewport: { width: 1440, height: 1000 } },
    },
  ],
});
