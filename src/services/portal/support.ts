import "server-only";

import { uuidSchema } from "@/domain/portal/schemas";
import {
  type SdStatus,
  SD_STATUSES,
  isOneOf,
  parseSupportMessage,
  parseSupportTicket,
  parseSurvey,
  parseTicketId,
  parseTicketReason,
} from "@/domain/portal/support";

import type { Outcome } from "./client-portal";
import { UNAVAILABLE, fail, invalid, nullableArg, ok, openClient } from "./outcome";

/**
 * Portal de suporte do CLIENTE (M6 / KG-G2).
 *
 * - Quem chama já verificou o cliente na DAL e resolveu a organização activa no servidor.
 * - Todas as leituras e escritas passam por RPCs `sd_*` SECURITY DEFINER, que voltam a aplicar a
 *   regra G1.R (o membro vê só os seus pedidos, salvo autorização do titular) e o isolamento
 *   entre organizações. Erros sempre traduzidos; nunca lançam por erros esperados.
 * - Anexos BLOQUEADOS: nenhuma função aceita ficheiros.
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

export type SupportService = {
  readonly code: string;
  readonly product: string;
  readonly name: string;
  readonly description: string;
};

export type SupportTicketSummary = {
  readonly id: string;
  readonly reference: string;
  readonly subject: string;
  readonly kind: string;
  readonly product: string;
  readonly serviceName: string;
  readonly priority: string;
  readonly status: SdStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type ClientSupportTicket = {
  readonly id: string;
  readonly reference: string;
  readonly subject: string;
  readonly description: string;
  readonly kind: string;
  readonly category: string | null;
  readonly product: string;
  readonly serviceName: string;
  readonly impact: string;
  readonly urgency: string;
  readonly priority: string;
  readonly status: SdStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly firstResponseDueAt: string | null;
  readonly firstRespondedAt: string | null;
  readonly resolvedAt: string | null;
  readonly resolutionSummary: string | null;
  readonly cycle: number;
  readonly isRequester: boolean;
  readonly canReply: boolean;
  readonly canCancel: boolean;
  readonly canConfirm: boolean;
  readonly canReopen: boolean;
  readonly canRate: boolean;
  readonly rated: boolean;
};

export type SupportMessage = {
  readonly id: number;
  readonly fromStaff: boolean;
  readonly isOwn: boolean;
  readonly authorName: string | null;
  readonly body: string;
  readonly createdAt: string;
};

export type ClientSupportEvent = {
  readonly type: string;
  readonly toStatus: string | null;
  readonly createdAt: string;
};

export function toClientTicket(value: unknown): ClientSupportTicket | null {
  const row = asRow(value);
  const id = s(row, "id");
  const status = s(row, "status");
  if (!id || !isOneOf(SD_STATUSES, status)) return null;
  return {
    id,
    reference: s(row, "reference") ?? "",
    subject: s(row, "subject") ?? "",
    description: s(row, "description") ?? "",
    kind: s(row, "kind") ?? "",
    category: s(row, "category"),
    product: s(row, "product") ?? "",
    serviceName: s(row, "service_name") ?? "",
    impact: s(row, "impact") ?? "",
    urgency: s(row, "urgency") ?? "",
    priority: s(row, "priority") ?? "",
    status,
    createdAt: s(row, "created_at") ?? "",
    updatedAt: s(row, "updated_at") ?? "",
    firstResponseDueAt: s(row, "first_response_due_at"),
    firstRespondedAt: s(row, "first_responded_at"),
    resolvedAt: s(row, "resolved_at"),
    resolutionSummary: s(row, "resolution_summary"),
    cycle: n(row, "cycle") ?? 1,
    isRequester: b(row, "is_requester"),
    canReply: b(row, "can_reply"),
    canCancel: b(row, "can_cancel"),
    canConfirm: b(row, "can_confirm"),
    canReopen: b(row, "can_reopen"),
    canRate: b(row, "can_rate"),
    rated: b(row, "rated"),
  };
}

export async function listSupportServices(): Promise<Outcome<SupportService[]>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("sd_service_catalog");
  if (error) return fail(error);
  return ok((data ?? []).map((row) => ({ ...row })));
}

export async function listMySupportTickets(
  accountId: string,
): Promise<Outcome<SupportTicketSummary[]>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("sd_my_tickets", { p_account_id: accountId });
  if (error) return fail(error);
  return ok(
    (data ?? [])
      .filter((row) => isOneOf(SD_STATUSES, row.status))
      .map((row) => ({
        id: row.id,
        reference: row.reference,
        subject: row.subject,
        kind: row.kind,
        product: row.product,
        serviceName: row.service_name,
        priority: row.priority,
        status: row.status as SdStatus,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
  );
}

export async function createSupportTicket(
  accountId: string,
  raw: Record<string, unknown>,
): Promise<Outcome<{ id: string; reference: string; created: boolean }>> {
  const parsed = parseSupportTicket(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const t = parsed.value;
  const { data, error } = await client.rpc("sd_create_ticket", {
    p_account_id: accountId,
    p_service_code: t.serviceCode,
    p_kind: t.kind,
    p_category: nullableArg(t.category),
    p_subject: t.subject,
    p_description: t.description,
    p_impact: t.impact,
    p_urgency: t.urgency,
    p_idempotency_key: t.idempotencyKey,
  });
  if (error) return fail(error);
  const row = asRow(data);
  const id = s(row, "id");
  const reference = s(row, "reference");
  if (!id || !isUuid(id) || !reference) return fail(null);
  return ok({ id, reference, created: b(row, "created") });
}

/** Detalhe, conversa e histórico público. Id inválido ou sem acesso → `null` (neutro). */
export async function getClientSupportTicket(id: string): Promise<
  Outcome<{
    ticket: ClientSupportTicket;
    messages: SupportMessage[];
    events: ClientSupportEvent[];
  } | null>
