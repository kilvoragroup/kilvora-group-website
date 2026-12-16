import { defineConfig, devices } from "@playwright/test";

/**
 * E2E ALOJADO consolidado (G1.H): Preview da branch `homologacao` + Supabase de homologação.
 * Sem servidor local. O segredo de bypass da protecção do Preview é acrescentado só aos pedidos
 * para o Preview (ver `e2e-portal-hosted/support.ts`), nunca ao Supabase nem a terceiros.
 * Um trabalhador, em série, sem retries. Só com `E2E_PORTAL_RUN=1`.
 */
export default defineConfig({
  testDir: "./e2e-portal-hosted",
  testMatch: "**/*.spec.ts",
  outputDir: "./e2e-portal-results/output-hosted",
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 20_000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: "e2e-portal-results/report-hosted", open: "never" }],
  ],
  use: {
    locale: "pt-AO",
    trace: "off",
    screenshot: "only-on-failure",
    storageState: undefined,
  },
  projects: [{ name: "hosted-chromium", use: { ...devices["Desktop Chrome"] } }],
});
