import { defineConfig, loadEnv } from "vite";
import { assertPublicClientKey } from "../../packages/sync/src/public-config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";
export default defineConfig(({ mode }) => {
  const env = loadEnv(
    mode,
    fileURLToPath(new URL("../..", import.meta.url)),
    "VITE_",
  );
  assertPublicClientKey(env.VITE_SUPABASE_ANON_KEY ?? "");
  return {
    root: fileURLToPath(new URL(".", import.meta.url)),
    envDir: fileURLToPath(new URL("../..", import.meta.url)),
    base: "./",
    plugins: [
      react(),
      tailwindcss(),
      {
        name: "dev-csp",
        transformIndexHtml(html, ctx) {
          return ctx.server
            ? html.replace(
                /<meta http-equiv="Content-Security-Policy"[^>]*\/>/,
                "",
              )
            : html;
        },
      },
    ],
    resolve: {
      alias: Object.fromEntries(
        [
          "core",
          "types",
          "database",
          "sync",
          "ui",
          "notifications",
          "utils",
        ].map((n) => [
          `@timoza/${n}`,
          fileURLToPath(
            new URL(`../../packages/${n}/src/index.ts`, import.meta.url),
          ),
        ]),
      ),
    },
    build: {
      outDir: "dist",
      emptyOutDir: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("node_modules")) {
              if (id.includes("@supabase")) return "cloud";
              if (id.includes("temporal")) return "time";
              if (id.includes("/zod")) return "validation";
              if (id.includes("/dexie")) return "storage";
              if (
                id.includes("/react-dom") ||
                id.includes("/react@") ||
                id.includes("/scheduler")
              )
                return "react";
            }
          },
        },
      },
    },
    server: { port: 5173, strictPort: true },
  };
});
