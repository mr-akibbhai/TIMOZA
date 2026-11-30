import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { verifyWindowsArtifact } from "./verify-windows-artifact.mjs";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
const kind = process.argv.includes("--portable") ? "Portable" : "Setup";
const artifact = `release/TIMOZA-${kind}-${version}.exe`;
const verification = await verifyWindowsArtifact(artifact);
console.log(JSON.stringify({ artifact, archiveVerified: true, buildFilesMatched: verification.buildFilesMatched, launch: "verified extracted application" }));
const result = spawnSync(
  process.execPath,
  [
    "node_modules/@playwright/test/cli.js",
    "test",
    "--config",
    "playwright.desktop.config.ts",
  ],
  { stdio: "inherit", env: { ...process.env, TIMOZA_PACKAGED: "1", TIMOZA_TEST_EXECUTABLE: verification.executable } },
);
process.exit(result.status ?? 1);
