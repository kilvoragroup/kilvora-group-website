"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { clientRoutes } from "@/config/navigation";
import { site } from "@/config/site";
import { resolve, type Text } from "@/content/types";
import { webIssueMessages, webPremium } from "@/content/web-premium";
import { mapPortalError } from "@/domain/portal/errors";
import { parseFeedback, parseReply, parseReview, type WebIssues } from "@/domain/web/premium";
import { checkClientAccess } from "@/lib/portal/dal";
import { assertPortalEnabled } from "@/lib/portal/portal-guard";
import { getActiveOrganization } from "@/services/portal/active-organization";
import type { Failure } from "@/services/portal/client-portal";
import { replyFeedback, submitFeedback, submitReview } from "@/services/web/premium";

import type { PortalFormState } from "./_lib/portal-form-state";
import { relationshipPath } from "./_lib/paths";

/**
 * Server Actions WEB-PREMIUM-02 no MY KILVORA. Ordem: interruptor → cliente verificado na DAL →
 * validação (domínio) → serviço → RPC `web_*` (que revalida tudo: cliente activo, filiação,
 * limites anti-abuso, deduplicação). Organização sempre a activa, resolvida no servidor.
 */

const text = (value: Text) => resolve(value, site.locale) as string;

function values(formData: FormData, names: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of names) {
    const value = formData.get(name);
    out[name] = typeof value === "string" ? value : "";
  }
  return out;
}

function issuesState(issues: WebIssues, sent: Record<string, string>): PortalFormState {
  const fieldErrors: Record<string, string> = {};
  for (const [name, key] of Object.entries(issues))
    if (key) fieldErrors[name] = text(webIssueMessages[key]);
  return {
    status: "error",
    message: text(mapPortalError({ code: "22023" }).message),
    fieldErrors,
    values: sent,
  };
}

function failureState(failure: Failure, sent: Record<string, string>): PortalFormState {
  return { status: "error", message: text(failure.error.message), fieldErrors: {}, values: sent };
}

async function authorise(sent: Record<string, string>): Promise<PortalFormState | null> {
  try {
    assertPortalEnabled();
  } catch {
    return failureState({ error: mapPortalError(new TypeError("unavailable")) }, sent);
  }
  const { viewer, decision } = await checkClientAccess();
  if (!decision.allowed && decision.reason === "unauthenticated") redirect(clientRoutes.signIn);
  if (!decision.allowed || !viewer)
    return failureState({ error: mapPortalError({ code: "42501" }) }, sent);
  return null;
}

export async function submitReviewAction(
  _p: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, [
    "product",
    "rating",
    "comment",
    "displayName",
    "company",
    "consent",
  ]);
  const denied = await authorise(sent);
  if (denied) return denied;
  const parsed = parseReview(sent);
  if (!parsed.ok) return issuesState(parsed.issues, sent);
  const result = await submitReview(parsed.value);
  if (!result.ok) return failureState(result, sent);
  refresh();
  return { status: "success", message: text(webPremium.clientReviews.created) };
}

export async function submitFeedbackAction(
  _p: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, [
    "kind",
    "product",
    "subject",
    "description",
    "contactName",
    "company",
    "phone",
    "consentPrivacy",
    "consentContact",
  ]);
  const denied = await authorise(sent);
  if (denied) return denied;
  const parsed = parseFeedback(sent);
  if (!parsed.ok) return issuesState(parsed.issues, sent);
  const context = await getActiveOrganization();
  const accountId = context.ok && context.value.active ? context.value.active.id : null;
  const result = await submitFeedback(parsed.value, accountId);
  if (!result.ok) return failureState(result, sent);
  redirect(
    `${relationshipPath(result.value.id)}?protocolo=${encodeURIComponent(result.value.protocol)}`,
  );
}

export async function replyFeedbackAction(
  _p: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["id", "message"]);
  const denied = await authorise(sent);
  if (denied) return denied;
  const parsed = parseReply(sent);
  if (!parsed.ok) return issuesState(parsed.issues, sent);
  const result = await replyFeedback(parsed.value.id, parsed.value.message);
  if (!result.ok) return failureState(result, sent);
  refresh();
  return { status: "success", message: webPremium.relationship.replySent };
}
