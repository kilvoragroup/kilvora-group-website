import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Result = { data: unknown; error: unknown };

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

import {
  addRuleLine,
  getPartnerMfaStatus,
  listMyCommissions,
  listMyDemos,
  listMyLibrary,
  openPartnerSupport,
  requestDemo,
  submitTraining,
} from "./partner-b05";

const ID = "00000000-0000-4000-8000-0000000000a1";

beforeEach(() => {
  fake.rpc = {};
  fake.rpcCalls = [];
  vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_ficticia_teste_000");
});

afterEach(() => vi.unstubAllEnvs());

describe("KG-B05 — serviços", () => {
  it("estado do MFA: direito, aal2 e pedido de reposição em curso", async () => {
    fake.rpc.pb_mfa_status = {
      data: {
        entitled: true,
        aal2: false,
        recovery: {
          id: ID,
          status: "pedido",
          origin: "pedido",
          created_at: "2030-01-01T00:00:00Z",
        },
      },
      error: null,
    };
    const result = await getPartnerMfaStatus();
    expect(result).toMatchObject({
      ok: true,
      value: { entitled: true, aal2: false, recovery: { status: "pedido" } },
    });
  });

  it("comissões: «por apurar» nunca expõe valor, mesmo que a base o enviasse", async () => {
    fake.rpc.pb_my_commissions = {
      data: [
        {
          id: ID,
          proposal_reference: "PP-1",
          currency: "AOA",
          net_eligible: 2000,
          status: "por_apurar",
          amount: 999,
        },
        {
          id: "b",
          proposal_reference: "PP-2",
          currency: "BRL",
          net_eligible: "100.00",
          status: "apurada",
          amount: "10.00",
        },
        { id: "c", currency: "USD", status: "apurada" },
      ],
      error: null,
    };
    const result = await listMyCommissions();
    expect(result.ok && result.value).toEqual([
      expect.objectContaining({ id: ID, status: "por_apurar", amount: null, netEligible: 2000 }),
      expect.objectContaining({ id: "b", currency: "BRL", amount: 10, netEligible: 100 }),
    ]);
  });

  it("sem acesso (PT404, incluindo aal1) → null neutro nas leituras do parceiro", async () => {
    fake.rpc.pb_my_demos = {
      data: null,
      error: { code: "PT404", message: "not_found_or_forbidden" },
    };
    expect(await listMyDemos()).toEqual({ ok: true, value: null });
  });

  it("demonstração: o ambiente só aparece agendado", async () => {
    fake.rpc.pb_my_demos = {
      data: [
        {
          id: ID,
          status: "pedido",
          product: "hcm",
          environment: { name: "X", url: "https://x.example.org" },
        },
        {
          id: "b",
          status: "agendado",
          product: "hcm",
          environment: { name: "Demo", url: "https://d.example.org" },
        },
      ],
      error: null,
    };
    const result = await listMyDemos();
    expect(result.ok && result.value?.map((d) => d.environment)).toEqual([
      null,
      { name: "Demo", url: "https://d.example.org" },
    ]);
  });

  it("biblioteca: filtro de produto desconhecido é ignorado", async () => {
    fake.rpc.pb_my_library = { data: [], error: null };
    await listMyLibrary("erp");
    expect(fake.rpcCalls[0]).toEqual({ fn: "pb_my_library", args: { p_product: null } });
  });

  it("pedido de demonstração envia só campos validados", async () => {
    await requestDemo({
      product: "hcm",
      preferredAt: "2030-01-01T09:00",
      notes: "",
      partnerId: "x",
    });
    expect(fake.rpcCalls[0]).toEqual({
      fn: "pb_request_demo",
      args: {
        p_product: "hcm",
        p_opportunity_id: null,
        p_preferred_at: "2030-01-01T09:00:00.000Z",
        p_notes: null,
      },
    });
  });

  it("suporte do parceiro: a organização nunca vem do formulário", async () => {
    fake.rpc.pb_open_support = { data: { id: ID, reference: "SD-1" }, error: null };
    const result = await openPartnerSupport({
      serviceCode: "hcm_suporte",
      kind: "incidente",
      category: "",
      subject: "Erro no login",
      description: "Descrição suficiente do problema.",
      impact: "medio",
      urgency: "media",
      idempotencyKey: ID,
      accountId: "outra-organizacao",
    });
    expect(result).toEqual({ ok: true, value: { id: ID, reference: "SD-1" } });
    expect(fake.rpcCalls[0]?.args).not.toHaveProperty("p_account_id");
  });

  it("avaliação: número de respostas tem de coincidir com as perguntas", async () => {
    const bad = await submitTraining({ id: ID, questions: "2", q1: "0" });
    expect(bad.ok).toBe(false);
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("regra inválida nunca chega à base", async () => {
    const result = await addRuleLine({
      id: ID,
      product: "hcm",
      serviceCode: "hcm_starter",
      ratePct: "5",
    });
    expect(result.ok).toBe(false);
    expect(fake.rpcCalls).toHaveLength(0);
  });
});

describe("toCommissionTerms (confidencialidade comercial)", () => {
  it("mapeia só conjuntos e linhas válidos", async () => {
    const { toCommissionTerms } = await import("./partner-b05");
    const terms = toCommissionTerms([
      {
        currency: "AOA",
        version: 2,
        approved_at: "2026-12-17T10:00:00Z",
        lines: [
          { product: null, service_code: "hcm_starter", tier_min: 0, rate_pct: 10 },
          { product: "hcm", service_code: null, tier_min: "1000.00", rate_pct: "12.50" },
          { product: "x", service_code: null, tier_min: 0, rate_pct: null },
        ],
      },
      { currency: "USD", version: 1, lines: [] },
    ]);
    expect(terms).toEqual([
      {
        currency: "AOA",
        version: 2,
        approvedAt: "2026-12-17T10:00:00Z",
        lines: [
          { product: null, serviceCode: "hcm_starter", tierMin: 0, ratePct: 10 },
          { product: "hcm", serviceCode: null, tierMin: 1000, ratePct: 12.5 },
        ],
      },
    ]);
  });
});
