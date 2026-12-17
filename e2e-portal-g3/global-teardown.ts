import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { G3_EVIDENCE_DIR, g3Counts } from "./global-setup";

/** Fim dos E2E do G3 — SÓ LEITURA: diferenças na instância isolada registadas como evidência. */
export default async function globalTeardown() {
  const file = join(G3_EVIDENCE_DIR, "baseline.json");
  if (!existsSync(file)) return;
  const baseline = JSON.parse(readFileSync(file, "utf8")) as { isolated: Record<string, number> };
  const after = g3Counts();
  const isolatedDelta = Object.fromEntries(
    Object.keys(after)
      .map((key) => [key, after[key] - (baseline.isolated[key] ?? 0)] as const)
      .filter(([, value]) => value !== 0),
  );
  const report = { finishedAt: new Date().toISOString(), isolatedDelta };
  writeFileSync(join(G3_EVIDENCE_DIR, "integrity.json"), JSON.stringify(report, null, 2));
  console.log(`[E2E G3] ${JSON.stringify(report)}`);
}
