import { build } from "esbuild";
import { mkdir, cp, lstat, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { relative } from "node:path";
const require = createRequire(import.meta.url);
await mkdir("apps/desktop/build", { recursive: true });
await build({
  entryPoints: ["apps/desktop/src/main.ts"],
  outfile: "apps/desktop/build/main.cjs",
  bundle: true,
  platform: "node",
  target: "node22",
  format: "cjs",
  external: ["electron", "sql.js"],
  tsconfig: "tsconfig.json",
});
await build({
  entryPoints: ["apps/desktop/src/preload.ts"],
  outfile: "apps/desktop/build/preload.cjs",
  bundle: true,
  platform: "node",
  target: "node22",
  format: "cjs",
  external: ["electron"],
  tsconfig: "tsconfig.json",
});
const repository = fileURLToPath(new URL("../", import.meta.url));
const renderer = fileURLToPath(new URL("../apps/desktop/build/renderer", import.meta.url));
if (relative(repository, renderer).replaceAll("\\", "/") !== "apps/desktop/build/renderer")
  throw Error("Refusing to clean outside the generated desktop renderer");
const priorRenderer = await lstat(renderer).catch((e) => {
  if (e.code !== "ENOENT") throw e;
});
if (priorRenderer?.isSymbolicLink()) throw Error("Generated renderer must not be a link");
await rm(renderer, { recursive: true, force: true });
await cp("apps/web/dist", renderer, { recursive: true });
await cp(
  require.resolve("sql.js/dist/sql-wasm.js"),
  "apps/desktop/build/sql-wasm.cjs",
);
await cp(
  require.resolve("sql.js/dist/sql-wasm.wasm"),
  "apps/desktop/build/sql-wasm.wasm",
);
console.log(
  "Electron main, restricted preload, SQLite WASM and shared renderer built.",
);
