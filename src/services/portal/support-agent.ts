import "server-only";

import type { Json } from "@/lib/supabase/database.types";
import { uuidSchema } from "@/domain/portal/schemas";
import {
  type SdQueueView,
  type SdSlaState,
  type SdStatus,
  SD_SLA_STATES,
  SD_STATUSES,
  isOneOf,
  parseAccountSupport,
  parseAssign,
  parseEscalate,
  parseHoliday,
  parseKbArchive,
  parseKbArticle,
  parseKbId,
  parseKbReview,
  parseLink,
  parseResolve,
  parseServiceConfig,
  parseSlaPolicy,
  parseStatusChange,
  parseSupportMessage,
  parseTicketReason,
  parseTriage,
  parseVersioned,
} from "@/domain/portal/support";

import type { Outcome } from "./client-portal";
import { UNAVAILABLE, fail, invalid, nullableArg, ok, openClient } from "./outcome";

/**
 * Agent Workspace, base de conhecimento e configuração do suporte (M6 / KG-G2).
 *
 * - Quem chama já verificou pessoal interno com `aal2` na DAL; as RPCs voltam a exigir papel de
 *   suporte activo (N1–N4, gestão, sd_admin ou admin), equipa, nível e versão optimista.
 * - Sem papel de suporte a base responde PT404 neutro: a página mostra «sem acesso».
 * - Devolvem sempre um `Outcome`; nunca lançam por erros esperados.
 */

const isUuid = (value: string) => uuidSchema.safeParse(value).success;

type Row = Record<string, unknown>;
const asRow = (value: unknown): Row =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Row) : {};
const s = (row: Row, key: string): string | null =>
  typeof row[key] === "string" ? (row[key] as string) : null;
const b = (row: Row, key: string): boolean => row[key] === true;
const n = (row: Row, key: string): number | null =>
  typeof row[key] === "number" ? (row[key] as number) : null;

/** Converte um resultado de RPC num `Outcome` sem valor. */
async function exec(
  call: (client: NonNullable<Awaited<ReturnType<typeof openClient>>>) => PromiseLike<{
    error: unknown;
  }>,
): Promise<Outcome<null>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await call(client);
  return error ? fail(error) : ok(null);
}

// ---------------------------------------------------------------------------------------------
// Contexto, filas e indicadores
// ---------------------------------------------------------------------------------------------

export type AgentTeam = {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly product: string;
};

export type AgentContext = {
  readonly level: number;
  readonly isManager: boolean;
  readonly isConfigAdmin: boolean;
  readonly teams: AgentTeam[];
};

function toTeams(value: unknown): AgentTeam[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(asRow)
    .filter((row) => s(row, "id") && s(row, "name"))
    .map((row) => ({
      id: s(row, "id") as string,
      code: s(row, "code") ?? "",
      name: s(row, "name") as string,
      product: s(row, "product") ?? "",
    }));
}

/** Contexto do agente; sem papel de suporte → `null` (a base devolve PT404 neutro). */
export async function getAgentContext(): Promise<Outcome<AgentContext | null>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("sd_agent_context");
  if (error) return error.code === "PT404" ? ok(null) : fail(error);
  const row = asRow(data);
  return ok({
    level: n(row, "level") ?? 0,
    isManager: b(row, "is_manager"),
    isConfigAdmin: b(row, "is_config_admin"),
    teams: toTeams(row.teams),
  });
}

export type QueueItem = {
  readonly id: string;
  readonly reference: string;
  readonly accountName: string;
  readonly subject: string;
  readonly product: string;
  readonly kind: string;
  readonly priority: string;
  readonly priorityValidated: boolean;
  readonly status: SdStatus;
  readonly teamName: string | null;
  readonly assigneeName: string | null;
  readonly supportLevel: number;
  readonly dueAt: string | null;
  readonly slaState: SdSlaState;
  readonly updatedAt: string;
};

export async function listQueue(view: SdQueueView): Promise<Outcome<QueueItem[]>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("sd_queue", { p_view: view, p_limit: 100 });
  if (error) return fail(error);
  return ok(
    (data ?? [])
      .filter((row) => isOneOf(SD_STATUSES, row.status) && isOneOf(SD_SLA_STATES, row.sla_state))
      .map((row) => ({
        id: row.id,
        reference: row.reference,
        accountName: row.account_name,
        subject: row.subject,
        product: row.product,
        kind: row.kind,
        priority: row.priority,
        priorityValidated: row.priority_validated,
        status: row.status as SdStatus,
        teamName: row.team_name ?? null,
        assigneeName: row.assignee_name ?? null,
        supportLevel: row.support_level,
        dueAt: row.due_at ?? null,
        slaState: row.sla_state as SdSlaState,
        updatedAt: row.updated_at,
      })),
  );
}

