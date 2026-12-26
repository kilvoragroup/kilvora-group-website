import "server-only";

import { checkClientAccess, checkStaffAccess } from "@/lib/portal/dal";
import { assertPortalEnabled } from "@/lib/portal/portal-guard";
import { adminMedia, listClientMedia } from "@/services/web/premium";
import { isPublishedPublicMedia } from "@/services/web/public-content";

/**
 * WEB-PREMIUM-04.R1 — Autorização dos vídeos próprios da Academia, reutilizando as protecções
 * existentes (sem papéis nem permissões novos):
 * - gestão (importar, pré-visualizar rascunhos): staff interno activo com `aal2` E papel
 *   comercial confirmado pela RPC `web_admin_media` (`pt_require_commercial`: admin ou
 *   commercial_admin); qualquer outro perfil é recusado pela base;
 * - leitura: registo publicado e público (sem cache) → qualquer visitante; publicado para
 *   clientes → cliente MY KILVORA autorizado pela RPC `web_client_media`; rascunhos, retirados e
 *   ficheiros sem registo → só a gestão.
 */

function portalOn(): boolean {
  try {
    assertPortalEnabled();
    return true;
  } catch {
    return false;
  }
}

export type ManageDecision = "allowed" | "unauthenticated" | "forbidden";

export async function academyManageDecision(): Promise<ManageDecision> {
  if (!portalOn()) return "forbidden";
  const { decision } = await checkStaffAccess();
  if (!decision.allowed)
    return decision.reason === "unauthenticated" ? "unauthenticated" : "forbidden";
  const media = await adminMedia();
  return media.ok ? "allowed" : "forbidden";
}

export async function canReadAcademyVideo(url: string): Promise<"public" | "private" | false> {
  if (await isPublishedPublicMedia(url)) return "public";
  if (!portalOn()) return false;
  const staff = await checkStaffAccess();
  if (staff.decision.allowed) {
    const media = await adminMedia();
    return media.ok ? "private" : false;
  }
  const client = await checkClientAccess();
  if (client.decision.allowed) {
    const media = await listClientMedia(null);
    return media.ok && media.value.some((item) => item.url === url) ? "private" : false;
  }
  return false;
}
