// Tests SDK initialization with deliberately invalid public test configuration.
// It never creates an account or sends requests to a real Supabase project.
import { mkdtemp, cp, writeFile, mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { spawnSync } from "node:child_process";
const root = resolve(".");
await mkdir(join(root, ".tmp"), { recursive: true });
const target = await mkdtemp(join(root, ".tmp", "timoza-cloud-smoke-"));
const env = {
  ...process.env,
  VITE_SUPABASE_URL: "https://timoza-sdk-validation.invalid",
  VITE_SUPABASE_ANON_KEY: "public-test-key-for-sdk-initialization-only",
};
const built = spawnSync(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "build",
    "--config",
    "apps/web/vite.config.ts",
    "--outDir",
    join(target, "renderer"),
    "--emptyOutDir",
  ],
  { stdio: "inherit", env },
);
if (built.status !== 0) process.exit(built.status ?? 1);
await mkdir(join(target, "app", "build"), { recursive: true });
await cp("apps/desktop/build", join(target, "app", "build"), {
  recursive: true,
});
await cp(join(target, "renderer"), join(target, "app", "build", "renderer"), {
  recursive: true,
});
await writeFile(
  join(target, "app", "package.json"),
  JSON.stringify({
    name: "timoza-sdk-smoke",
    version: "1.0.0",
    main: "build/main.cjs",
  }),
);
const tested = spawnSync(
  process.execPath,
  [
    "node_modules/@playwright/test/cli.js",
    "test",
    "--config",
    "playwright.cloud-smoke.config.ts",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      TIMOZA_CLOUD_SMOKE_APP: join(target, "app"),
      TIMOZA_CLOUD_SMOKE_DATA: join(target, "profile"),
    },
  },
);
process.exit(tested.status ?? 1);