export type Dashboard = {
  readonly backlog: number;
  readonly openOverdue: number;
  readonly byPriority: Readonly<Record<string, number>>;
  readonly firstResponse: { count: number; median: number | null; p90: number | null };
  readonly resolution: { count: number; median: number | null; p90: number | null };
  readonly sla: { eligible: number; met: number; pct: number | null };
  readonly csat: {
    responses: number;
    positive: number;
    pct: number | null;
    eligible: number;
    rate: number | null;
  };
};

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

function counts(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, count] of Object.entries(asRow(value))) {
    const c = num(count);
    if (c !== null) out[key] = c;
  }
  return out;
}

/** Interpreta o JSON de `sd_dashboard` (denominadores explícitos). */
export function toDashboard(value: unknown): Dashboard {
  const row = asRow(value);
  const fr = asRow(row.first_response);
  const res = asRow(row.resolution);
  const sla = asRow(row.sla);
  const csat = asRow(row.csat);
  return {
    backlog: num(row.backlog) ?? 0,
    openOverdue: num(row.open_overdue) ?? 0,
    byPriority: counts(row.by_priority),
    firstResponse: {
      count: num(fr.count) ?? 0,
      median: num(fr.median_minutes),
      p90: num(fr.p90_minutes),
    },
    resolution: {
      count: num(res.count) ?? 0,
      median: num(res.median_minutes),
      p90: num(res.p90_minutes),
    },
    sla: { eligible: num(sla.eligible) ?? 0, met: num(sla.met) ?? 0, pct: num(sla.compliance_pct) },
    csat: {
      responses: num(csat.responses) ?? 0,
      positive: num(csat.positive) ?? 0,
      pct: num(csat.csat_pct),
      eligible: num(csat.eligible_resolutions) ?? 0,
      rate: num(csat.response_rate_pct),
    },
  };
}

export async function getDashboard(): Promise<Outcome<Dashboard>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("sd_dashboard", { p_days: 30 });
  if (error) return fail(error);
  return ok(toDashboard(data));
}

export async function runSlaScan(): Promise<Outcome<number>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("sd_sla_scan");
  if (error) return fail(error);
  return ok(typeof data === "number" ? data : 0);
}

// ---------------------------------------------------------------------------------------------
// Detalhe do pedido
// ---------------------------------------------------------------------------------------------

export type StaffSupportTicket = {
  readonly id: string;
  readonly reference: string;
  readonly accountName: string;
  readonly requesterName: string | null;
  readonly subject: string;
  readonly description: string;
  readonly kind: string;
  readonly category: string | null;
  readonly product: string;
  readonly serviceName: string;
  readonly impact: string;
  readonly urgency: string;
  readonly priority: string;
  readonly priorityValidated: boolean;
  readonly status: SdStatus;
  readonly teamId: string | null;
  readonly teamName: string | null;
  readonly assigneeId: string | null;
  readonly assigneeName: string | null;
  readonly supportLevel: number;
  readonly parentReference: string | null;
  readonly tier: string;
  readonly calendarCode: string;
  readonly policyVersion: number | null;
  readonly firstResponseDueAt: string | null;
  readonly firstRespondedAt: string | null;
  readonly firstResponseBreached: boolean;
  readonly firstResponseRemaining: number | null;
  readonly resolutionDueAt: string | null;
  readonly resolutionBreached: boolean;
  readonly resolutionRemaining: number | null;
  readonly pausedAt: string | null;
  readonly cycle: number;
  readonly resolutionSummary: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly canWork: boolean;
  readonly isManager: boolean;
  readonly surveyRating: number | null;
};

