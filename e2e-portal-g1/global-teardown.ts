import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { A4_DB_CONTAINER, counts } from "../e2e-portal-a4/support";

import { G1_EVIDENCE_DIR } from "./global-setup";

/** Fim dos E2E do G1 — SÓ LEITURA na instância isolada: diferenças registadas como evidência. */
export default async function globalTeardown() {
  const file = join(G1_EVIDENCE_DIR, "baseline.json");
  if (!existsSync(file)) return;
  const baseline = JSON.parse(readFileSync(file, "utf8")) as { isolated: Record<string, number> };
  const after = counts(A4_DB_CONTAINER);
  const isolatedDelta = Object.fromEntries(
    Object.keys(after)
      .map((key) => [key, after[key] - (baseline.isolated[key] ?? 0)] as const)
      .filter(([, value]) => value !== 0),
  );
  const report = { finishedAt: new Date().toISOString(), isolatedDelta };
  writeFileSync(join(G1_EVIDENCE_DIR, "integrity.json"), JSON.stringify(report, null, 2));
  console.log(`[E2E G1] ${JSON.stringify(report)}`);
}
