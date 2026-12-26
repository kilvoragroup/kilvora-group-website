import { containerFromMime, MAX_ACADEMY_VIDEO_BYTES } from "@/domain/web/media-upload";
import { academyManageDecision } from "@/lib/media-store/academy-access";
import {
  ImportError,
  importAcademyVideo,
  localAcademyStore,
} from "@/lib/media-store/academy-local";

/**
 * WEB-PREMIUM-04.R1 — Importação de um vídeo próprio da Academia (corpo binário do ficheiro).
 *
 * Fora do `proxy` (que retém corpos de pedidos `/interno/*` em memória até 10 MB). Ordem:
 * armazenamento local aprovado (senão 503, nunca sucesso simulado) → mesma origem → gestor de
 * conteúdos com `aal2` e papel comercial → tipo declarado → tamanho → recipiente real validado.
 * O servidor atribui o identificador e o caminho; o registo só nasce ao guardar o rascunho.
 */

const json = (status: number, body: Record<string, string>) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request): Promise<Response> {
  const store = localAcademyStore();
  if (!store) return json(503, { error: "storage_unavailable" });

  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (!origin || origin !== new URL(request.url).origin || (site && site !== "same-origin"))
    return json(403, { error: "forbidden" });

  const decision = await academyManageDecision();
  if (decision === "unauthenticated") return json(401, { error: "unauthenticated" });
  if (decision !== "allowed") return json(403, { error: "forbidden" });

  const container = containerFromMime(request.headers.get("content-type"));
  if (!container) return json(415, { error: "invalid_type" });
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_ACADEMY_VIDEO_BYTES) return json(413, { error: "too_large" });
  if (!request.body) return json(400, { error: "empty" });

  try {
    const url = await importAcademyVideo(store, request.body, container);
    return json(201, { url });
  } catch (error) {
    if (error instanceof ImportError) {
      if (error.reason === "too_large") return json(413, { error: "too_large" });
      return json(422, { error: error.reason });
    }
    return json(500, { error: "import_failed" });
  }
}