export function toStaffTicket(value: unknown): StaffSupportTicket | null {
  const row = asRow(value);
  const id = s(row, "id");
  const status = s(row, "status");
  const version = n(row, "version");
  if (!id || !isOneOf(SD_STATUSES, status) || version === null) return null;
  return {
    id,
    reference: s(row, "reference") ?? "",
    accountName: s(row, "account_name") ?? "",
    requesterName: s(row, "requester_name"),
    subject: s(row, "subject") ?? "",
    description: s(row, "description") ?? "",
    kind: s(row, "kind") ?? "",
    category: s(row, "category"),
    product: s(row, "product") ?? "",
    serviceName: s(row, "service_name") ?? "",
    impact: s(row, "impact") ?? "",
    urgency: s(row, "urgency") ?? "",
    priority: s(row, "priority") ?? "",
    priorityValidated: b(row, "priority_validated"),
    status,
    teamId: s(row, "team_id"),
    teamName: s(row, "team_name"),
    assigneeId: s(row, "assignee_id"),
    assigneeName: s(row, "assignee_name"),
    supportLevel: n(row, "support_level") ?? 1,
    parentReference: s(row, "parent_reference"),
    tier: s(row, "tier") ?? "",
    calendarCode: s(row, "calendar_code") ?? "",
    policyVersion: n(row, "policy_version"),
    firstResponseDueAt: s(row, "first_response_due_at"),
    firstRespondedAt: s(row, "first_responded_at"),
    firstResponseBreached: b(row, "first_response_breached"),
    firstResponseRemaining: n(row, "first_response_remaining_minutes"),
    resolutionDueAt: s(row, "resolution_due_at"),
    resolutionBreached: b(row, "resolution_breached"),
    resolutionRemaining: n(row, "resolution_remaining_minutes"),
    pausedAt: s(row, "paused_at"),
    cycle: n(row, "cycle") ?? 1,
    resolutionSummary: s(row, "resolution_summary"),
    version,
    createdAt: s(row, "created_at") ?? "",
    canWork: b(row, "can_work"),
    isManager: b(row, "is_manager"),
    surveyRating: n(row, "survey_rating"),
  };
}

export type TimelineEntry = {
  readonly entry: "evento" | "mensagem" | "nota";
  readonly id: number;
  readonly actorName: string | null;
  readonly eventType: string | null;
  readonly fromStatus: string | null;
  readonly toStatus: string | null;
  readonly body: string | null;
  readonly reason: string | null;
  readonly visibility: "cliente" | "interno";
  readonly createdAt: string;
};

export type AgentOption = { readonly id: string; readonly name: string };

/** Detalhe, cronologia e agentes elegíveis. Id inválido ou fora do âmbito → `null` (neutro). */
export async function getStaffSupportTicket(id: string): Promise<
  Outcome<{
    ticket: StaffSupportTicket;
    timeline: TimelineEntry[];
    agents: AgentOption[];
    teams: AgentTeam[];
  } | null>
> {
  if (!isUuid(id)) return ok(null);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const [ticket, timeline, agents, teams] = await Promise.all([
    client.rpc("sd_staff_ticket", { p_ticket_id: id }),
    client.rpc("sd_staff_timeline", { p_ticket_id: id }),
    client.rpc("sd_assignable_agents", { p_ticket_id: id }),
    client.rpc("sd_teams"),
  ]);
  if (ticket.error) return ticket.error.code === "PT404" ? ok(null) : fail(ticket.error);
  if (timeline.error) return fail(timeline.error);
  if (agents.error) return fail(agents.error);
  if (teams.error) return fail(teams.error);
  const parsed = toStaffTicket(ticket.data);
  if (!parsed) return ok(null);
  return ok({
    ticket: parsed,
    timeline: (timeline.data ?? [])
      .filter((row) => row.entry === "evento" || row.entry === "mensagem" || row.entry === "nota")
      .map((row) => ({
        entry: row.entry as TimelineEntry["entry"],
        id: row.entry_id,
        actorName: row.actor_name ?? null,
        eventType: row.event_type ?? null,
        fromStatus: row.from_status ?? null,
        toStatus: row.to_status ?? null,
        body: row.body ?? null,
        reason: s(asRow(row.detail), "reason"),
        visibility: row.visibility === "cliente" ? "cliente" : "interno",
        createdAt: row.created_at,
      })),
    agents: (agents.data ?? []).map((row) => ({
      id: row.user_id,
      name: row.full_name ?? row.user_id,
    })),
    teams: (teams.data ?? []).map((row) => ({ ...row })),
  });
}

// ---------------------------------------------------------------------------------------------
// Operações do agente
// ---------------------------------------------------------------------------------------------

