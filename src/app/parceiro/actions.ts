"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { clientRoutes } from "@/config/navigation";
import { site } from "@/config/site";
import { partner } from "@/content/partner";
import { portalClient } from "@/content/portal-client";
import { type LocalizedText, resolve } from "@/content/types";
import { mapPortalError } from "@/domain/portal/errors";
import { checkClientAccess } from "@/lib/portal/dal";
import { assertPortalEnabled } from "@/lib/portal/portal-guard";
import type { Failure, Outcome } from "@/services/portal/client-portal";
import {
  applyAsPartner,
  cancelProposal,
  createOpportunity,
  createProposal,
  registerProspect,
  setOpportunityStage,
  setProposalLine,
  submitProposal,
} from "@/services/portal/partner";

import type { PortalFormState } from "../cliente/_lib/portal-form-state";
import { opportunityPath, proposalPath } from "./_lib/paths";

/**
 * Server Actions do KILVORA PARTNER PORTAL (KG-G3), lado do parceiro. Ordem obrigatória:
 * 1. interruptor; 2. `checkClientAccess()` na DAL (conta individual activa); 3. serviço → RPC
 * `pt_*` da M7, que resolve o parceiro pela sessão e volta a validar estado, carteira,
 * NDA/contrato e versão. Sucesso só depois da resposta da base; `redirect()` fora de `try`.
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
  if (!decision.allowed || !viewer) {
    return errorState({ error: mapPortalError({ code: "42501" }) }, sent);
  }
  return null;
}

async function run<T>(
  formData: FormData,
  names: readonly string[],
  service: (sent: Record<string, string>) => Promise<Outcome<T>>,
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

export async function applyPartnerAction(_p: PortalFormState, formData: FormData) {
  return run(
    formData,
    ["displayName", "country", "sector", "presentation"],
    applyAsPartner,
    partner.home.applied,
  );
}

/** Registo de prospecto: a mensagem depende do resultado (novo, existente ou conflito). */
export async function registerProspectAction(
  _p: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["companyName", "country", "taxId"]);
  const denied = await authorise(sent);
  if (denied) return denied;
  const result = await registerProspect(sent);
  if (!result.ok) return errorState(result, sent);
  refresh();
  const p = partner.portfolio;
  const message =
    result.value.result === "registado"
      ? p.registered
      : result.value.result === "existente"
        ? p.existing
        : p.conflict;
  return { status: "success", message: text(message) };
}

export async function createOpportunityAction(
  _p: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["prospectId", "product", "title", "estimatedValue"]);
  const denied = await authorise(sent);
  if (denied) return denied;
  const result = await createOpportunity(sent);
  if (!result.ok) return errorState(result, sent);
  redirect(opportunityPath(result.value));
}

export async function setStageAction(_p: PortalFormState, formData: FormData) {
  return run(
    formData,
    ["opportunityId", "to", "reason", "version"],
    setOpportunityStage,
    partner.opportunities.advanced,
  );
}

export async function createProposalAction(
  _p: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["opportunityId"]);
  const denied = await authorise(sent);
  if (denied) return denied;
  const result = await createProposal(sent);
  if (!result.ok) return errorState(result, sent);
  redirect(proposalPath(result.value));
}

export async function setProposalLineAction(_p: PortalFormState, formData: FormData) {
  return run(
    formData,
    ["proposalId", "serviceCode", "quantity", "version"],
    setProposalLine,
    partner.proposal.lineSaved,
  );
}

export async function submitProposalAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["proposalId", "version"], submitProposal, partner.proposal.submitted);
}

export async function cancelProposalAction(_p: PortalFormState, formData: FormData) {
  return run(
    formData,
    ["proposalId", "reason", "version"],
    cancelProposal,
    partner.proposal.cancelled,
  );
}
