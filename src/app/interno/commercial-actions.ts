"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { clientRoutes } from "@/config/navigation";
import { site } from "@/config/site";
import { commercialHcm } from "@/content/commercial-hcm";
import { portalClient } from "@/content/portal-client";
import { type LocalizedText, resolve } from "@/content/types";
import { mapPortalError } from "@/domain/portal/errors";
import { checkStaffAccess, consolePaths } from "@/lib/portal/dal";
import { assertPortalEnabled } from "@/lib/portal/portal-guard";
import type { Failure } from "@/services/portal/client-portal";
import { setCommercialDemo } from "@/services/portal/commercial-hcm";

import type { PortalFormState } from "../cliente/_lib/portal-form-state";

/**
 * Server Action da consola comercial HCM (WC.INT-HCM). Ordem: interruptor → DAL (staff interno
 * activo com aal2) → serviço → `wc_admin_set_demo` (M9), que exige admin ou commercial_admin com
 * aal2, bloqueia a linha, verifica a versão optimista e a transição, e audita. Sem papel
 * comercial, a base responde PT404 neutro.
 */

const text = (value: LocalizedText) => resolve(value, site.locale);

const FIELDS = [
  "ticketId",
  "from",
  "country",
  "to",
  "reason",
  "scheduledAt",
  "note",
  "version",
] as const;

function errorState(failure: Failure, sent: Record<string, string>): PortalFormState {
  const fieldErrors: Record<string, string> = {};
  for (const [name, key] of Object.entries(failure.issues ?? {})) {
    if (key) fieldErrors[name] = text(portalClient.fields[key]);
  }
  return { status: "error", message: text(failure.error.message), fieldErrors, values: sent };
}

export async function setCommercialDemoAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent: Record<string, string> = {};
  for (const name of FIELDS) {
    const value = formData.get(name);
    sent[name] = typeof value === "string" ? value : "";
  }
  try {
    assertPortalEnabled();
  } catch {
    return errorState({ error: mapPortalError(new TypeError("off")) }, sent);
  }
  const { decision } = await checkStaffAccess();
  if (!decision.allowed) {
    if (decision.reason === "unauthenticated") redirect(clientRoutes.signIn);
    if (decision.reason === "mfa_required") redirect(consolePaths.mfa);
    return errorState({ error: mapPortalError({ code: "42501" }) }, sent);
  }
  const result = await setCommercialDemo(sent);
  if (!result.ok) return errorState(result, sent);
  refresh();
  return { status: "success", message: text(commercialHcm.console.applied) };
}
