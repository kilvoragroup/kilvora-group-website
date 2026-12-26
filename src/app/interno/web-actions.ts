"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { clientRoutes } from "@/config/navigation";
import { site } from "@/config/site";
import { academySlots } from "@/content/academy";
import { faqAreas, faqCategories } from "@/content/faq/types";
import { resolve, type Text } from "@/content/types";
import { webIssueMessages, webPremium } from "@/content/web-premium";
import { mapPortalError } from "@/domain/portal/errors";
import { academyCoverConflict } from "@/domain/web/academy";
import {
  parseCampaign,
  parseFaq,
  parseFeedbackUpdate,
  parseMedia,
  parseModeration,
  type WebIssues,
} from "@/domain/web/premium";
import { ACADEMY_VIDEO_URL } from "@/domain/web/media-upload";
import { academyVideoExists, localAcademyStore } from "@/lib/media-store/academy-local";
import { checkStaffAccess, consolePaths } from "@/lib/portal/dal";
import { assertPortalEnabled } from "@/lib/portal/portal-guard";
import type { Failure } from "@/services/portal/client-portal";
import {
  adminMedia,
  moderateReview,
  saveCampaign,
  saveFaq,
  saveMedia,
  updateFeedback,
} from "@/services/web/premium";

import type { PortalFormState } from "../cliente/_lib/portal-form-state";

/**
 * Server Actions da administração central WEB-PREMIUM-02. Ordem: interruptor → DAL (staff
 * interno activo com aal2) → validação de domínio → serviço → RPC `web_admin_*` (M10), que decide
 * o papel (comercial: admin/commercial_admin; relacionamento: agentes do Service Desk ou admin),
 * bloqueia a linha, verifica a versão optimista e audita. Sem papel → PT404 neutro.
 */

const text = (value: Text) => resolve(value, site.locale) as string;

function collect(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of formData.entries()) {
    if (typeof value === "string" && !name.startsWith("$")) out[name] = value;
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
  const { decision } = await checkStaffAccess();
  if (!decision.allowed) {
    if (decision.reason === "unauthenticated") redirect(clientRoutes.signIn);
    if (decision.reason === "mfa_required") redirect(consolePaths.mfa);
    return failureState({ error: mapPortalError({ code: "42501" }) }, sent);
  }
  return null;
}

type Result = { ok: true } | ({ ok: false } & Failure);

async function finish(
  sent: Record<string, string>,
  run: () => Promise<Result>,
): Promise<PortalFormState> {
  const result = await run();
  // M12: outro gestor pode ter reservado a capa depois da pré-validação.
  if (!result.ok && result.error.reason === "academy_cover_taken")
    return issuesState({ thumbnail_key: "coverTaken" }, sent);
  if (!result.ok) return failureState(result, sent);
  refresh();
  return { status: "success", message: text(webPremium.admin.saved) };
}

export async function moderateReviewAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = collect(formData);
  const denied = await authorise(sent);
  if (denied) return denied;
  const parsed = parseModeration(sent);
  if (!parsed.ok) return issuesState(parsed.issues, sent);
  return finish(sent, () => moderateReview(parsed.value));
}

export async function saveCampaignAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = collect(formData);
  const denied = await authorise(sent);
  if (denied) return denied;
  const parsed = parseCampaign(sent);
  if (!parsed.ok) return issuesState(parsed.issues, sent);
  const { id, version, data } = parsed.value;
  return finish(sent, () => saveCampaign(id, data, version));
}

export async function saveMediaAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = collect(formData);
  const denied = await authorise(sent);
  if (denied) return denied;
  const parsed = parseMedia(sent);
  if (!parsed.ok) return issuesState(parsed.issues, sent);
  const { id, version, data } = parsed.value;
  // WEB-PREMIUM-04.R1: um vídeo importado (/media/academia/<id>) tem de existir no armazenamento
  // aprovado; sem armazenamento (versão alojada) o registo é recusado, nunca simulado.
  if (ACADEMY_VIDEO_URL.test(data.url)) {
    const store = localAcademyStore();
    if (!store || !(await academyVideoExists(store, data.url)))
      return issuesState({ url: "url" }, sent);
  }
  // WEB-PREMIUM-04.R1: a capa de um cartão da Academia só pode estar ligada a um vídeo activo.
  const existing = await adminMedia();
  if (!existing.ok) return failureState(existing, sent);
  if (
    academyCoverConflict(
      {
        id,
        kind: data.kind,
        thumbnailKey: data.thumbnail_key,
        product: data.product,
        status: data.status,
      },
      existing.value,
      academySlots.map((slot) => slot.id),
    )
  )
    return issuesState({ thumbnail_key: "coverTaken" }, sent);
  return finish(sent, () => saveMedia(id, data, version));
}

export async function saveFaqAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = collect(formData);
  const denied = await authorise(sent);
  if (denied) return denied;
  const parsed = parseFaq(sent, { areas: faqAreas, categories: faqCategories });
  if (!parsed.ok) return issuesState(parsed.issues, sent);
  const { id, version, data } = parsed.value;
  return finish(sent, () => saveFaq(id, data, version));
}

export async function updateFeedbackAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = collect(formData);
  const denied = await authorise(sent);
  if (denied) return denied;
  const parsed = parseFeedbackUpdate(sent);
  if (!parsed.ok) return issuesState(parsed.issues, sent);
  return finish(sent, () => updateFeedback(parsed.value));
}
