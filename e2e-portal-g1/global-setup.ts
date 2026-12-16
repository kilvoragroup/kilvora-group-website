import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { A4_DB_CONTAINER, MAIN_DB_CONTAINER, counts, loadFixtures } from "../e2e-portal-a4/support";

/**
 * Preparação dos E2E do G1 (MY KILVORA) — SÓ LEITURA. Instância isolada própria
 * (`E2E_ISOLATED_PROJECT_ID`), com M1–M5 e já preparada por `e2e-portal-a4/prepare.ts`.
 * A instância principal nunca é consultada nem alterada (nem em leitura).
 */
export const G1_EVIDENCE_DIR = join(process.cwd(), "e2e-portal-results", "evidence-g1");

export default async function globalSetup() {
  if (process.env.E2E_PORTAL_RUN !== "1") {
    throw new Error("E2E G1: executar só com autorização expressa (E2E_PORTAL_RUN=1).");
  }
  if (A4_DB_CONTAINER === "supabase_db_kilvora_e2e_a4" || A4_DB_CONTAINER === MAIN_DB_CONTAINER) {
    throw new Error("E2E G1: indicar a instância isolada própria (E2E_ISOLATED_PROJECT_ID).");
  }
  loadFixtures();
  const isolated = counts(A4_DB_CONTAINER);
  // Cada execução usa contas e nomes próprios (runId): dados de execuções anteriores não interferem.
  if (isolated.bootstrap !== 1 || isolated.roles_active < 3) {
    throw new Error("E2E G1: a instância isolada não está no estado preparado.");
  }
  mkdirSync(G1_EVIDENCE_DIR, { recursive: true });
  writeFileSync(
    join(G1_EVIDENCE_DIR, "baseline.json"),
    JSON.stringify({ capturedAt: new Date().toISOString(), isolated }, null, 2),
  );
}
