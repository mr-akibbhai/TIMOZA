import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/desktop",
  outputDir:
    process.env.TIMOZA_PACKAGED === "1"
      ? "test-results/packaged"
      : "test-results/desktop",
  timeout: 45000,
  workers: 1,
  reporter: "list",
  use: { trace: "retain-on-failure" },
});
