"use server";

import { refresh } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { clientRoutes } from "@/config/navigation";
import { site } from "@/config/site";
import { myKilvora } from "@/content/my-kilvora";
import { portalClient } from "@/content/portal-client";
import { type LocalizedText, resolve } from "@/content/types";
import { mapPortalError } from "@/domain/portal/errors";
import { type Organization, parseOrganizationChoice } from "@/domain/portal/my-kilvora";
import { checkClientAccess } from "@/lib/portal/dal";
import { assertPortalEnabled } from "@/lib/portal/portal-guard";
import { isSecureCookieContext, originFromHeaders } from "@/lib/supabase/cookie-options";
import {
  activeOrganizationCookie,
  getActiveOrganization,
} from "@/services/portal/active-organization";
import type { Failure } from "@/services/portal/client-portal";
import {
  acceptInvitation,
  createOrganization,
  declineInvitation,
  inviteMember,
  listMyOrganizations,
  markNotificationsRead,
  removeMember,
  requestCapacity,
  revokeInvitation,
  setMemberTicketAccess,
} from "@/services/portal/my-kilvora";

import type { PortalFormState } from "./_lib/portal-form-state";

/**
 * Server Actions MY KILVORA (KG-G1). Ordem obrigatória, como na A3:
 * 1. `assertPortalEnabled()`; 2. `checkClientAccess()` na DAL; 3. organização activa resolvida no
 * servidor (`my_organizations()` + cookie de preferência); 4. serviço → RPC da M5, que volta a
 * validar associação e papel. Nenhum identificador de organização vem do formulário, excepto a
 * escolha no selector, que só é aceite se constar das associações activas devolvidas pela base.
 * Sucesso só depois da resposta da base; `redirect()` fora de `try/catch`.
 */

const locale = site.locale;
const text = (value: LocalizedText) => resolve(value, locale);
const s = myKilvora;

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

const forbidden = (sent: Record<string, string>) =>
  errorState({ error: mapPortalError({ code: "42501" }) }, sent);

/** Barreiras 1 e 2: id verificado do cliente, ou um estado de erro. */
async function authorise(sent: Record<string, string>): Promise<string | PortalFormState> {
  try {
    assertPortalEnabled();
  } catch {
    return errorState({ error: mapPortalError(new TypeError("unavailable")) }, sent);
  }
  const { viewer, decision } = await checkClientAccess();
  if (!decision.allowed && decision.reason === "unauthenticated") redirect(clientRoutes.signIn);
  if (!decision.allowed || !viewer) return forbidden(sent);
  return viewer.profile.id;
}

/** Barreiras 1–3: cliente verificado e organização activa (obrigatória). */
async function authoriseWithOrganization(
  sent: Record<string, string>,
): Promise<{ viewerId: string; active: Organization } | PortalFormState> {
  const viewerId = await authorise(sent);
  if (typeof viewerId !== "string") return viewerId;
  const context = await getActiveOrganization();
  if (!context.ok) return errorState(context, sent);
  if (!context.value.active) return forbidden(sent);
  return { viewerId, active: context.value.active };
}

async function rememberOrganization(accountId: string): Promise<void> {
  const secure = isSecureCookieContext(originFromHeaders(await headers()));
  const { name, ...options } = activeOrganizationCookie(secure);
  (await cookies()).set(name, accountId, options);
}

function done(message: LocalizedText): PortalFormState {
  refresh();
  return { status: "success", message: text(message) };
}

// ---------------------------------------------------------------------------------------------
// Organização activa e organizações
// ---------------------------------------------------------------------------------------------

/** Selector: só aceita uma organização que conste das associações ACTIVAS lidas da base. */
export async function selectOrganizationAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["accountId"]);
  const viewer = await authorise(sent);
  if (typeof viewer !== "string") return viewer;
  const parsed = parseOrganizationChoice(sent);
  if (!parsed.ok)
    return errorState({ error: mapPortalError({ code: "22023" }), issues: parsed.issues }, sent);
  const organizations = await listMyOrganizations();
  if (!organizations.ok) return errorState(organizations, sent);
  if (!organizations.value.some((org) => org.id === parsed.value.accountId)) {
    // Forjada, de outra pessoa ou revogada: recusa neutra.
    return errorState({ error: mapPortalError({ code: "PT404" }) }, sent);
  }
  await rememberOrganization(parsed.value.accountId);
  return done(s.organization.switched);
}

