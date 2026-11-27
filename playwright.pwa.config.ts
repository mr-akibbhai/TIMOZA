import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/pwa",
  outputDir: "test-results/pwa",
  timeout: 30000,
  workers: 1,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4173", trace: "retain-on-failure" },
  webServer: {
    command:
      "pnpm exec vite preview --config apps/web/vite.config.ts --host 127.0.0.1 --port 4173",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
  },
});
