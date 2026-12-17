"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { clientRoutes } from "@/config/navigation";
import { site } from "@/config/site";
import { partner } from "@/content/partner";
import { partnerB05 } from "@/content/partner-b05";
import { portalClient } from "@/content/portal-client";
import { type LocalizedText, resolve } from "@/content/types";
import { mapPortalError } from "@/domain/portal/errors";
import type { StaffRole } from "@/domain/portal/types";
import { checkStaffAccess, consolePaths } from "@/lib/portal/dal";
import { assertPortalEnabled } from "@/lib/portal/portal-guard";
import type { Failure, Outcome } from "@/services/portal/client-portal";
import {
  assignProspect,
  decideAgreement,
  decidePartner,
  decideProposal,
  publishPrice,
  registerAgreement,
  resolveConflict,
  revokeAgreement,
  setPartnerStatus,
  setTeamActive,
} from "@/services/portal/partner-admin";
import {
  addQuizQuestion,
  addRuleLine,
  approveCommission,
  approveMaterial,
  approveRuleSet,
  calculateCommission,
  completeDemo,
  createMaterial,
  createRuleSet,
  decideMfaRecovery,
  refuseDemo,
  removeRuleLine,
  retireMaterial,
  revokePartnerMfa,
  scheduleDemo,
  upsertDemoEnv,
  voidCommission,
} from "@/services/portal/partner-b05";

import type { PortalFormState } from "../cliente/_lib/portal-form-state";

/**
 * Server Actions da gestão comercial de parceiros (KG-G3) e da activação de equipas (R-G3-01).
 * Ordem: interruptor → DAL (staff `interno` activo com `aal2`; equipas: só ADMIN) → serviço →
 * RPC da M7, que volta a exigir o papel comercial (`admin` ou `commercial_admin`, aal2), aplica a
 * segregação de funções e audita. Sem papel comercial, a base responde PT404 neutro.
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

async function authorise(
  sent: Record<string, string>,
  roles?: readonly StaffRole[],
): Promise<PortalFormState | null> {
  try {
    assertPortalEnabled();
  } catch {
    return errorState({ error: mapPortalError(new TypeError("off")) }, sent);
  }
  const { decision } = await checkStaffAccess(roles);
  if (decision.allowed) return null;
  if (decision.reason === "unauthenticated") redirect(clientRoutes.signIn);
  if (decision.reason === "mfa_required") redirect(consolePaths.mfa);
  return errorState({ error: mapPortalError({ code: "42501" }) }, sent);
}

async function run<T>(
  formData: FormData,
  names: readonly string[],
  service: (sent: Record<string, string>) => Promise<Outcome<T>>,
  success: LocalizedText | ((value: T) => string),
  roles?: readonly StaffRole[],
): Promise<PortalFormState> {
  const sent = values(formData, names);
  const denied = await authorise(sent, roles);
  if (denied) return denied;
  const result = await service(sent);
  if (!result.ok) return errorState(result, sent);
  refresh();
  const message = typeof success === "function" ? success(result.value) : text(success);
  return { status: "success", message };
}

const a = partner.admin;

export async function decidePartnerAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["partnerId", "decision", "reason", "version"], decidePartner, a.decided);
}

export async function setPartnerStatusAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["partnerId", "to", "reason", "version"], setPartnerStatus, (summary) =>
    summary.status === "cessado"
      ? text(a.ceasedSummary)
          .replace("{o}", String(summary.opportunitiesCancelled))
          .replace("{p}", String(summary.prospectsReleased))
          .replace("{c}", String(summary.conflictsVoided))
      : text(a.statusSaved),
  );
}

export async function registerAgreementAction(_p: PortalFormState, formData: FormData) {
  return run(
    formData,
    ["partnerId", "kind", "versionLabel", "reference", "validFrom", "validUntil"],
    registerAgreement,
    a.registered,
  );
}

export async function decideAgreementAction(_p: PortalFormState, formData: FormData) {
  return run(
    formData,
    ["agreementId", "decision", "signatureConfirmed", "reason"],
    decideAgreement,
    a.decided,
  );
}

export async function revokeAgreementAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["agreementId", "reason"], revokeAgreement, a.revoked);
}

export async function resolveConflictAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["conflictId", "decision", "reason"], resolveConflict, a.resolved);
}

export async function assignProspectAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["prospectId", "partnerId", "reason"], assignProspect, a.assigned);
}

export async function decideProposalAction(_p: PortalFormState, formData: FormData) {
  return run(
    formData,
    ["proposalId", "decision", "reason", "version"],
    decideProposal,
    partner.proposal.decided,
  );
}

export async function publishPriceAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["serviceCode", "currency", "unitPrice"], publishPrice, a.published);
}

/** R-G3-01: só ADMIN (DAL) — a RPC volta a exigir admin `aal2`, motivo e ausência de dependências. */
export async function setTeamActiveAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["teamId", "active", "reason"], setTeamActive, partner.teams.saved, [
    "admin",
  ]);
}