export async function createOrganizationAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["name", "country", "sector"]);
  const viewer = await authorise(sent);
  if (typeof viewer !== "string") return viewer;
  const result = await createOrganization(sent);
  if (!result.ok) return errorState(result, sent);
  await rememberOrganization(result.value.id);
  return done(s.organization.created);
}

// ---------------------------------------------------------------------------------------------
// Membros e convites (organização activa)
// ---------------------------------------------------------------------------------------------

export async function inviteMemberAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["email"]);
  const ctx = await authoriseWithOrganization(sent);
  if ("status" in ctx) return ctx;
  const result = await inviteMember(ctx.active.id, sent);
  if (!result.ok) return errorState(result, sent);
  return done(s.organization.invited);
}

export async function revokeInvitationAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["invitationId"]);
  const ctx = await authoriseWithOrganization(sent);
  if ("status" in ctx) return ctx;
  const result = await revokeInvitation(sent);
  if (!result.ok) return errorState(result, sent);
  return done(s.organization.revoked);
}

/** O titular remove outro membro da organização activa. */
export async function removeMemberAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["userId"]);
  const ctx = await authoriseWithOrganization(sent);
  if ("status" in ctx) return ctx;
  if (sent.userId === ctx.viewerId) return forbidden(sent);
  const result = await removeMember(ctx.active.id, sent);
  if (!result.ok) return errorState(result, sent);
  return done(s.organization.removed);
}

/** Titular: autoriza (ou limita) um membro a ver todos os pedidos da organização (G1.R). */
export async function setMemberTicketAccessAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["userId", "allowed"]);
  const ctx = await authoriseWithOrganization(sent);
  if ("status" in ctx) return ctx;
  if (sent.userId === ctx.viewerId) return forbidden(sent);
  const result = await setMemberTicketAccess(ctx.active.id, sent);
  if (!result.ok) return errorState(result, sent);
  return done(s.organization.ticketAccessSaved);
}

/** O próprio membro sai da organização activa (o id é o verificado pela DAL). */
export async function leaveOrganizationAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, []);
  const ctx = await authoriseWithOrganization(sent);
  if ("status" in ctx) return ctx;
  const result = await removeMember(ctx.active.id, { userId: ctx.viewerId });
  if (!result.ok) return errorState(result, sent);
  return done(s.organization.left);
}

export async function acceptInvitationAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["invitationId"]);
  const viewer = await authorise(sent);
  if (typeof viewer !== "string") return viewer;
  const result = await acceptInvitation(sent);
  if (!result.ok) return errorState(result, sent);
  await rememberOrganization(result.value.accountId);
  return done(s.organization.accepted);
}

export async function declineInvitationAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["invitationId"]);
  const viewer = await authorise(sent);
  if (typeof viewer !== "string") return viewer;
  const result = await declineInvitation(sent);
  if (!result.ok) return errorState(result, sent);
  return done(s.organization.declined);
}

// ---------------------------------------------------------------------------------------------
// Serviços e notificações
// ---------------------------------------------------------------------------------------------

export async function requestCapacityAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["subscriptionId", "requestedTotal", "justification"]);
  const ctx = await authoriseWithOrganization(sent);
  if ("status" in ctx) return ctx;
  const result = await requestCapacity(sent);
  if (!result.ok) return errorState(result, sent);
  refresh();
  return {
    status: "success",
    message: `${text(s.services.requested)}: ${result.value.reference}.`,
  };
}

export async function markNotificationsReadAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const sent = values(formData, ["ticketId"]);
  const viewer = await authorise(sent);
  if (typeof viewer !== "string") return viewer;
  const result = await markNotificationsRead(sent);
  if (!result.ok) return errorState(result, sent);
  return done(s.notifications.marked);
}
