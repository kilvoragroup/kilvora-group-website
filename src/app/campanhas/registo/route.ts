import { createHash } from "node:crypto";

import { isSameOrigin, parseTracking, WindowLimiter } from "@/domain/web/tracking";
import { trackCampaign } from "@/services/web/public-content";

/**
 * Registo anónimo de impressões e cliques de campanhas (C9-W, DP-WEB-18). Responde sempre 204
 * (não revela se contou). Validação no servidor, só a mesma origem, limite por cliente em memória
 * (chave = hash não persistido) e, na base, limites por minuto/dia e cliques ≤ impressões.
 * Sem cookies, sem IP guardado, sem rastreadores externos.
 */
const limiter = new WindowLimiter(30, 60_000);
const empty = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const headers = request.headers;
  if (!isSameOrigin(headers.get("origin"), headers.get("host"))) return empty();
  const parsed = parseTracking((await request.text()).slice(0, 201));
  if (!parsed) return empty();
  const client = createHash("sha256")
    .update(`${headers.get("x-forwarded-for") ?? ""}|${headers.get("user-agent") ?? ""}`)
    .digest("base64url");
  if (!limiter.allow(client)) return empty();
  await trackCampaign(parsed.id, parsed.kind);
  return empty();
}
