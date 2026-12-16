import "server-only";

import {
  parseCapacityDecision,
  parseDocument,
  parseDocumentId,
  parseNewTeam,
  parseRoleAssignment,
  parseRoleRevocation,
  parseSubscription,
  parseTeamMembership,
} from "@/domain/portal/my-kilvora";
import { STAFF_ACCOUNT_COLUMNS } from "@/lib/portal/columns";

import type { Outcome } from "./client-portal";
import { UNAVAILABLE, fail, invalid, nullableArg, ok, openClient } from "./outcome";

/**
 * Administração mínima MY KILVORA (M5 / KG-G1). Quem chama já verificou ADMIN com `aal2` na DAL;
 * cada RPC da M5 volta a exigir `is_admin()` (aal2), recusa auto-atribuições e audita na mesma
 * transacção. Subscrições e decisões são SINTÉTICAS: nenhuma cobrança nem integração.
 */

const LIMIT = 200;

export type TeamView = {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly product: string;
  readonly active: boolean;
  readonly memberCount: number;
};

export type StaffEntry = {
  readonly userId: string;
  readonly fullName: string | null;
  readonly baseRoles: readonly string[];
  readonly teamCodes: readonly string[];
};

export type RoleEntry = {
  readonly code: string;
  readonly scope: string;
  readonly label: string;
  readonly description: string;
  readonly active: boolean;
};

export type AssignmentView = {
  readonly id: string;
  readonly userId: string;
  readonly fullName: string | null;
  readonly roleCode: string;
  readonly roleLabel: string;
  readonly teamCode: string | null;
  readonly reason: string;
  readonly grantedAt: string;
};

export async function getTeamsAndRoles(): Promise<
  Outcome<{
    teams: TeamView[];
    staff: StaffEntry[];
    roles: RoleEntry[];
    assignments: AssignmentView[];
  }>
> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const [teams, staff, roles, assignments] = await Promise.all([
    client.rpc("admin_teams_overview"),
    client.rpc("admin_staff_directory"),
    client.rpc("role_catalog_list"),
    client.rpc("admin_role_assignments_list"),
  ]);
  for (const result of [teams, staff, roles, assignments]) {
    if (result.error) return fail(result.error);
  }
  return ok({
    teams: (teams.data ?? []).map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      product: row.product,
      active: row.active,
      memberCount: Number(row.member_count),
    })),
    staff: (staff.data ?? []).map((row) => ({
      userId: row.user_id,
      fullName: row.full_name,
      baseRoles: row.base_roles ?? [],
      teamCodes: row.team_codes ?? [],
    })),
    roles: (roles.data ?? []).map((row) => ({
      code: row.code,
      scope: row.scope,
      label: row.label,
      description: row.description,
      active: row.active,
    })),
    assignments: (assignments.data ?? []).map((row) => ({
      id: row.id,
      userId: row.user_id,
      fullName: row.full_name,
      roleCode: row.role_code,
      roleLabel: row.role_label,
      teamCode: row.team_code,
      reason: row.reason,
      grantedAt: row.granted_at,
    })),
  });
}

