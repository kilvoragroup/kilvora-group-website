import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  A4_DB_CONTAINER,
  MAIN_DB_CONTAINER,
  loadFixtures,
  readOnly,
} from "../e2e-portal-a4/support";

/**
 * Preparação dos E2E do G3 (Partner Portal) — SÓ LEITURA. Instância isolada própria com M1–M7,
 * já preparada por `e2e-portal-g3/prepare.ts`. Nunca a instância principal nem a pgTAP (BS-0).
 */
export const G3_EVIDENCE_DIR = join(process.cwd(), "e2e-portal-results", "evidence-g3");

export const G3_STATE_SQL = `
select 'bootstrap', count(*) from private.system_bootstrap union all
select 'pt_partners', count(*) from private.pt_partners union all
select 'pt_agreements', count(*) from private.pt_agreements union all
select 'pt_prospects', count(*) from private.pt_prospects union all
select 'pt_conflicts', count(*) from private.pt_conflicts union all
select 'pt_opportunities', count(*) from private.pt_opportunities union all
select 'pt_proposals', count(*) from private.pt_proposals union all
select 'pt_price_list', count(*) from private.pt_price_list union all
select 'pt_events', count(*) from private.pt_events union all
select 'team_status_changes', count(*) from private.team_status_changes union all
select 'audit_log', count(*) from private.audit_log;`;

export function g3Counts(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const line of readOnly(A4_DB_CONTAINER, G3_STATE_SQL).split(/\r?\n/)) {
    const [key, value] = line.split("=");
    if (key) out[key] = Number(value);
  }
  return out;
}

export default async function globalSetup() {
  if (process.env.E2E_PORTAL_RUN !== "1") {
    throw new Error("E2E G3: executar só com autorização expressa (E2E_PORTAL_RUN=1).");
  }
  if (
    [MAIN_DB_CONTAINER, "supabase_db_kilvora_e2e_a4", "supabase_db_kilvora_e2e_m4"].includes(
      A4_DB_CONTAINER,
    )
  ) {
    throw new Error("E2E G3: indicar a instância isolada própria (E2E_ISOLATED_PROJECT_ID).");
  }
  loadFixtures();
  const isolated = g3Counts();
  if (isolated.bootstrap !== 1) throw new Error("E2E G3: instância isolada sem D13.");
  mkdirSync(G3_EVIDENCE_DIR, { recursive: true });
  writeFileSync(
    join(G3_EVIDENCE_DIR, "baseline.json"),
    JSON.stringify({ capturedAt: new Date().toISOString(), isolated }, null, 2),
  );
}
