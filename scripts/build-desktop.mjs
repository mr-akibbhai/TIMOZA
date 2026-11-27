import { build } from "esbuild";
import { mkdir, cp } from "node:fs/promises";
import { createRequire } from "node:module";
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
await cp("apps/web/dist", "apps/desktop/build/renderer", { recursive: true });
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
