import { z } from "@/lib/zod";

import type { MemberRole } from "@/domain/portal/types";

import { charLength, pgBtrim, uuidSchema } from "./schemas";
import type { FieldIssues } from "./tickets";

/**
 * Domínio MY KILVORA (M5 / KG-G1): organizações, convites, serviços sintéticos, ampliação de
 * capacidade e administração mínima (equipas e papéis granulares).
 *
 * Os limites reproduzem as RPCs da M5; a base volta a validar tudo e é sempre a autoridade final.
 * Nenhum esquema aceita um identificador de conta «de confiança»: o servidor valida a
 * organização activa contra `my_organizations()` e cada RPC volta a verificar a associação.
 */

// ---------------------------------------------------------------------------------------------
// Organização activa (D-2)
// ---------------------------------------------------------------------------------------------

/** Cookie da organização activa: só uma preferência; nunca uma autorização. */
export const ACTIVE_ORG_COOKIE = "kg-org";

export type Organization = {
  readonly id: string;
  readonly name: string;
  readonly role: MemberRole;
  readonly country: string | null;
  readonly sector: string | null;
};

/**
 * Escolhe a organização activa: a do cookie, se ainda constar das associações activas devolvidas
 * pela base; caso contrário, a primeira (a base ordena titular primeiro). Sem associações → null.
 * Um valor de cookie forjado, revogado ou de outra pessoa nunca é aceite.
 */
export function chooseActiveOrganization(
  organizations: readonly Organization[],
  preferred: string | null | undefined,
): Organization | null {
  if (organizations.length === 0) return null;
  if (preferred) {
    const match = organizations.find((org) => org.id === preferred);
    if (match) return match;
  }
  return organizations[0];
}

// ---------------------------------------------------------------------------------------------
// Utilitários de validação (fiéis ao PostgreSQL: btrim só de espaços; char_length)
// ---------------------------------------------------------------------------------------------

function str(raw: Record<string, unknown>, key: string): string {
  const value = raw[key];
  return typeof value === "string" ? value : "";
}

const between = (value: string, min: number, max: number) =>
  charLength(value) >= min && charLength(value) <= max;

type Parsed<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly issues: FieldIssues };

function done<T>(issues: FieldIssues, value: T): Parsed<T> {
  return Object.keys(issues).length > 0 ? { ok: false, issues } : { ok: true, value };
}

const isUuid = (value: string) => uuidSchema.safeParse(value).success;

/** E-mail como a M5 o normaliza (`lower(btrim)`) e valida. */
export const invitationEmailSchema = z
  .string()
  .transform((value) => pgBtrim(value).toLowerCase())
  .refine((value) => charLength(value) <= 254 && /^[^@\s]{1,64}@[^@\s]+\.[^@\s]+$/u.test(value), {
    message: "invalid_email",
  });

function parseInteger(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d{1,6}$/.test(trimmed)) return null;
  return Number.parseInt(trimmed, 10);
}

// ---------------------------------------------------------------------------------------------
// Cliente
// ---------------------------------------------------------------------------------------------

export type NewOrganization = { name: string; country: string | null; sector: string | null };

/** `create_organization`: nome 2–160; país ISO-2 opcional (maiúsculas); sector ≤ 80. */
export function parseNewOrganization(raw: Record<string, unknown>): Parsed<NewOrganization> {
  const name = pgBtrim(str(raw, "name"));
  const countryRaw = pgBtrim(str(raw, "country")).toUpperCase();
  const sectorRaw = pgBtrim(str(raw, "sector"));
  const issues: FieldIssues = {};
  if (!between(name, 2, 160)) issues.name = "orgName";
  if (countryRaw !== "" && !/^[A-Z]{2}$/.test(countryRaw)) issues.country = "country";
  if (charLength(sectorRaw) > 80) issues.sector = "sector";
  return done(issues, {
    name,
    country: countryRaw === "" ? null : countryRaw,
    sector: sectorRaw === "" ? null : sectorRaw,
  });
}

export function parseOrganizationChoice(
  raw: Record<string, unknown>,
): Parsed<{ accountId: string }> {
  const accountId = str(raw, "accountId");
  return done(isUuid(accountId) ? {} : { accountId: "organization" }, { accountId });
}

export function parseInvitation(raw: Record<string, unknown>): Parsed<{ email: string }> {
  const parsed = invitationEmailSchema.safeParse(str(raw, "email"));
  return parsed.success
    ? { ok: true, value: { email: parsed.data } }
    : { ok: false, issues: { email: "email" } };
}

