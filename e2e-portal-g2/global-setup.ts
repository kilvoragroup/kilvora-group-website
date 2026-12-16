import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  A4_DB_CONTAINER,
  MAIN_DB_CONTAINER,
  loadFixtures,
  readOnly,
} from "../e2e-portal-a4/support";

/**
 * Preparação dos E2E do G2 (Service Desk) — SÓ LEITURA. Instância isolada própria com M1–M6,
 * já preparada por `e2e-portal-g2/prepare.ts`. Nunca a instância principal nem a pgTAP (BS-0).
 */
export const G2_EVIDENCE_DIR = join(process.cwd(), "e2e-portal-results", "evidence-g2");

export const G2_STATE_SQL = `
select 'bootstrap', count(*) from private.system_bootstrap union all
select 'sd_tickets', count(*) from private.sd_tickets union all
select 'sd_messages', count(*) from private.sd_messages union all
select 'sd_internal_notes', count(*) from private.sd_internal_notes union all
select 'sd_events', count(*) from private.sd_events union all
select 'sd_notifications', count(*) from private.sd_notifications union all
select 'sd_surveys', count(*) from private.sd_surveys union all
select 'sd_kb_articles', count(*) from private.sd_kb_articles union all
select 'audit_log', count(*) from private.audit_log;`;

export function g2Counts(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const line of readOnly(A4_DB_CONTAINER, G2_STATE_SQL).split(/\r?\n/)) {
    const [key, value] = line.split("=");
    if (key) out[key] = Number(value);
  }
  return out;
}

export default async function globalSetup() {
  if (process.env.E2E_PORTAL_RUN !== "1") {
    throw new Error("E2E G2: executar só com autorização expressa (E2E_PORTAL_RUN=1).");
  }
  if (
    [MAIN_DB_CONTAINER, "supabase_db_kilvora_e2e_a4", "supabase_db_kilvora_e2e_m4"].includes(
      A4_DB_CONTAINER,
    )
  ) {
    throw new Error("E2E G2: indicar a instância isolada própria (E2E_ISOLATED_PROJECT_ID).");
  }
  loadFixtures();
  const isolated = g2Counts();
  if (isolated.bootstrap !== 1) throw new Error("E2E G2: instância isolada sem D13.");
  mkdirSync(G2_EVIDENCE_DIR, { recursive: true });
  writeFileSync(
    join(G2_EVIDENCE_DIR, "baseline.json"),
    JSON.stringify({ capturedAt: new Date().toISOString(), isolated }, null, 2),
  );
}