export async function triageTicket(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseTriage(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) =>
    c.rpc("sd_triage", {
      p_ticket_id: v.ticketId,
      p_impact: v.impact,
      p_urgency: v.urgency,
      p_priority: nullableArg(v.priority),
      p_reason: nullableArg(v.reason),
      p_expected_version: nullableArg(v.version),
    }),
  );
}

export async function assignTicket(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseAssign(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) =>
    c.rpc("sd_assign", {
      p_ticket_id: v.ticketId,
      p_team_id: nullableArg(v.teamId),
      p_assignee_id: nullableArg(v.assigneeId),
      p_reason: nullableArg(v.reason),
      p_expected_version: nullableArg(v.version),
    }),
  );
}

export async function changeWorkStatus(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseStatusChange(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) =>
    c.rpc("sd_set_status", {
      p_ticket_id: v.ticketId,
      p_to: v.to,
      p_reason: nullableArg(v.reason),
      p_expected_version: nullableArg(v.version),
    }),
  );
}

export async function resolveTicket(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseResolve(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) =>
    c.rpc("sd_resolve", {
      p_ticket_id: v.ticketId,
      p_solution: v.solution,
      p_expected_version: nullableArg(v.version),
    }),
  );
}

export async function closeTicket(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseVersioned(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) =>
    c.rpc("sd_close", { p_ticket_id: v.ticketId, p_expected_version: nullableArg(v.version) }),
  );
}

export async function escalateTicket(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseEscalate(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) =>
    c.rpc("sd_escalate", {
      p_ticket_id: v.ticketId,
      p_to_level: v.level,
      p_reason: v.reason,
      p_expected_version: nullableArg(v.version),
    }),
  );
}

export async function agentReply(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseSupportMessage(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) => c.rpc("sd_agent_reply", { p_ticket_id: v.ticketId, p_body: v.body }));
}

export async function addInternalNote(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseSupportMessage(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) => c.rpc("sd_add_note", { p_ticket_id: v.ticketId, p_body: v.body }));
}

export async function staffReopen(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseTicketReason(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) => c.rpc("sd_staff_reopen", { p_ticket_id: v.ticketId, p_reason: v.reason }));
}

export async function staffCancel(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseTicketReason(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) => c.rpc("sd_staff_cancel", { p_ticket_id: v.ticketId, p_reason: v.reason }));
}

export async function linkIncident(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseLink(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) =>
    c.rpc("sd_link_incident", {
      p_ticket_id: v.ticketId,
      p_parent_id: v.parentId,
      p_reason: nullableArg(v.reason),
    }),
  );
}

// ---------------------------------------------------------------------------------------------
// Base de conhecimento (gestão)
// ---------------------------------------------------------------------------------------------

export type KbStaffArticle = {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly body: string;
  readonly product: string;
  readonly visibility: string;
  readonly status: string;
  readonly authorName: string | null;
  readonly isAuthor: boolean;
  readonly reviewNote: string | null;
  readonly version: number;
  readonly updatedAt: string;
};

export async function listKbStaff(): Promise<Outcome<KbStaffArticle[]>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("sd_kb_staff_list");
  if (error) return fail(error);
  return ok(
    (data ?? []).map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      body: row.body,
      product: row.product,
      visibility: row.visibility,
      status: row.status,
      authorName: row.author_name ?? null,
      isAuthor: row.is_author,
      reviewNote: row.review_note ?? null,
      version: row.version,
      updatedAt: row.updated_at,
    })),
  );
}

export async function saveKbArticle(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseKbArticle(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) =>
    c.rpc("sd_kb_save", {
      p_id: nullableArg(v.id),
      p_slug: v.slug,
      p_title: v.title,
      p_body: v.body,
      p_product: v.product,
      p_visibility: v.visibility,
    }),
  );
}

export async function submitKbArticle(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseKbId(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  return exec((c) => c.rpc("sd_kb_submit", { p_id: parsed.value.id }));
}

export async function reviewKbArticle(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseKbReview(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) =>
    c.rpc("sd_kb_review", { p_id: v.id, p_approve: v.approve, p_note: nullableArg(v.note) }),
  );
}

export async function archiveKbArticle(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseKbArchive(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) => c.rpc("sd_kb_archive", { p_id: v.id, p_reason: v.reason }));
}

// ---------------------------------------------------------------------------------------------
// Configuração (sd_admin ou admin)
// ---------------------------------------------------------------------------------------------

export type ConfigService = {
  readonly code: string;
  readonly product: string;
  readonly name: string;
  readonly description: string;
  readonly defaultTeamId: string | null;
  readonly teamName: string | null;
  readonly active: boolean;
};

