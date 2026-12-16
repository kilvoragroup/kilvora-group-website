import { defineConfig, devices } from "@playwright/test";

import { loadFixtures } from "./e2e-portal-a4/support";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

/**
 * E2E REAIS do MY KILVORA (G1 + G1.R) contra uma instância Supabase LOCAL ISOLADA própria com
 * M1–M5 (`E2E_ISOLATED_PROJECT_ID`, `E2E_ISOLATED_API_URL`), preparada por
 * `e2e-portal-a4/prepare.ts`. Cobrem só as lacunas da pgTAP e da Vitest: as jornadas na
 * interface. A instância principal não é usada. Um trabalhador, em série, sem retries.
 * Só com `E2E_PORTAL_RUN=1`.
 */
const fixtures = loadFixtures();

export default defineConfig({
  testDir: "./e2e-portal-g1",
  testMatch: "**/*.spec.ts",
  outputDir: "./e2e-portal-results/output-g1",
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  timeout: 240_000,
  globalSetup: "./e2e-portal-g1/global-setup.ts",
  globalTeardown: "./e2e-portal-g1/global-teardown.ts",
  reporter: [["list"], ["html", { outputFolder: "e2e-portal-results/report-g1", open: "never" }]],
  use: {
    baseURL,
    locale: "pt-AO",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    storageState: undefined,
  },
  projects: [{ name: "portal-g1-chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run build && npx next start --port ${PORT}`,
    url: baseURL,
    timeout: 300_000,
    reuseExistingServer: false,
    env: {
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_PORTAL_ENABLED: "true",
      NEXT_PUBLIC_SITE_URL: baseURL,
      NEXT_PUBLIC_SUPABASE_URL: fixtures.apiUrl,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: fixtures.publishableKey,
      VERCEL_ENV: "",
    },
  },
});
