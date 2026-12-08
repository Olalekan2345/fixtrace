import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": r("./src"),
      "@fixtrace/shared": r("../../packages/shared/src/index.ts"),
      "@fixtrace/ai": r("../../apps/ai/src/index.ts"),
      "@fixtrace/gateway": r("../../apps/gateway/src/browser.ts"),
    },
  },
  server: { port: 5173, host: true },
  preview: { port: 4173 },
});