export type PolicyRow = {
  readonly policyId: string;
  readonly tier: string;
  readonly version: number;
  readonly isCurrent: boolean;
  readonly pause: boolean;
  readonly priority: string;
  readonly frAmount: number;
  readonly frUnit: string;
  readonly resAmount: number | null;
  readonly resUnit: string | null;
};

export type CalendarView = {
  readonly code: string;
  readonly name: string;
  readonly timezone: string;
  readonly workStart: string;
  readonly workEnd: string;
  readonly holidays: { day: string; name: string }[];
};

export type AccountSupportRow = {
  readonly accountId: string;
  readonly accountName: string;
  readonly tier: string;
  readonly calendarCode: string;
  readonly configured: boolean;
};

function toHolidays(value: Json): { day: string; name: string }[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(asRow)
    .filter((row) => s(row, "day") && s(row, "name"))
    .map((row) => ({ day: s(row, "day") as string, name: s(row, "name") as string }));
}

/** Configuração completa; sem permissão → `null` (PT404 neutro). */
export async function getSupportConfiguration(): Promise<
  Outcome<{
    services: ConfigService[];
    policies: PolicyRow[];
    calendars: CalendarView[];
    accounts: AccountSupportRow[];
    teams: AgentTeam[];
  } | null>
> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const [services, policies, calendars, accounts, teams] = await Promise.all([
    client.rpc("sd_admin_services"),
    client.rpc("sd_sla_policies"),
    client.rpc("sd_calendars_overview"),
    client.rpc("sd_admin_account_support"),
    client.rpc("sd_teams"),
  ]);
  for (const result of [services, policies, calendars, accounts, teams]) {
    if (result.error) return result.error.code === "PT404" ? ok(null) : fail(result.error);
  }
  return ok({
    services: (services.data ?? []).map((row) => ({
      code: row.code,
      product: row.product,
      name: row.name,
      description: row.description,
      defaultTeamId: row.default_team_id ?? null,
      teamName: row.team_name ?? null,
      active: row.active,
    })),
    policies: (policies.data ?? []).map((row) => ({
      policyId: row.policy_id,
      tier: row.tier,
      version: row.version,
      isCurrent: row.is_current,
      pause: row.pause_on_customer_wait,
      priority: row.priority,
      frAmount: row.first_response_amount,
      frUnit: row.first_response_unit,
      resAmount: row.resolution_amount ?? null,
      resUnit: row.resolution_unit ?? null,
    })),
    calendars: (calendars.data ?? []).map((row) => ({
      code: row.code,
      name: row.name,
      timezone: row.timezone,
      workStart: row.work_start,
      workEnd: row.work_end,
      holidays: toHolidays(row.holidays),
    })),
    accounts: (accounts.data ?? []).map((row) => ({
      accountId: row.account_id,
      accountName: row.account_name,
      tier: row.tier,
      calendarCode: row.calendar_code,
      configured: row.configured,
    })),
    teams: (teams.data ?? []).map((row) => ({ ...row })),
  });
}

export async function upsertSupportService(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseServiceConfig(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) =>
    c.rpc("sd_admin_upsert_service", {
      p_code: v.code,
      p_product: v.product,
      p_name: v.name,
      p_description: v.description,
      p_default_team_id: nullableArg(v.defaultTeamId),
      p_active: v.active,
    }),
  );
}

export async function publishSlaPolicy(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseSlaPolicy(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) =>
    c.rpc("sd_admin_publish_sla_policy", {
      p_tier: v.tier,
      p_targets: v.targets as unknown as Json,
      p_pause_on_customer_wait: v.pause,
      p_note: nullableArg(v.note),
    }),
  );
}

export async function addHoliday(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseHoliday(raw, { withName: true });
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) =>
    c.rpc("sd_admin_add_holiday", { p_calendar: v.calendar, p_day: v.day, p_name: v.name }),
  );
}

export async function removeHoliday(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseHoliday(raw, { withName: false });
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) => c.rpc("sd_admin_remove_holiday", { p_calendar: v.calendar, p_day: v.day }));
}

export async function setAccountSupport(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseAccountSupport(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const v = parsed.value;
  return exec((c) =>
    c.rpc("sd_admin_set_account_support", {
      p_account_id: v.accountId,
      p_tier: v.tier,
      p_calendar: v.calendar,
    }),
  );
}
