"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { clientRoutes } from "@/config/navigation";
import { site } from "@/config/site";
import { portalClient } from "@/content/portal-client";
import { support } from "@/content/support";
import { type LocalizedText, resolve } from "@/content/types";
import { mapPortalError } from "@/domain/portal/errors";
import { checkClientAccess } from "@/lib/portal/dal";
import { assertPortalEnabled } from "@/lib/portal/portal-guard";
import { getActiveOrganization } from "@/services/portal/active-organization";
import type { Failure, Outcome } from "@/services/portal/client-portal";
import {
  cancelSupport,
  confirmSupport,
  createSupportTicket,
  markSupportNotificationsRead,
  rateSupport,
  reopenSupport,
  replySupport,
} from "@/services/portal/support";

import { supportTicketPath } from "./_lib/paths";
import type { PortalFormState } from "./_lib/portal-form-state";

/**
 * Server Actions do portal de suporte do cliente (KG-G2). Ordem obrigatória, como na A3/G1:
 * 1. interruptor; 2. `checkClientAccess()` na DAL; 3. (abertura) organização activa resolvida no
 * servidor; 4. serviço → RPC `sd_*` da M6, que volta a validar associação, regra G1.R e estado.
 * Sucesso só depois da resposta da base; `redirect()` fora de `try/catch`.
 */

const text = (value: LocalizedText) => resolve(value, site.locale);
const c = support.client;

function values(formData: FormData, names: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of names) {
    const value = formData.get(name);
    out[name] = typeof value === "string" ? value : "";
  }
  return out;
}

function errorState(failure: Failure, sent: Record<string, string>): PortalFormState {
  const fieldErrors: Record<string, string> = {};
  for (const [name, key] of Object.entries(failure.issues ?? {})) {
    if (key) fieldErrors[name] = text(portalClient.fields[key]);
  }
  return { status: "error", message: text(failure.error.message), fieldErrors, values: sent };
}

async function authorise(sent: Record<string, string>): Promise<PortalFormState | null> {
  try {
    assertPortalEnabled();
  } catch {
    return errorState({ error: mapPortalError(new TypeError("unavailable")) }, sent);
  }
  const { viewer, decision } = await checkClientAccess();
  if (!decision.allowed && decision.reason === "unauthenticated") redirect(clientRoutes.signIn);
  if (!decision.allowed || !viewer) {
    return errorState({ error: mapPortalError({ code: "42501" }) }, sent);
  }
  return null;
}

async function run(
  formData: FormData,
  names: readonly string[],
  service: (sent: Record<string, string>) => Promise<Outcome<unknown>>,
  success: LocalizedText,
): Promise<PortalFormState> {
  const sent = values(formData, names);
  const denied = await authorise(sent);
  if (denied) return denied;
  const result = await service(sent);
  if (!result.ok) return errorState(result, sent);
  refresh();
  return { status: "success", message: text(success) };
}

/** Abertura na organização ACTIVA (resolvida no servidor); nunca a partir do formulário. */
export async function createSupportTicketAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, [
    "serviceCode",
    "kind",
    "category",
    "subject",
    "description",
    "impact",
    "urgency",
    "idempotencyKey",
  ]);
  const denied = await authorise(sent);
  if (denied) return denied;
  const context = await getActiveOrganization();
  if (!context.ok) return errorState(context, sent);
  if (!context.value.active) return errorState({ error: mapPortalError({ code: "42501" }) }, sent);
  const result = await createSupportTicket(context.value.active.id, sent);
  if (!result.ok) return errorState(result, sent);
  redirect(supportTicketPath(result.value.id));
}

export async function replySupportAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["ticketId", "body"], replySupport, c.replied);
}

export async function cancelSupportAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["ticketId", "reason"], cancelSupport, c.cancelled);
}

export async function confirmSupportAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["ticketId"], confirmSupport, c.confirmed);
}

export async function reopenSupportAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["ticketId", "reason"], reopenSupport, c.reopened);
}

export async function rateSupportAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["ticketId", "rating", "comment"], rateSupport, c.rated);
}

export async function markSupportReadAction(_p: PortalFormState, formData: FormData) {
  return run(formData, [], markSupportNotificationsRead, support.common.markedRead);
}
