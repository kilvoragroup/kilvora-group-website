import { defineConfig, devices } from "@playwright/test";

import { loadFixtures } from "./e2e-portal-a4/support";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

/**
 * E2E REAIS do WC.INT-HCM (DEMO, consola comercial, acompanhamento, avaliação e simulador →
 * proposta) contra uma instância Supabase LOCAL ISOLADA própria com M1–M9 e D13
 * (`E2E_ISOLATED_PROJECT_ID`, `E2E_ISOLATED_API_URL`), com o pessoal comercial preparado por
 * `e2e-portal-g3/prepare.ts`. Cobrem só as lacunas da pgTAP (M9) e da Vitest. Um trabalhador,
 * em série, sem retries. Só com `E2E_PORTAL_RUN=1`.
 */
const fixtures = loadFixtures();

export default defineConfig({
  testDir: "./e2e-portal-wc",
  testMatch: "**/*.spec.ts",
  outputDir: "./e2e-portal-results/output-wc",
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  timeout: 240_000,
  globalSetup: "./e2e-portal-wc/global-setup.ts",
  globalTeardown: "./e2e-portal-wc/global-teardown.ts",
  reporter: [["list"], ["html", { outputFolder: "e2e-portal-results/report-wc", open: "never" }]],
  use: {
    baseURL,
    locale: "pt-AO",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    storageState: undefined,
  },
  projects: [{ name: "portal-wc-chromium", use: { ...devices["Desktop Chrome"] } }],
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
