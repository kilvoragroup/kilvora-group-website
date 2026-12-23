import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  A4_DB_CONTAINER,
  MAIN_DB_CONTAINER,
  loadFixtures,
  readOnly,
} from "../e2e-portal-a4/support";

/**
 * Preparação dos E2E do WC.INT-HCM — SÓ LEITURA. Instância isolada própria com M1–M9 e D13,
 * com o pessoal comercial criado por `e2e-portal-g3/prepare.ts`. Nunca a instância principal
 * nem a pgTAP (BS-0).
 */
export const WC_EVIDENCE_DIR = join(process.cwd(), "e2e-portal-results", "evidence-wc");

export const WC_STATE_SQL = `
select 'bootstrap', count(*) from private.system_bootstrap union all
select 'wc_demos', count(*) from private.wc_demos union all
select 'wc_simulations', count(*) from private.wc_simulations union all
select 'wc_feedback', count(*) from private.wc_feedback union all
select 'wc_events', count(*) from private.wc_events union all
select 'tickets', count(*) from public.tickets union all
select 'audit_log', count(*) from private.audit_log;`;

export function wcCounts(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const line of readOnly(A4_DB_CONTAINER, WC_STATE_SQL).split(/\r?\n/)) {
    const [key, value] = line.split("=");
    if (key) out[key] = Number(value);
  }
  return out;
}

export default async function globalSetup() {
  if (process.env.E2E_PORTAL_RUN !== "1") {
    throw new Error("E2E WC: executar só com autorização expressa (E2E_PORTAL_RUN=1).");
  }
  if (
    [MAIN_DB_CONTAINER, "supabase_db_kilvora_e2e_a4", "supabase_db_kilvora_e2e_m4"].includes(
      A4_DB_CONTAINER,
    )
  ) {
    throw new Error("E2E WC: indicar a instância isolada própria (E2E_ISOLATED_PROJECT_ID).");
  }
  loadFixtures();
  const isolated = wcCounts();
  if (isolated.bootstrap !== 1) throw new Error("E2E WC: instância isolada sem D13.");
  if (Number.isNaN(isolated.wc_demos)) throw new Error("E2E WC: instância sem M9.");
  mkdirSync(WC_EVIDENCE_DIR, { recursive: true });
  writeFileSync(
    join(WC_EVIDENCE_DIR, "baseline.json"),
    JSON.stringify({ capturedAt: new Date().toISOString(), isolated }, null, 2),
  );
}
