"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { clientRoutes } from "@/config/navigation";
import { site } from "@/config/site";
import { myKilvoraAdmin } from "@/content/my-kilvora";
import { portalClient } from "@/content/portal-client";
import { type LocalizedText, resolve } from "@/content/types";
import { mapPortalError } from "@/domain/portal/errors";
import { checkStaffAccess, consolePaths } from "@/lib/portal/dal";
import { assertPortalEnabled } from "@/lib/portal/portal-guard";
import type { Failure, Outcome } from "@/services/portal/client-portal";
import {
  createTeam,
  decideCapacityRequest,
  grantRoleAssignment,
  registerDocument,
  revokeRoleAssignment,
  setTeamMember,
  upsertSubscription,
  withdrawDocument,
} from "@/services/portal/my-kilvora-admin";

import type { PortalFormState } from "../cliente/_lib/portal-form-state";

/**
 * Server Actions da administração MY KILVORA (KG-G1). Ordem, como na A5: interruptor → DAL
 * (só ADMIN com `aal2`) → serviço → RPC da M5 (que volta a exigir admin `aal2` e audita).
 */

const locale = site.locale;
const text = (value: LocalizedText) => resolve(value, locale);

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

async function authoriseAdmin(sent: Record<string, string>): Promise<PortalFormState | null> {
  try {
    assertPortalEnabled();
  } catch {
    return errorState({ error: mapPortalError(new TypeError("off")) }, sent);
  }
  const { decision } = await checkStaffAccess(["admin"]);
  if (decision.allowed) return null;
  if (decision.reason === "unauthenticated") redirect(clientRoutes.signIn);
  if (decision.reason === "mfa_required") redirect(consolePaths.mfa);
  return errorState({ error: mapPortalError({ code: "42501" }) }, sent);
}

async function run<T>(
  formData: FormData,
  names: readonly string[],
  service: (sent: Record<string, string>) => Promise<Outcome<T>>,
  success: LocalizedText,
): Promise<PortalFormState> {
  const sent = values(formData, names);
  const denied = await authoriseAdmin(sent);
  if (denied) return denied;
  const result = await service(sent);
  if (!result.ok) return errorState(result, sent);
  refresh();
  return { status: "success", message: text(success) };
}

const tm = myKilvoraAdmin.teams;
const og = myKilvoraAdmin.organizations;

export async function createTeamAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["code", "name", "product"], createTeam, tm.created);
}

export async function setTeamMemberAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["teamId", "userId", "change"], setTeamMember, tm.membershipSaved);
}

export async function grantRoleAssignmentAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["userId", "roleCode", "teamId", "reason"], grantRoleAssignment, tm.granted);
}

export async function revokeRoleAssignmentAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["assignmentId", "reason"], revokeRoleAssignment, tm.revoked);
}

export async function upsertSubscriptionAction(_p: PortalFormState, formData: FormData) {
  return run(
    formData,
    ["accountId", "serviceCode", "plan", "licensesTotal", "licensesUsed", "status"],
    upsertSubscription,
    og.subscriptionSaved,
  );
}

export async function decideCapacityAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["requestId", "decision", "note"], decideCapacityRequest, og.decided);
}

export async function registerDocumentAction(_p: PortalFormState, formData: FormData) {
  return run(
    formData,
    ["accountId", "title", "category", "visibility"],
    registerDocument,
    og.registered,
  );
}

export async function withdrawDocumentAction(_p: PortalFormState, formData: FormData) {
  return run(formData, ["documentId"], withdrawDocument, og.withdrawn);
}
