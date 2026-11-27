import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  resolve: {
    alias: Object.fromEntries(
      ["core", "types", "database", "sync", "ui", "notifications", "utils"].map(
        (n) => [
          `@timoza/${n}`,
          fileURLToPath(
            new URL(`./packages/${n}/src/index.ts`, import.meta.url),
          ),
        ],
      ),
    ),
  },
  test: {
    include: [
      "tests/unit/**/*.test.ts",
      "tests/integration/**/*.test.ts",
      "tests/unit/**/*.test.tsx",
    ],
    environment: "node",
    coverage: { reporter: ["text", "html"] },
  },
});
