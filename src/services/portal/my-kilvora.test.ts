import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Result = { data: unknown; error: unknown };

/** Cliente Supabase FALSO: só RPCs; regista as chamadas e devolve o resultado por função. */
const fake = vi.hoisted(() => ({
  rpc: {} as Record<string, Result>,
  rpcCalls: [] as { fn: string; args: Record<string, unknown> | undefined }[],
  factoryCalls: 0,
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => {
    fake.factoryCalls += 1;
    return {
      rpc: async (fn: string, args?: Record<string, unknown>) => {
        fake.rpcCalls.push({ fn, args });
        return fake.rpc[fn] ?? { data: null, error: null };
      },
    };
  },
}));

import {
  acceptInvitation,
  createOrganization,
  getOrganizationAdministration,
  getServicesOverview,
  inviteMember,
  listMyOrganizations,
  listNotifications,
  markNotificationsRead,
  removeMember,
  setMemberTicketAccess,
  requestCapacity,
} from "./my-kilvora";

// Valores FICTÍCIOS.
const ORG = "00000000-0000-4000-8000-0000000000c1";
const OTHER = "00000000-0000-4000-8000-0000000000c2";
const USER = "00000000-0000-4000-8000-000000000002";
const SUB = "00000000-0000-4000-8000-0000000000e1";
const TICKET = "00000000-0000-4000-8000-00000000000a";

beforeEach(() => {
  fake.rpc = {};
  fake.rpcCalls = [];
  fake.factoryCalls = 0;
  vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_ficticia_teste_000");
});

afterEach(() => vi.unstubAllEnvs());

describe("interruptor do portal", () => {
  it("desligado → indisponível, sem criar cliente Supabase", async () => {
    vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "");
    const results = await Promise.all([
      listMyOrganizations(),
      createOrganization({ name: "Empresa" }),
      listNotifications(),
    ]);
    for (const result of results) {
      expect(result).toMatchObject({ ok: false, error: { kind: "unavailable" } });
    }
    expect(fake.factoryCalls).toBe(0);
  });
});

describe("organizações e convites", () => {
  it("my_organizations → organizações activas na ordem da base", async () => {
    fake.rpc.my_organizations = {
      data: [
        { account_id: ORG, name: "A", member_role: "titular", country: "AO", sector: null },
        { account_id: OTHER, name: "B", member_role: "membro", country: null, sector: null },
      ],
      error: null,
    };
    const result = await listMyOrganizations();
    expect(result).toEqual({
      ok: true,
      value: [
        { id: ORG, name: "A", role: "titular", country: "AO", sector: null },
        { id: OTHER, name: "B", role: "membro", country: null, sector: null },
      ],
    });
  });

  it("criar organização: valores normalizados; resposta inesperada nunca indica sucesso", async () => {
    fake.rpc.create_organization = { data: "não-uuid", error: null };
    const result = await createOrganization({ name: " Empresa ", country: "ao", sector: "" });
    expect(result.ok).toBe(false);
    expect(fake.rpcCalls[0]).toEqual({
      fn: "create_organization",
      // Opcionais vazios são omitidos: a base aplica o DEFAULT NULL.
      args: { p_name: "Empresa", p_country: "AO", p_sector: undefined },
    });
  });

  it("convite: e-mail inválido → nenhuma RPC", async () => {
    const result = await inviteMember(ORG, { email: "x" });
    expect(result).toMatchObject({ ok: false, issues: { email: "email" } });
    expect(fake.factoryCalls).toBe(0);
  });

  it("convite: conta é a activa (do servidor), e-mail normalizado", async () => {
    fake.rpc.invite_account_member = { data: TICKET, error: null };
    await inviteMember(ORG, { email: "Ana@Example.test", accountId: OTHER });
    expect(fake.rpcCalls[0].args).toEqual({ p_account_id: ORG, p_email: "ana@example.test" });
  });

  it("aceitar convite: erro PT409 invitation_expired → motivo específico", async () => {
    fake.rpc.accept_account_invitation = {
      data: null,
      error: { code: "PT409", message: "invitation_expired", details: "interno" },
    };
    const result = await acceptInvitation({ invitationId: TICKET });
    expect(result).toMatchObject({ ok: false, error: { reason: "invitation_expired" } });
  });

  it("titular não sai: PT409 titular_cannot_leave", async () => {
    fake.rpc.remove_account_member = {
      data: null,
      error: { code: "PT409", message: "titular_cannot_leave" },
    };
    const result = await removeMember(ORG, { userId: USER });
    expect(result).toMatchObject({ ok: false, error: { reason: "titular_cannot_leave" } });
    expect(fake.rpcCalls[0].args).toEqual({ p_account_id: ORG, p_user_id: USER });
  });
});