// ---------------------------------------------------------------------------------------------
// KG-B05 (PP05–PP07) e R-G3-05. A base exige o papel comercial (ou admin) com aal2, aplica a
// segregação preparação/aprovação e audita. MFA de parceiros e ambientes de demonstração: só ADMIN.
// ---------------------------------------------------------------------------------------------

const b5 = partnerB05.admin;

export async function decideMfaRecoveryAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["id", "decision", "reason"], decideMfaRecovery, b5.mfa.decided, ["admin"]);
}

export async function revokePartnerMfaAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["partnerId", "reason"], revokePartnerMfa, b5.mfa.revoked, ["admin"]);
}

export async function createRuleSetAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["currency", "notes"], createRuleSet, b5.commissions.created);
}

export async function addRuleLineAction(_p: PortalFormState, formData: FormData) {
  return run(
    formData,
    ["id", "product", "serviceCode", "tierMin", "ratePct"],
    addRuleLine,
    b5.commissions.lineAdded,
  );
}

export async function removeRuleLineAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["id"], removeRuleLine, b5.commissions.lineRemoved);
}

export async function approveRuleSetAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["id", "reason"], approveRuleSet, b5.commissions.approved);
}

export async function calculateCommissionAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["id", "version"], calculateCommission, b5.commissions.calculated);
}

export async function approveCommissionAction(_p: PortalFormState, formData: FormData) {
  return run(
    formData,
    ["id", "reason", "version"],
    approveCommission,
    b5.commissions.commissionApproved,
  );
}

export async function voidCommissionAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["id", "reason", "version"], voidCommission, b5.commissions.voided);
}

export async function createMaterialAction(
  _p: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const products = formData.getAll("products").filter((x): x is string => typeof x === "string");
  return run(
    formData,
    ["kind", "title", "summary", "url", "audience", "passPct"],
    (sent) => createMaterial(sent, products),
    b5.library.created,
  );
}

export async function addQuizQuestionAction(_p: PortalFormState, formData: FormData) {
  return run(
    formData,
    ["id", "prompt", "options", "correct"],
    addQuizQuestion,
    b5.library.questionAdded,
  );
}

export async function approveMaterialAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["id", "version"], approveMaterial, b5.library.approved);
}

export async function retireMaterialAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["id", "reason", "version"], retireMaterial, b5.library.retired);
}

export async function upsertDemoEnvAction(_p: PortalFormState, formData: FormData) {
  return run(
    formData,
    ["code", "name", "product", "url", "active"],
    upsertDemoEnv,
    b5.demos.envSaved,
    ["admin"],
  );
}

export async function scheduleDemoAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["id", "envId", "scheduledAt", "version"], scheduleDemo, b5.demos.scheduled);
}

export async function refuseDemoAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["id", "reason", "version"], refuseDemo, b5.demos.refused);
}

export async function completeDemoAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["id", "version"], completeDemo, b5.demos.completed);
}