export async function createTeam(raw: Record<string, unknown>): Promise<Outcome<{ id: string }>> {
  const parsed = parseNewTeam(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("admin_create_team", {
    p_code: parsed.value.code,
    p_name: parsed.value.name,
    p_product: parsed.value.product,
  });
  if (error) return fail(error);
  if (typeof data !== "string") return fail(null);
  return ok({ id: data });
}

export async function setTeamMember(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseTeamMembership(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("admin_set_team_member", {
    p_team_id: parsed.value.teamId,
    p_user_id: parsed.value.userId,
    p_active: parsed.value.active,
  });
  return error ? fail(error) : ok(null);
}

export async function grantRoleAssignment(
  raw: Record<string, unknown>,
): Promise<Outcome<{ id: string }>> {
  const parsed = parseRoleAssignment(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("admin_grant_role_assignment", {
    p_user_id: parsed.value.userId,
    p_role_code: parsed.value.roleCode,
    p_team_id: nullableArg(parsed.value.teamId),
    p_reason: parsed.value.reason,
  });
  if (error) return fail(error);
  if (typeof data !== "string") return fail(null);
  return ok({ id: data });
}

export async function revokeRoleAssignment(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseRoleRevocation(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("admin_revoke_role_assignment", {
    p_assignment_id: parsed.value.assignmentId,
    p_reason: parsed.value.reason,
  });
  return error ? fail(error) : ok(null);
}

// ---------------------------------------------------------------------------------------------
// Organizações: subscrições sintéticas, ampliações e documentos
// ---------------------------------------------------------------------------------------------

export type AccountOption = { readonly id: string; readonly name: string };

export type AdminCapacityRequest = {
  readonly id: string;
  readonly accountName: string;
  readonly serviceName: string;
  readonly currentTotal: number;
  readonly requestedTotal: number;
  readonly justification: string;
  readonly reference: string;
  readonly createdAt: string;
};

export async function getOrganizationsAdmin(): Promise<
  Outcome<{
    accounts: AccountOption[];
    pending: AdminCapacityRequest[];
    catalog: { code: string; name: string }[];
  }>
> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const [accounts, pending, catalog] = await Promise.all([
    // O admin aal2 lê todas as contas pela RLS da M3 (colunas explícitas).
    client
      .from("accounts")
      .select(STAFF_ACCOUNT_COLUMNS)
      .eq("status", "activa")
      .order("name", { ascending: true })
      .limit(LIMIT),
    client.rpc("admin_capacity_requests", { p_only_pending: true }),
    client.rpc("service_catalog_list"),
  ]);
  if (accounts.error) return fail(accounts.error);
  if (pending.error) return fail(pending.error);
  if (catalog.error) return fail(catalog.error);
  return ok({
    accounts: (accounts.data ?? []).map((row) => ({ id: row.id, name: row.name })),
    pending: (pending.data ?? []).map((row) => ({
      id: row.id,
      accountName: row.account_name,
      serviceName: row.service_name,
      currentTotal: row.current_total,
      requestedTotal: row.requested_total,
      justification: row.justification,
      reference: row.reference,
      createdAt: row.created_at,
    })),
    catalog: (catalog.data ?? [])
      .filter((row) => row.synthetic)
      .map((row) => ({ code: row.code, name: row.name })),
  });
}

export type AdminAccountDetail = {
  readonly subscriptions: {
    id: string;
    serviceCode: string;
    serviceName: string;
    plan: string;
    total: number;
    used: number;
    status: string;
  }[];
  readonly documents: { id: string; title: string; category: string; visibility: string }[];
};

export async function getAccountDetailAdmin(
  accountId: string,
): Promise<Outcome<AdminAccountDetail>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const [subscriptions, documents] = await Promise.all([
    client.rpc("account_subscriptions_list", { p_account_id: accountId }),
    client.rpc("account_documents_list", { p_account_id: accountId }),
  ]);
  if (subscriptions.error) return fail(subscriptions.error);
  if (documents.error) return fail(documents.error);
  return ok({
    subscriptions: (subscriptions.data ?? []).map((row) => ({
      id: row.id,
      serviceCode: row.service_code,
      serviceName: row.service_name,
      plan: row.plan,
      total: row.licenses_total,
      used: row.licenses_used,
      status: row.status,
    })),
    documents: (documents.data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      category: row.category,
      visibility: row.visibility,
    })),
  });
}

export async function upsertSubscription(
  raw: Record<string, unknown>,
): Promise<Outcome<{ id: string }>> {
  const parsed = parseSubscription(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("admin_upsert_subscription", {
    p_account_id: parsed.value.accountId,
    p_service_code: parsed.value.serviceCode,
    p_plan: parsed.value.plan,
    p_licenses_total: parsed.value.licensesTotal,
    p_licenses_used: parsed.value.licensesUsed,
    p_status: parsed.value.status,
  });
  if (error) return fail(error);
  if (typeof data !== "string") return fail(null);
  return ok({ id: data });
}

/** Regista a decisão; NÃO altera a subscrição (sem efeito comercial automático). */
export async function decideCapacityRequest(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseCapacityDecision(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("admin_decide_capacity_request", {
    p_request_id: parsed.value.requestId,
    p_decision: parsed.value.decision,
    p_note: nullableArg(parsed.value.note),
  });
  return error ? fail(error) : ok(null);
}

export async function registerDocument(
  raw: Record<string, unknown>,
): Promise<Outcome<{ id: string }>> {
  const parsed = parseDocument(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("admin_register_document", {
    p_account_id: parsed.value.accountId,
    p_title: parsed.value.title,
    p_category: parsed.value.category,
    p_visibility: parsed.value.visibility,
  });
  if (error) return fail(error);
  if (typeof data !== "string") return fail(null);
  return ok({ id: data });
}

export async function withdrawDocument(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseDocumentId(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("admin_withdraw_document", {
    p_document_id: parsed.value.documentId,
  });
  return error ? fail(error) : ok(null);
}
