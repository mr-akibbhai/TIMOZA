import { spawnSync } from "node:child_process";
const result = spawnSync(
  process.execPath,
  [
    "node_modules/@playwright/test/cli.js",
    "test",
    "--config",
    "playwright.desktop.config.ts",
  ],
  { stdio: "inherit", env: { ...process.env, TIMOZA_PACKAGED: "1" } },
);
process.exit(result.status ?? 1);