describe("acesso dos membros aos pedidos (G1.R)", () => {
  it("membros: a autorização vem da base (titular sempre; membro só se autorizado)", async () => {
    fake.rpc.account_members_overview = {
      data: [
        {
          user_id: USER,
          full_name: "Titular",
          member_role: "titular",
          joined_at: "2026-12-01T10:00:00Z",
          is_self: true,
          can_view_all_tickets: true,
        },
        {
          user_id: OTHER,
          full_name: null,
          member_role: "membro",
          joined_at: "2026-12-02T10:00:00Z",
          is_self: false,
          can_view_all_tickets: false,
        },
      ],
      error: null,
    };
    fake.rpc.account_invitations_overview = { data: [], error: null };
    const result = await getOrganizationAdministration(ORG);
    expect(result.ok && result.value.members.map((m) => m.canViewAllTickets)).toEqual([
      true,
      false,
    ]);
  });

  it("autorizar: organização activa do servidor e decisão booleana", async () => {
    fake.rpc.set_member_ticket_access = { data: null, error: null };
    const result = await setMemberTicketAccess(ORG, { userId: OTHER, allowed: "true" });
    expect(result).toEqual({ ok: true, value: null });
    expect(fake.rpcCalls[0]).toEqual({
      fn: "set_member_ticket_access",
      args: { p_account_id: ORG, p_user_id: OTHER, p_allowed: true },
    });
  });

  it("autorizar: decisão inválida → nenhuma RPC", async () => {
    const result = await setMemberTicketAccess(ORG, { userId: OTHER, allowed: "talvez" });
    expect(result).toMatchObject({ ok: false, issues: { allowed: "required" } });
    expect(fake.factoryCalls).toBe(0);
  });

  it("autorizar: recusa neutra da base (não titular) → PT404 sem detalhe", async () => {
    fake.rpc.set_member_ticket_access = {
      data: null,
      error: { code: "PT404", message: "not_found_or_forbidden", details: "interno" },
    };
    const result = await setMemberTicketAccess(ORG, { userId: OTHER, allowed: "true" });
    expect(result).toMatchObject({ ok: false, error: { kind: "not_found" } });
  });
});

describe("serviços sintéticos e ampliação", () => {
  it("catálogo: só entradas sintéticas chegam à interface", async () => {
    fake.rpc.service_catalog_list = {
      data: [
        { code: "a", product: "hcm", name: "A", description: "", unit: "licenca", synthetic: true },
        {
          code: "b",
          product: "hcm",
          name: "B",
          description: "",
          unit: "licenca",
          synthetic: false,
        },
      ],
      error: null,
    };
    const result = await getServicesOverview(ORG, true);
    expect(result.ok && result.value.catalog.map((c) => c.code)).toEqual(["a"]);
  });

  it("membro: os pedidos de ampliação (do titular) nem são pedidos à base (G1.R)", async () => {
    fake.rpc.service_catalog_list = { data: [], error: null };
    fake.rpc.account_subscriptions_list = { data: [], error: null };
    fake.rpc.account_capacity_requests = {
      data: null,
      error: { code: "PT404", message: "not_found_or_forbidden" },
    };
    const result = await getServicesOverview(ORG, false);
    expect(result).toMatchObject({ ok: true, value: { requests: [] } });
    expect(fake.rpcCalls.map((call) => call.fn)).not.toContain("account_capacity_requests");
  });

  it("pedido de ampliação → referência do pedido comercial criado pela base", async () => {
    fake.rpc.request_capacity_increase = {
      data: { id: SUB, ticket_id: TICKET, reference: "KG-2026-000009" },
      error: null,
    };
    const result = await requestCapacity({
      subscriptionId: SUB,
      requestedTotal: "15",
      justification: "Novas contratações.",
    });
    expect(result).toEqual({ ok: true, value: { ticketId: TICKET, reference: "KG-2026-000009" } });
  });

  it("pedido de ampliação inválido → nenhuma RPC", async () => {
    const result = await requestCapacity({ subscriptionId: SUB, requestedTotal: "0" });
    expect(result.ok).toBe(false);
    expect(fake.factoryCalls).toBe(0);
  });
});

describe("notificações", () => {
  it("tipos desconhecidos descartados; marcar todas → p_ticket_id null", async () => {
    fake.rpc.my_notifications = {
      data: [
        {
          kind: "mensagem",
          ticket_id: TICKET,
          reference: "R",
          subject: "S",
          occurred_at: "t",
          unread: true,
        },
        {
          kind: "nota_interna",
          ticket_id: TICKET,
          reference: "R",
          subject: "S",
          occurred_at: "t",
          unread: true,
        },
      ],
      error: null,
    };
    const list = await listNotifications();
    expect(list.ok && list.value.map((n) => n.kind)).toEqual(["mensagem"]);
    await markNotificationsRead({});
    expect(fake.rpcCalls.at(-1)).toEqual({
      fn: "mark_notifications_read",
      // Sem pedido: argumento omitido (DEFAULT NULL na base = marcar todas).
      args: { p_ticket_id: undefined },
    });
  });
});
