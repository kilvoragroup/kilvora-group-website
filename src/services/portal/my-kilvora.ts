import "server-only";

import type { MemberRole } from "@/domain/portal/types";
import {
  type Organization,
  parseCapacityRequest,
  parseInvitation,
  parseInvitationId,
  parseMemberRemoval,
  parseMemberTicketAccess,
  parseNewOrganization,
  parseTicketReference,
} from "@/domain/portal/my-kilvora";
import { uuidSchema } from "@/domain/portal/schemas";

import type { Outcome } from "./client-portal";
import { UNAVAILABLE, fail, invalid, ok, openClient } from "./outcome";

/**
 * Casos de uso MY KILVORA do cliente (M5 / KG-G1): organizações, convites, serviços sintéticos,
 * ampliação de capacidade, documentos (registo) e notificações.
 *
 * - Quem chama já verificou o cliente na DAL e resolveu a organização activa no servidor
 *   (`getActiveOrganization`), validada contra `my_organizations()`.
 * - Tudo passa por RPCs SECURITY DEFINER da M5, que voltam a verificar a associação activa
 *   (revogação efectiva) e o papel (titular/membro). As tabelas novas não estão expostas.
 * - Devolvem sempre um `Outcome`; nunca lançam por erros esperados.
 */

const isUuid = (value: string) => uuidSchema.safeParse(value).success;

// ---------------------------------------------------------------------------------------------
// Organizações e membros
// ---------------------------------------------------------------------------------------------

/** Associações activas do próprio (titular primeiro). Fonte única do selector. */
export async function listMyOrganizations(): Promise<Outcome<Organization[]>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("my_organizations");
  if (error) return fail(error);
  return ok(
    (data ?? []).map((row) => ({
      id: row.account_id,
      name: row.name,
      role: row.member_role,
      country: row.country,
      sector: row.sector,
    })),
  );
}

export async function createOrganization(
  raw: Record<string, unknown>,
): Promise<Outcome<{ id: string }>> {
  const parsed = parseNewOrganization(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("create_organization", {
    p_name: parsed.value.name,
    p_country: parsed.value.country ?? undefined,
    p_sector: parsed.value.sector ?? undefined,
  });
  if (error) return fail(error);
  if (typeof data !== "string" || !isUuid(data)) return fail(null);
  return ok({ id: data });
}

export type MemberView = {
  readonly userId: string;
  readonly fullName: string | null;
  readonly role: MemberRole;
  readonly joinedAt: string;
  readonly isSelf: boolean;
  /** Vê todos os pedidos da organização (titular, ou membro autorizado expressamente). */
  readonly canViewAllTickets: boolean;
};

export type InvitationView = {
  readonly id: string;
  readonly email: string;
  readonly state: "pendente" | "aceite" | "recusado" | "revogado" | "expirado";
  readonly createdAt: string;
  readonly expiresAt: string;
};

const INVITATION_STATES = new Set(["pendente", "aceite", "recusado", "revogado", "expirado"]);

/** Membros e convites da organização (só o titular; a base recusa os restantes). */
export async function getOrganizationAdministration(
  accountId: string,
): Promise<Outcome<{ members: MemberView[]; invitations: InvitationView[] }>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const [members, invitations] = await Promise.all([
    client.rpc("account_members_overview", { p_account_id: accountId }),
    client.rpc("account_invitations_overview", { p_account_id: accountId }),
  ]);
  if (members.error) return fail(members.error);
  if (invitations.error) return fail(invitations.error);
  return ok({
    members: (members.data ?? []).map((row) => ({
      userId: row.user_id,
      fullName: row.full_name,
      role: row.member_role,
      joinedAt: row.joined_at,
      isSelf: row.is_self,
      canViewAllTickets: row.can_view_all_tickets,
    })),
    invitations: (invitations.data ?? [])
      .filter((row) => INVITATION_STATES.has(row.state))
      .map((row) => ({
        id: row.id,
        email: row.email,
        state: row.state as InvitationView["state"],
        createdAt: row.created_at,
        expiresAt: row.expires_at,
      })),
  });
}

