import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/cloud-smoke",
  outputDir: "test-results/cloud-smoke",
  timeout: 30000,
  workers: 1,
  reporter: "list",
});
