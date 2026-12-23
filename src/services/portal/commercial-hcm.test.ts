import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Result = { data: unknown; error: unknown };

/** Cliente Supabase FALSO: só RPCs; regista as chamadas e devolve o resultado por função. */
const fake = vi.hoisted(() => ({
  rpc: {} as Record<string, Result>,
  rpcCalls: [] as { fn: string; args: Record<string, unknown> | undefined }[],
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    rpc: async (fn: string, args?: Record<string, unknown>) => {
      fake.rpcCalls.push({ fn, args });
      return fake.rpc[fn] ?? { data: null, error: null };
    },
  }),
}));

import { hcmCatalog } from "@/content/catalog/hcm";
import { simulationToParams, snapshotOf } from "@/domain/portal/commercial-hcm";

import {
  getMyCommercial,
  listCommercialDemos,
  requestDemo,
  requestProposal,
  setCommercialDemo,
  submitFeedback,
} from "./commercial-hcm";

// Valores FICTÍCIOS.
const ORG = "00000000-0000-4000-8000-0000000000c1";
const TICKET = "00000000-0000-4000-8000-00000000000a";

beforeEach(() => {
  fake.rpc = {};
  fake.rpcCalls = [];
  vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_ficticia_teste_000");
});

afterEach(() => vi.unstubAllEnvs());

const simulation = {
  market: "ao" as const,
  employees: 85,
  cycle: "annual" as const,
  storageId: null,
  supportId: "standard",
  testEnvironment: false,
  implementationId: "self-service",
  migration: false,
  trainingId: null,
};

describe("cliente", () => {
  it("portal desligado → indisponível sem chamar a base", async () => {
    vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "");
    const result = await requestDemo(ORG, {
      country: "AO",
      employees: "10",
      period: "tarde",
      message: "Mensagem com detalhe suficiente.",
    });
    expect(result).toMatchObject({ ok: false, error: { kind: "unavailable" } });
    expect(fake.rpcCalls).toEqual([]);
  });

  it("pedido de DEMO usa a organização activa e devolve a referência G1", async () => {
    fake.rpc.wc_request_demo = { data: { id: TICKET, reference: "KG-2026-000001" }, error: null };
    const result = await requestDemo(ORG, {
      country: "BR",
      employees: "40",
      period: "tarde",
      preferredFrom: "",
      message: "Mensagem com detalhe suficiente.",
    });
    expect(result).toEqual({ ok: true, value: { ticketId: TICKET, reference: "KG-2026-000001" } });
    expect(fake.rpcCalls[0]).toEqual({
      fn: "wc_request_demo",
      args: {
        p_account_id: ORG,
        p_country: "BR",
        p_employees: 40,
        p_preferred_period: "tarde",
        p_preferred_from: null,
        p_message: "Mensagem com detalhe suficiente.",
      },
    });
  });

  it("dados inválidos não chegam à base", async () => {
    const result = await requestDemo(ORG, { country: "XX" });
    expect(result.ok).toBe(false);
    expect(fake.rpcCalls).toEqual([]);
  });

  it("pedido de proposta envia o instantâneo RECALCULADO pelo catálogo", async () => {
    fake.rpc.wc_request_proposal = {
      data: { id: TICKET, reference: "KG-2026-000002" },
      error: null,
    };
    const result = await requestProposal(ORG, {
      ...simulationToParams(simulation),
      message: "Pedimos proposta formal.",
      first_year: "1",
    });
    expect(result.ok).toBe(true);
    expect(fake.rpcCalls[0]?.args?.p_simulation).toEqual(snapshotOf(hcmCatalog, simulation));
  });

  it("acompanhamento: PT404 neutro → sem painel (pedido não comercial)", async () => {
    fake.rpc.wc_my_commercial = { data: null, error: { code: "PT404", message: "x" } };
    expect(await getMyCommercial(TICKET)).toEqual({ ok: true, value: null });
  });

  it("acompanhamento: lê DEMO, simulação, avaliação e eventos", async () => {
    fake.rpc.wc_my_commercial = {
      data: {
        demo: {
          status: "agendado",
          country: "AO",
          employees: 85,
          preferred_period: "manha",
          preferred_from: null,
          scheduled_at: "2027-01-10T09:00:00+00:00",
          schedule_note: null,
          environment: "sintetico",
          status_reason: null,
        },
        simulation: null,
        feedback: null,
        can_rate: false,
        events: [
          {
            kind: "demo_requested",
            to_status: "pedido",
            reason: null,
            created_at: "2026-12-22T10:00:00+00:00",
          },
        ],
      },
      error: null,
    };
    const result = await getMyCommercial(TICKET);
    expect(result).toMatchObject({
      ok: true,
      value: { demo: { status: "agendado" }, canRate: false, events: [{ kind: "demo_requested" }] },
    });
  });

  it("avaliação: nota da DEMO só quando é DEMO", async () => {
    await submitFeedback({ ticketId: TICKET, product: "4", service: "5", demo: "3" }, false);
    expect(fake.rpcCalls[0]?.args).toMatchObject({ p_demo: null, p_product: 4, p_service: 5 });
  });

  it("avaliação repetida → conflito traduzido", async () => {
    fake.rpc.wc_submit_feedback = {
      data: null,
      error: { code: "PT409", message: "already_rated" },
    };
    const result = await submitFeedback({ ticketId: TICKET, product: "4", service: "5" }, false);
    expect(result).toMatchObject({ ok: false, error: { reason: "already_rated" } });
  });
});

describe("consola comercial", () => {
  it("lista com filtro e ignora linhas malformadas", async () => {
    fake.rpc.wc_admin_demos = {
      data: [
        {
          ticket_id: TICKET,
          reference: "KG-2026-000001",
          status: "pedido",
          version: 1,
          organization: "Org",
        },
        { ticket_id: TICKET, status: "desconhecido", version: 1 },
      ],
      error: null,
    };
    const result = await listCommercialDemos("pedido");
    expect(result.ok && result.value.length).toBe(1);
    expect(fake.rpcCalls[0]).toEqual({ fn: "wc_admin_demos", args: { p_status: "pedido" } });
  });

  it("sem papel comercial → PT404 neutro", async () => {
    fake.rpc.wc_admin_demos = {
      data: null,
      error: { code: "PT404", message: "not_found_or_forbidden" },
    };
    expect(await listCommercialDemos(null)).toMatchObject({
      ok: false,
      error: { kind: "not_found" },
    });
  });

  it("agendamento com versão optimista", async () => {
    fake.rpc.wc_admin_set_demo = { data: { status: "agendado", version: 3 }, error: null };
    const result = await setCommercialDemo({
      ticketId: TICKET,
      from: "aprovado",
      country: "BR",
      to: "agendado",
      scheduledAt: "2027-01-10T09:00",
      version: "2",
    });
    expect(result).toEqual({ ok: true, value: { status: "agendado", version: 3 } });
    expect(fake.rpcCalls[0]?.args).toEqual({
      p_ticket_id: TICKET,
      p_to: "agendado",
      p_reason: null,
      p_scheduled_at: "2027-01-10T12:00:00.000Z",
      p_note: null,
      p_expected_version: 2,
    });
  });

  it("conflito de versão traduzido", async () => {
    fake.rpc.wc_admin_set_demo = {
      data: null,
      error: { code: "PT409", message: "version_conflict" },
    };
    const result = await setCommercialDemo({ ticketId: TICKET, from: "pedido", to: "aprovado" });
    expect(result).toMatchObject({ ok: false, error: { reason: "version_conflict" } });
  });
});