export async function inviteMember(
  accountId: string,
  raw: Record<string, unknown>,
): Promise<Outcome<{ id: string }>> {
  const parsed = parseInvitation(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("invite_account_member", {
    p_account_id: accountId,
    p_email: parsed.value.email,
  });
  if (error) return fail(error);
  if (typeof data !== "string") return fail(null);
  return ok({ id: data });
}

export async function revokeInvitation(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseInvitationId(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("revoke_account_invitation", {
    p_invitation_id: parsed.value.invitationId,
  });
  return error ? fail(error) : ok(null);
}

/**
 * Remove um membro (titular) ou sai da organização (o próprio membro). O titular nunca sai
 * (`titular_cannot_leave`). A organização é sempre a activa, resolvida no servidor.
 */
export async function removeMember(
  accountId: string,
  raw: Record<string, unknown>,
): Promise<Outcome<null>> {
  const parsed = parseMemberRemoval(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("remove_account_member", {
    p_account_id: accountId,
    p_user_id: parsed.value.userId,
  });
  return error ? fail(error) : ok(null);
}

/** Autorização expressa do titular para um membro ver todos os pedidos (G1.R). */
export async function setMemberTicketAccess(
  accountId: string,
  raw: Record<string, unknown>,
): Promise<Outcome<null>> {
  const parsed = parseMemberTicketAccess(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("set_member_ticket_access", {
    p_account_id: accountId,
    p_user_id: parsed.value.userId,
    p_allowed: parsed.value.allowed,
  });
  return error ? fail(error) : ok(null);
}

export type MyInvitation = {
  readonly id: string;
  readonly accountName: string;
  readonly expiresAt: string;
};

/** Convites recebidos pelo e-mail verificado da sessão (sem envio de e-mail no G1). */
export async function listMyInvitations(): Promise<Outcome<MyInvitation[]>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("my_account_invitations");
  if (error) return fail(error);
  return ok(
    (data ?? []).map((row) => ({
      id: row.id,
      accountName: row.account_name,
      expiresAt: row.expires_at,
    })),
  );
}

export async function acceptInvitation(
  raw: Record<string, unknown>,
): Promise<Outcome<{ accountId: string }>> {
  const parsed = parseInvitationId(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("accept_account_invitation", {
    p_invitation_id: parsed.value.invitationId,
  });
  if (error) return fail(error);
  if (typeof data !== "string" || !isUuid(data)) return fail(null);
  return ok({ accountId: data });
}

export async function declineInvitation(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseInvitationId(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("decline_account_invitation", {
    p_invitation_id: parsed.value.invitationId,
  });
  return error ? fail(error) : ok(null);
}

// ---------------------------------------------------------------------------------------------
// Serviços (catálogo e subscrições SINTÉTICOS) e ampliação de capacidade
// ---------------------------------------------------------------------------------------------

export type CatalogEntry = {
  readonly code: string;
  readonly product: string;
  readonly name: string;
  readonly description: string;
  readonly unit: string;
};

export type SubscriptionView = {
  readonly id: string;
  readonly serviceName: string;
  readonly product: string;
  readonly unit: string;
  readonly plan: string;
  readonly total: number;
  readonly used: number;
  readonly status: string;
  readonly startsOn: string;
  readonly pendingRequest: boolean;
  readonly synthetic: boolean;
};

export type CapacityRequestView = {
  readonly id: string;
  readonly serviceName: string;
  readonly currentTotal: number;
  readonly requestedTotal: number;
  readonly status: string;
  readonly ticketId: string;
  readonly reference: string;
  readonly createdAt: string;
};

/**
 * Serviços da organização activa. Os pedidos de ampliação são pedidos comerciais do titular:
 * só se lêem com `isOwner` (a base recusa os restantes desde a G1.R).
 */
export async function getServicesOverview(
  accountId: string,
  isOwner: boolean,
): Promise<
  Outcome<{
    catalog: CatalogEntry[];
    subscriptions: SubscriptionView[];
    requests: CapacityRequestView[];
  }>
> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const [catalog, subscriptions, requests] = await Promise.all([
    client.rpc("service_catalog_list"),
    client.rpc("account_subscriptions_list", { p_account_id: accountId }),
    isOwner
      ? client.rpc("account_capacity_requests", { p_account_id: accountId })
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (catalog.error) return fail(catalog.error);
  if (subscriptions.error) return fail(subscriptions.error);
  if (requests.error) return fail(requests.error);
  return ok({
    // Defesa em profundidade: só entradas marcadas como sintéticas (a base já o garante).
    catalog: (catalog.data ?? [])
      .filter((row) => row.synthetic)
      .map((row) => ({
        code: row.code,
        product: row.product,
        name: row.name,
        description: row.description,
        unit: row.unit,
      })),
    subscriptions: (subscriptions.data ?? []).map((row) => ({
      id: row.id,
      serviceName: row.service_name,
      product: row.product,
      unit: row.unit,
      plan: row.plan,
      total: row.licenses_total,
      used: row.licenses_used,
      status: row.status,
      startsOn: row.starts_on,
      pendingRequest: row.pending_request,
      synthetic: row.synthetic,
    })),
    requests: (requests.data ?? []).map((row) => ({
      id: row.id,
      serviceName: row.service_name,
      currentTotal: row.current_total,
      requestedTotal: row.requested_total,
      status: row.status,
      ticketId: row.ticket_id,
      reference: row.reference,
      createdAt: row.created_at,
    })),
  });
}

/** Pedido de ampliação (só titular): cria um pedido comercial ligado (CP03 + CP04). */
export async function requestCapacity(
  raw: Record<string, unknown>,
): Promise<Outcome<{ ticketId: string; reference: string }>> {
  const parsed = parseCapacityRequest(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("request_capacity_increase", {
    p_subscription_id: parsed.value.subscriptionId,
    p_requested_total: parsed.value.requestedTotal,
    p_justification: parsed.value.justification,
  });
  if (error) return fail(error);
  const value = data as { ticket_id?: unknown; reference?: unknown } | null;
  if (!value || typeof value.ticket_id !== "string" || typeof value.reference !== "string") {
    return fail(null);
  }
  return ok({ ticketId: value.ticket_id, reference: value.reference });
}

// ---------------------------------------------------------------------------------------------
// Documentos (registo; D-4: nenhum ficheiro no G1)
// ---------------------------------------------------------------------------------------------

export type DocumentView = {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly visibility: string;
  readonly createdAt: string;
  readonly fileAvailable: boolean;
};

export async function listDocuments(accountId: string): Promise<Outcome<DocumentView[]>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("account_documents_list", { p_account_id: accountId });
  if (error) return fail(error);
  return ok(
    (data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      category: row.category,
      visibility: row.visibility,
      createdAt: row.created_at,
      fileAvailable: row.file_available,
    })),
  );
}

// ---------------------------------------------------------------------------------------------
// Notificações (derivadas das mensagens e mudanças de estado visíveis ao cliente)
// ---------------------------------------------------------------------------------------------

export type NotificationView = {
  readonly kind: "mensagem" | "estado" | "reaberto";
  readonly ticketId: string;
  readonly reference: string;
  readonly subject: string;
  readonly occurredAt: string;
  readonly unread: boolean;
};

const NOTIFICATION_KINDS = new Set(["mensagem", "estado", "reaberto"]);

export async function listNotifications(limit = 30): Promise<Outcome<NotificationView[]>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("my_notifications", { p_limit: limit });
  if (error) return fail(error);
  return ok(
    (data ?? [])
      .filter((row) => NOTIFICATION_KINDS.has(row.kind))
      .map((row) => ({
        kind: row.kind as NotificationView["kind"],
        ticketId: row.ticket_id,
        reference: row.reference,
        subject: row.subject,
        occurredAt: row.occurred_at,
        unread: row.unread,
      })),
  );
}

/** Marca como lidas todas as notificações (sem `ticketId`) ou as de um pedido. */
export async function markNotificationsRead(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseTicketReference(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("mark_notifications_read", {
    p_ticket_id: parsed.value.ticketId ?? undefined,
  });
  return error ? fail(error) : ok(null);
}