export function parseInvitationId(raw: Record<string, unknown>): Parsed<{ invitationId: string }> {
  const invitationId = str(raw, "invitationId");
  return done(isUuid(invitationId) ? {} : { invitationId: "invitationId" }, { invitationId });
}

export function parseMemberRemoval(raw: Record<string, unknown>): Parsed<{ userId: string }> {
  const userId = str(raw, "userId");
  return done(isUuid(userId) ? {} : { userId: "userId" }, { userId });
}

/**
 * `set_member_ticket_access` (G1.R): o titular autoriza (ou limita) um membro a ver todos os
 * pedidos da organização. Sem autorização, o membro vê só os pedidos que criou.
 */
export function parseMemberTicketAccess(
  raw: Record<string, unknown>,
): Parsed<{ userId: string; allowed: boolean }> {
  const userId = str(raw, "userId");
  const allowed = str(raw, "allowed");
  const issues: FieldIssues = {};
  if (!isUuid(userId)) issues.userId = "userId";
  if (allowed !== "true" && allowed !== "false") issues.allowed = "required";
  return done(issues, { userId, allowed: allowed === "true" });
}

export type CapacityRequest = {
  subscriptionId: string;
  requestedTotal: number;
  justification: string;
};

/** `request_capacity_increase`: total inteiro (a base exige > actual e ≤ 100 000); justificação 10–1000. */
export function parseCapacityRequest(raw: Record<string, unknown>): Parsed<CapacityRequest> {
  const subscriptionId = str(raw, "subscriptionId");
  const requestedTotal = parseInteger(str(raw, "requestedTotal"));
  const justification = pgBtrim(str(raw, "justification"));
  const issues: FieldIssues = {};
  if (!isUuid(subscriptionId)) issues.subscriptionId = "subscriptionId";
  if (requestedTotal === null || requestedTotal < 1 || requestedTotal > 100000) {
    issues.requestedTotal = "requestedTotal";
  }
  if (!between(justification, 10, 1000)) issues.justification = "justification";
  return done(issues, { subscriptionId, requestedTotal: requestedTotal ?? 0, justification });
}

export function parseTicketReference(
  raw: Record<string, unknown>,
): Parsed<{ ticketId: string | null }> {
  const ticketId = str(raw, "ticketId");
  if (ticketId === "") return { ok: true, value: { ticketId: null } };
  return done(isUuid(ticketId) ? {} : { ticketId: "required" }, { ticketId });
}

// ---------------------------------------------------------------------------------------------
// Administração (admin aal2)
// ---------------------------------------------------------------------------------------------

export const TEAM_PRODUCTS = ["hcm", "core", "pos", "websites", "geral"] as const;
export type TeamProduct = (typeof TEAM_PRODUCTS)[number];

export const SUBSCRIPTION_STATUSES = ["activa", "suspensa", "terminada"] as const;
export const DOCUMENT_CATEGORIES = [
  "contrato",
  "proposta",
  "factura",
  "relatorio",
  "manual",
  "outro",
] as const;
export const DOCUMENT_VISIBILITIES = ["organizacao", "titular"] as const;
export const CAPACITY_DECISIONS = ["aprovado", "recusado"] as const;

const oneOf = <T extends string>(list: readonly T[], value: string): value is T =>
  (list as readonly string[]).includes(value);

export function parseNewTeam(
  raw: Record<string, unknown>,
): Parsed<{ code: string; name: string; product: TeamProduct }> {
  const code = pgBtrim(str(raw, "code")).toLowerCase();
  const name = pgBtrim(str(raw, "name"));
  const product = str(raw, "product");
  const issues: FieldIssues = {};
  if (!/^[a-z][a-z0-9-]{1,39}$/.test(code)) issues.code = "teamCode";
  if (!between(name, 2, 80)) issues.name = "teamName";
  if (!oneOf(TEAM_PRODUCTS, product)) issues.product = "product";
  return done(issues, { code, name, product: product as TeamProduct });
}

export function parseTeamMembership(
  raw: Record<string, unknown>,
): Parsed<{ teamId: string; userId: string; active: boolean }> {
  const teamId = str(raw, "teamId");
  const userId = str(raw, "userId");
  const change = str(raw, "change");
  const issues: FieldIssues = {};
  if (!isUuid(teamId)) issues.teamId = "teamId";
  if (!isUuid(userId)) issues.userId = "userId";
  if (change !== "add" && change !== "remove") issues.change = "required";
  return done(issues, { teamId, userId, active: change === "add" });
}

