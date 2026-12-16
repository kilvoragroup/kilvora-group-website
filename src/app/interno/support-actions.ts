"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { clientRoutes } from "@/config/navigation";
import { site } from "@/config/site";
import { portalClient } from "@/content/portal-client";
import { support } from "@/content/support";
import { type LocalizedText, resolve } from "@/content/types";
import { mapPortalError } from "@/domain/portal/errors";
import { checkStaffAccess, consolePaths } from "@/lib/portal/dal";
import { assertPortalEnabled } from "@/lib/portal/portal-guard";
import type { Failure, Outcome } from "@/services/portal/client-portal";
import { markSupportNotificationsRead } from "@/services/portal/support";
import {
  addHoliday,
  addInternalNote,
  agentReply,
  archiveKbArticle,
  assignTicket,
  changeWorkStatus,
  closeTicket,
  escalateTicket,
  linkIncident,
  publishSlaPolicy,
  removeHoliday,
  resolveTicket,
  reviewKbArticle,
  runSlaScan,
  saveKbArticle,
  setAccountSupport,
  staffCancel,
  staffReopen,
  submitKbArticle,
  triageTicket,
  upsertSupportService,
} from "@/services/portal/support-agent";

import type { PortalFormState } from "../cliente/_lib/portal-form-state";

/**
 * Server Actions do Agent Workspace (KG-G2). Ordem: interruptor → DAL (pessoal interno com
 * `aal2`; sem MFA → verificação TOTP) → serviço → RPC `sd_*` da M6, que volta a exigir papel de
 * suporte activo, equipa, nível N1–N4 e versão optimista, e audita. Sucesso só após a base.
 */

const text = (value: LocalizedText) => resolve(value, site.locale);
const a = support.agent;
const kb = support.kb;
const cfg = support.config;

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

async function authoriseStaff(sent: Record<string, string>): Promise<PortalFormState | null> {
  try {
    assertPortalEnabled();
  } catch {
    return errorState({ error: mapPortalError(new TypeError("off")) }, sent);
  }
  const { decision } = await checkStaffAccess();
  if (decision.allowed) return null;
  if (decision.reason === "unauthenticated") redirect(clientRoutes.signIn);
  if (decision.reason === "mfa_required") redirect(consolePaths.mfa);
  return errorState({ error: mapPortalError({ code: "42501" }) }, sent);
}

async function run(
  formData: FormData,
  names: readonly string[],
  service: (sent: Record<string, string>) => Promise<Outcome<unknown>>,
  success: LocalizedText,
): Promise<PortalFormState> {
  const sent = values(formData, names);
  const denied = await authoriseStaff(sent);
  if (denied) return denied;
  const result = await service(sent);
  if (!result.ok) return errorState(result, sent);
  refresh();
  return { status: "success", message: text(success) };
}

const POLICY_FIELDS = ["P1", "P2", "P3", "P4"].flatMap((p) => [
  `${p}_fr_amount`,
  `${p}_fr_unit`,
  `${p}_res_amount`,
  `${p}_res_unit`,
]);

// Pedido
export async function triageAction(_p: PortalFormState, f: FormData) {
  return run(
    f,
    ["ticketId", "impact", "urgency", "priority", "reason", "version"],
    triageTicket,
    a.triaged,
  );
}
export async function assignAction(_p: PortalFormState, f: FormData) {
  return run(
    f,
    ["ticketId", "teamId", "assigneeId", "reason", "version"],
    assignTicket,
    a.assigned,
  );
}
export async function workStatusAction(_p: PortalFormState, f: FormData) {
  return run(f, ["ticketId", "to", "reason", "version"], changeWorkStatus, a.statusSaved);
}
export async function resolveAction(_p: PortalFormState, f: FormData) {
  return run(f, ["ticketId", "solution", "version"], resolveTicket, a.resolved);
}
export async function closeAction(_p: PortalFormState, f: FormData) {
  return run(f, ["ticketId", "version"], closeTicket, a.closed);
}
export async function escalateAction(_p: PortalFormState, f: FormData) {
  return run(f, ["ticketId", "level", "reason", "version"], escalateTicket, a.escalated);
}
export async function agentReplyAction(_p: PortalFormState, f: FormData) {
  return run(f, ["ticketId", "body"], agentReply, a.replied);
}
export async function noteAction(_p: PortalFormState, f: FormData) {
  return run(f, ["ticketId", "body"], addInternalNote, a.noted);
}
export async function staffReopenAction(_p: PortalFormState, f: FormData) {
  return run(f, ["ticketId", "reason"], staffReopen, a.reopened);
}
export async function staffCancelAction(_p: PortalFormState, f: FormData) {
  return run(f, ["ticketId", "reason"], staffCancel, a.cancelled);
}
export async function linkAction(_p: PortalFormState, f: FormData) {
  return run(f, ["ticketId", "parentId", "reason"], linkIncident, a.linked);
}
export async function slaScanAction(_p: PortalFormState, f: FormData) {
  return run(f, [], runSlaScan, a.scanned);
}
export async function agentNotificationsReadAction(_p: PortalFormState, f: FormData) {
  return run(f, [], markSupportNotificationsRead, support.common.markedRead);
}

// Base de conhecimento
export async function kbSaveAction(_p: PortalFormState, f: FormData) {
  return run(f, ["id", "slug", "title", "body", "product", "visibility"], saveKbArticle, kb.saved);
}
export async function kbSubmitAction(_p: PortalFormState, f: FormData) {
  return run(f, ["id"], submitKbArticle, kb.submitted);
}
export async function kbReviewAction(_p: PortalFormState, f: FormData) {
  return run(f, ["id", "decision", "note"], reviewKbArticle, kb.reviewed);
}
export async function kbArchiveAction(_p: PortalFormState, f: FormData) {
  return run(f, ["id", "reason"], archiveKbArticle, kb.archived);
}

// Configuração
export async function serviceConfigAction(_p: PortalFormState, f: FormData) {
  return run(
    f,
    ["code", "product", "name", "description", "defaultTeamId", "active"],
    upsertSupportService,
    cfg.serviceSaved,
  );
}
export async function publishPolicyAction(_p: PortalFormState, f: FormData) {
  return run(f, ["tier", "pause", "note", ...POLICY_FIELDS], publishSlaPolicy, cfg.published);
}
export async function addHolidayAction(_p: PortalFormState, f: FormData) {
  return run(f, ["calendar", "day", "name"], addHoliday, cfg.holidayAdded);
}
export async function removeHolidayAction(_p: PortalFormState, f: FormData) {
  return run(f, ["calendar", "day"], removeHoliday, cfg.holidayRemoved);
}
export async function accountSupportAction(_p: PortalFormState, f: FormData) {
  return run(f, ["accountId", "tier", "calendar"], setAccountSupport, cfg.accountSaved);
}
