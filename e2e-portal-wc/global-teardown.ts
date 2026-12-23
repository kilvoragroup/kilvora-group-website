import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { WC_EVIDENCE_DIR, wcCounts } from "./global-setup";

/** Fim dos E2E do WC.INT-HCM — SÓ LEITURA: diferenças na instância isolada registadas como evidência. */
export default async function globalTeardown() {
  const file = join(WC_EVIDENCE_DIR, "baseline.json");
  if (!existsSync(file)) return;
  const baseline = JSON.parse(readFileSync(file, "utf8")) as { isolated: Record<string, number> };
  const after = wcCounts();
  const isolatedDelta = Object.fromEntries(
    Object.keys(after)
      .map((key) => [key, after[key] - (baseline.isolated[key] ?? 0)] as const)
      .filter(([, value]) => value !== 0),
  );
  const report = { finishedAt: new Date().toISOString(), isolatedDelta };
  writeFileSync(join(WC_EVIDENCE_DIR, "integrity.json"), JSON.stringify(report, null, 2));
  console.log(`[E2E WC] ${JSON.stringify(report)}`);
}
