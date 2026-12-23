"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { isHcmPricingPublic } from "@/config/commercial";
import { clientRoutes } from "@/config/navigation";
import { site } from "@/config/site";
import { commercialHcm } from "@/content/commercial-hcm";
import { portalClient } from "@/content/portal-client";
import { type LocalizedText, resolve } from "@/content/types";
import { SIMULATION_PARAMS } from "@/domain/portal/commercial-hcm";
import { mapPortalError } from "@/domain/portal/errors";
import { checkClientAccess } from "@/lib/portal/dal";
import { assertPortalEnabled } from "@/lib/portal/portal-guard";
import { getActiveOrganization } from "@/services/portal/active-organization";
import type { Failure } from "@/services/portal/client-portal";
import { requestDemo, requestProposal, submitFeedback } from "@/services/portal/commercial-hcm";

import type { PortalFormState } from "./_lib/portal-form-state";
import { ticketPath } from "./_lib/paths";

/**
 * Server Actions da integração comercial HCM no MY KILVORA (WC.INT-HCM). Ordem obrigatória:
 * interruptor → cliente verificado na DAL → organização activa resolvida no servidor → serviço →
 * RPC `wc_*` da M9 (que revalida associação, visibilidade e limites). Sucesso só depois da
 * resposta da base; `redirect()` fora de `try/catch`. Nenhum total vem do navegador.
 */

const text = (value: LocalizedText) => resolve(value, site.locale);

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
  if (!decision.allowed || !viewer)
    return errorState({ error: mapPortalError({ code: "42501" }) }, sent);
  return null;
}

async function activeAccount(sent: Record<string, string>): Promise<string | PortalFormState> {
  const denied = await authorise(sent);
  if (denied) return denied;
  const context = await getActiveOrganization();
  if (!context.ok) return errorState(context, sent);
  if (!context.value.active) return errorState({ error: mapPortalError({ code: "42501" }) }, sent);
  return context.value.active.id;
}

export async function requestDemoAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["country", "employees", "period", "preferredFrom", "message"]);
  const account = await activeAccount(sent);
  if (typeof account !== "string") return account;
  const result = await requestDemo(account, sent);
  if (!result.ok) return errorState(result, sent);
  redirect(`${ticketPath(result.value.ticketId)}?aviso=demo`);
}

export async function requestProposalAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["message", ...SIMULATION_PARAMS]);
  // Preçário oculto (Production sem autorização comercial): sem propostas com valores.
  if (!isHcmPricingPublic()) return errorState({ error: mapPortalError({ code: "42501" }) }, sent);
  const account = await activeAccount(sent);
  if (typeof account !== "string") return account;
  const result = await requestProposal(account, sent);
  if (!result.ok) return errorState(result, sent);
  redirect(`${ticketPath(result.value.ticketId)}?aviso=proposta`);
}

export async function submitCommercialFeedbackAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["ticketId", "kind", "product", "demo", "service", "comment"]);
  const denied = await authorise(sent);
  if (denied) return denied;
  const result = await submitFeedback(sent, sent.kind === "demo");
  if (!result.ok) return errorState(result, sent);
  refresh();
  return { status: "success", message: text(commercialHcm.feedback.sent) };
}
