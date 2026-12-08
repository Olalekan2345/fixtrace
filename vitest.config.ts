import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@fixtrace/shared": r("./packages/shared/src/index.ts"),
      "@fixtrace/ai": r("./apps/ai/src/index.ts"),
      "@fixtrace/gateway": r("./apps/gateway/src/browser.ts"),
      "@": r("./apps/web/src"),
    },
  },
  test: {
    include: ["packages/**/*.test.ts", "apps/**/*.test.ts"],
    exclude: ["**/node_modules/**", "**/dist/**"],
    environment: "node",
  },
});
