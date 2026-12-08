import { defineConfig, devices } from "@playwright/test";

/**
 * Projects:
 *   mock   - default; in-memory mock realm + mock wallet (CI).
 *   gnodev - real local chain (scripts/gnodev.sh) with gnokey signing.
 *            Run with FX_E2E_GNODEV=1 and FX_GNOKEY_* set (see docs/testing.md).
 * Uses the locally installed Chrome (channel "chrome") so no browser
 * download is needed; set PW_CHANNEL to override (e.g. "msedge").
 */
const channel = process.env.PW_CHANNEL ?? "chrome";
const port = 5180;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: { baseURL: `http://127.0.0.1:${port}`, channel, trace: "retain-on-failure" },
  projects: [
    { name: "mock", testIgnore: /gnodev\.spec\.ts/, use: { ...devices["Desktop Chrome"], channel } },
    ...(process.env.FX_E2E_GNODEV ? [{ name: "gnodev", testMatch: /gnodev\.spec\.ts/, use: { ...devices["Desktop Chrome"], channel } }] : []),
  ],
  webServer: {
    command: `pnpm exec vite --port ${port} --strictPort --host 127.0.0.1 --bypass-lock`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      VITE_GNO_CHAIN_ID: "dev",
      VITE_GNO_RPC_URL: "http://127.0.0.1:26657",
      VITE_GNO_PKG_PATH: "gno.land/r/dev/fixtrace",
      VITE_GNO_WEB_URL: "http://127.0.0.1:8888",
    },
  },
});