> {
  if (!isUuid(id)) return ok(null);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const [ticket, messages, events] = await Promise.all([
    client.rpc("sd_client_ticket", { p_ticket_id: id }),
    client.rpc("sd_public_messages", { p_ticket_id: id }),
    client.rpc("sd_client_events", { p_ticket_id: id }),
  ]);
  if (ticket.error) return ticket.error.code === "PT404" ? ok(null) : fail(ticket.error);
  if (messages.error) return fail(messages.error);
  if (events.error) return fail(events.error);
  const parsed = toClientTicket(ticket.data);
  if (!parsed) return ok(null);
  return ok({
    ticket: parsed,
    messages: (messages.data ?? []).map((row) => ({
      id: row.id,
      fromStaff: row.from_staff,
      isOwn: row.is_own,
      authorName: row.author_name ?? null,
      body: row.body,
      createdAt: row.created_at,
    })),
    events: (events.data ?? []).map((row) => ({
      type: row.event_type,
      toStatus: row.to_status ?? null,
      createdAt: row.created_at,
    })),
  });
}

export async function replySupport(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseSupportMessage(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("sd_client_reply", {
    p_ticket_id: parsed.value.ticketId,
    p_body: parsed.value.body,
  });
  return error ? fail(error) : ok(null);
}

export async function cancelSupport(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseTicketReason(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("sd_client_cancel", {
    p_ticket_id: parsed.value.ticketId,
    p_reason: parsed.value.reason,
  });
  return error ? fail(error) : ok(null);
}

export async function confirmSupport(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseTicketId(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("sd_client_confirm", { p_ticket_id: parsed.value.ticketId });
  return error ? fail(error) : ok(null);
}

export async function reopenSupport(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseTicketReason(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("sd_client_reopen", {
    p_ticket_id: parsed.value.ticketId,
    p_reason: parsed.value.reason,
  });
  return error ? fail(error) : ok(null);
}

export async function rateSupport(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseSurvey(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("sd_submit_survey", {
    p_ticket_id: parsed.value.ticketId,
    p_rating: parsed.value.rating,
    p_comment: nullableArg(parsed.value.comment),
  });
  return error ? fail(error) : ok(null);
}

// ---------------------------------------------------------------------------------------------
// Base de conhecimento (leitura) e notificações — cliente e agentes
// ---------------------------------------------------------------------------------------------

export type KbHit = {
  readonly slug: string;
  readonly title: string;
  readonly product: string;
  readonly visibility: string;
  readonly excerpt: string;
  readonly publishedAt: string;
};

export async function searchKnowledge(query: string): Promise<Outcome<KbHit[]>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const q = query.trim().slice(0, 100);
  const { data, error } = await client.rpc("sd_kb_search", q ? { p_query: q } : {});
  if (error) return fail(error);
  return ok(
    (data ?? []).map((row) => ({
      slug: row.slug,
      title: row.title,
      product: row.product,
      visibility: row.visibility,
      excerpt: row.excerpt,
      publishedAt: row.published_at,
    })),
  );
}

export type KbArticle = {
  readonly slug: string;
  readonly title: string;
  readonly body: string;
  readonly product: string;
  readonly visibility: string;
  readonly publishedAt: string;
  readonly version: number;
};

/** Artigo publicado visível a quem chama; inexistente/sem acesso → `null`. */
export async function getKnowledgeArticle(slug: string): Promise<Outcome<KbArticle | null>> {
  if (!/^[a-z0-9][a-z0-9-]{2,79}$/.test(slug)) return ok(null);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("sd_kb_article", { p_slug: slug });
  if (error) return error.code === "PT404" ? ok(null) : fail(error);
  const row = (data ?? [])[0];
  if (!row) return ok(null);
  return ok({
    slug: row.slug,
    title: row.title,
    body: row.body,
    product: row.product,
    visibility: row.visibility,
    publishedAt: row.published_at,
    version: row.version,
  });
}

export type SupportNotification = {
  readonly id: number;
  readonly kind: string;
  readonly ticketId: string | null;
  readonly reference: string | null;
  readonly createdAt: string;
  readonly unread: boolean;
};

export async function listSupportNotifications(): Promise<Outcome<SupportNotification[]>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("sd_my_notifications", { p_limit: 30 });
  if (error) return fail(error);
  return ok(
    (data ?? []).map((row) => ({
      id: row.id,
      kind: row.kind,
      ticketId: row.ticket_id ?? null,
      reference: row.reference ?? null,
      createdAt: row.created_at,
      unread: row.unread,
    })),
  );
}

export async function markSupportNotificationsRead(): Promise<Outcome<number>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("sd_mark_notifications_read", {});
  if (error) return fail(error);
  return ok(typeof data === "number" ? data : 0);
}
