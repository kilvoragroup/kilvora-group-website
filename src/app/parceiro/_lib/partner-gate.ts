import "server-only";

import { redirect } from "next/navigation";

import { requireClient } from "@/lib/portal/dal";
import type { Viewer } from "@/domain/portal/types";
import { getPartnerMfaStatus } from "@/services/portal/partner-b05";

import { partnerPaths } from "./paths";

/**
 * Portão R-G3-05 das páginas do Partner Portal: cliente activo (DAL) e, se a conta for um
 * parceiro ACTIVO sem `aal2`, redirecciona para a verificação TOTP. Candidatos e parceiros
 * inactivos seguem (as RPCs devolvem «sem acesso» neutro). A base volta a exigir o `aal2` em
 * todas as RPCs e políticas de parceiro: este portão é só orientação, nunca a única defesa.
 */
export async function requirePartnerSession(): Promise<Viewer> {
  const viewer = await requireClient();
  if (viewer.session.aal === "aal2") return viewer;
  const status = await getPartnerMfaStatus();
  if (status.ok && status.value.entitled && !status.value.aal2) redirect(partnerPaths.mfa);
  return viewer;
}