export function parseRoleAssignment(
  raw: Record<string, unknown>,
): Parsed<{ userId: string; roleCode: string; teamId: string | null; reason: string }> {
  const userId = str(raw, "userId");
  const roleCode = pgBtrim(str(raw, "roleCode"));
  const teamRaw = str(raw, "teamId");
  const reason = pgBtrim(str(raw, "reason"));
  const issues: FieldIssues = {};
  if (!isUuid(userId)) issues.userId = "userId";
  if (!/^[a-z][a-z0-9_]{1,39}$/.test(roleCode)) issues.roleCode = "roleCode";
  if (teamRaw !== "" && !isUuid(teamRaw)) issues.teamId = "teamId";
  if (!between(reason, 3, 300)) issues.reason = "roleReason";
  return done(issues, { userId, roleCode, teamId: teamRaw === "" ? null : teamRaw, reason });
}

export function parseRoleRevocation(
  raw: Record<string, unknown>,
): Parsed<{ assignmentId: string; reason: string }> {
  const assignmentId = str(raw, "assignmentId");
  const reason = pgBtrim(str(raw, "reason"));
  const issues: FieldIssues = {};
  if (!isUuid(assignmentId)) issues.assignmentId = "assignmentId";
  if (!between(reason, 3, 300)) issues.reason = "roleReason";
  return done(issues, { assignmentId, reason });
}

export type SubscriptionInput = {
  accountId: string;
  serviceCode: string;
  plan: string;
  licensesTotal: number;
  licensesUsed: number;
  status: (typeof SUBSCRIPTION_STATUSES)[number];
};

export function parseSubscription(raw: Record<string, unknown>): Parsed<SubscriptionInput> {
  const accountId = str(raw, "accountId");
  const serviceCode = str(raw, "serviceCode");
  const plan = pgBtrim(str(raw, "plan"));
  const total = parseInteger(str(raw, "licensesTotal"));
  const used = parseInteger(str(raw, "licensesUsed"));
  const status = str(raw, "status");
  const issues: FieldIssues = {};
  if (!isUuid(accountId)) issues.accountId = "accountId";
  if (!/^[a-z][a-z0-9_]{1,39}$/.test(serviceCode)) issues.serviceCode = "serviceCode";
  if (!between(plan, 1, 80)) issues.plan = "servicePlan";
  if (total === null || total > 100000) issues.licensesTotal = "licensesTotal";
  if (used === null || (total !== null && used > total)) issues.licensesUsed = "licensesUsed";
  if (!oneOf(SUBSCRIPTION_STATUSES, status)) issues.status = "subscriptionStatus";
  return done(issues, {
    accountId,
    serviceCode,
    plan,
    licensesTotal: total ?? 0,
    licensesUsed: used ?? 0,
    status: status as SubscriptionInput["status"],
  });
}

export function parseCapacityDecision(raw: Record<string, unknown>): Parsed<{
  requestId: string;
  decision: (typeof CAPACITY_DECISIONS)[number];
  note: string | null;
}> {
  const requestId = str(raw, "requestId");
  const decision = str(raw, "decision");
  const note = pgBtrim(str(raw, "note"));
  const issues: FieldIssues = {};
  if (!isUuid(requestId)) issues.requestId = "requestId";
  if (!oneOf(CAPACITY_DECISIONS, decision)) issues.decision = "decision";
  if (charLength(note) > 1000) issues.note = "decisionNote";
  return done(issues, {
    requestId,
    decision: decision as (typeof CAPACITY_DECISIONS)[number],
    note: note === "" ? null : note,
  });
}

export function parseDocument(raw: Record<string, unknown>): Parsed<{
  accountId: string;
  title: string;
  category: (typeof DOCUMENT_CATEGORIES)[number];
  visibility: (typeof DOCUMENT_VISIBILITIES)[number];
}> {
  const accountId = str(raw, "accountId");
  const title = pgBtrim(str(raw, "title"));
  const category = str(raw, "category");
  const visibility = str(raw, "visibility");
  const issues: FieldIssues = {};
  if (!isUuid(accountId)) issues.accountId = "accountId";
  if (!between(title, 3, 160)) issues.title = "documentTitle";
  if (!oneOf(DOCUMENT_CATEGORIES, category)) issues.category = "category";
  if (!oneOf(DOCUMENT_VISIBILITIES, visibility)) issues.visibility = "visibility";
  return done(issues, {
    accountId,
    title,
    category: category as (typeof DOCUMENT_CATEGORIES)[number],
    visibility: visibility as (typeof DOCUMENT_VISIBILITIES)[number],
  });
}

export function parseDocumentId(raw: Record<string, unknown>): Parsed<{ documentId: string }> {
  const documentId = str(raw, "documentId");
  return done(isUuid(documentId) ? {} : { documentId: "documentId" }, { documentId });
}
