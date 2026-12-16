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
  createSupportTicket,
  getClientSupportTicket,
  getKnowledgeArticle,
  listMySupportTickets,
  rateSupport,
  replySupport,
} from "./support";
import {
  assignTicket,
  getAgentContext,
  getStaffSupportTicket,
  getSupportConfiguration,
  publishSlaPolicy,
  toDashboard,
  triageTicket,
} from "./support-agent";

// Valores FICTÍCIOS.
const ORG = "00000000-0000-4000-8000-0000000000c1";
const TICKET = "00000000-0000-4000-8000-00000000000a";
const KEY = "00000000-0000-4000-8000-00000000000b";

beforeEach(() => {
  fake.rpc = {};
  fake.rpcCalls = [];
  fake.factoryCalls = 0;
  vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_ficticia_teste_000");
});

afterEach(() => vi.unstubAllEnvs());

const newTicket = {
  serviceCode: "hcm_suporte",
  kind: "incidente",
  category: "",
  subject: "Erro no fecho",
  description: "O fecho do período falha sempre.",
  impact: "alto",
  urgency: "media",
  idempotencyKey: KEY,
};

describe("portal de suporte do cliente", () => {
  it("interruptor desligado → indisponível, sem cliente Supabase", async () => {
    vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "");
    const results = await Promise.all([
      listMySupportTickets(ORG),
      createSupportTicket(ORG, newTicket),
      getAgentContext(),
    ]);
    for (const result of results) {
      expect(result).toMatchObject({ ok: false, error: { kind: "unavailable" } });
    }
    expect(fake.factoryCalls).toBe(0);
  });

  it("abertura usa a organização activa indicada pelo servidor e NULL na categoria", async () => {
    fake.rpc.sd_create_ticket = {
      data: { id: TICKET, reference: "SD-2026-000001", priority: "P2", created: true },
      error: null,
    };
    const result = await createSupportTicket(ORG, { ...newTicket, accountId: "forjado" });
    expect(result).toEqual({
      ok: true,
      value: { id: TICKET, reference: "SD-2026-000001", created: true },
    });
    expect(fake.rpcCalls[0]).toMatchObject({
      fn: "sd_create_ticket",
      args: { p_account_id: ORG, p_category: null, p_idempotency_key: KEY },
    });
  });

  it("entrada inválida não chega à base", async () => {
    const result = await createSupportTicket(ORG, { ...newTicket, subject: "" });
    expect(result).toMatchObject({ ok: false, issues: { subject: "subject" } });
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("erro da base traduzido sem divulgar detalhes", async () => {
    fake.rpc.sd_create_ticket = {
      data: null,
      error: { code: "PT429", message: "rate_limited", details: "segredo" },
    };
    const result = await createSupportTicket(ORG, newTicket);
    expect(result).toMatchObject({
      ok: false,
      error: { kind: "rate_limited", reason: "rate_limited" },
    });
    expect(JSON.stringify(result)).not.toContain("segredo");
  });

  it("detalhe: id inválido ou PT404 → null neutro", async () => {
    expect(await getClientSupportTicket("abc")).toEqual({ ok: true, value: null });
    expect(fake.rpcCalls).toHaveLength(0);
    fake.rpc.sd_client_ticket = { data: null, error: { code: "PT404", message: "x" } };
    expect(await getClientSupportTicket(TICKET)).toEqual({ ok: true, value: null });
  });

  it("detalhe: só lê os campos públicos devolvidos pela RPC", async () => {
    fake.rpc.sd_client_ticket = {
      data: {
        id: TICKET,
        reference: "SD-2026-000001",
        status: "em_tratamento",
        subject: "Erro",
        can_reply: true,
        can_rate: false,
        assignee_id: "nunca-devolvido",
      },
      error: null,
    };
    fake.rpc.sd_public_messages = {
      data: [
        {
          id: 1,
          from_staff: true,
          is_own: false,
          author_name: null,
          body: "Olá",
          created_at: "2026-12-16T10:00:00Z",
        },
      ],
      error: null,
    };
    const result = await getClientSupportTicket(TICKET);
    expect(result.ok && result.value?.ticket).toMatchObject({
      status: "em_tratamento",
      canReply: true,
    });
    expect(result.ok && result.value?.ticket).not.toHaveProperty("assigneeId");
    expect(result.ok && result.value?.messages[0]).toMatchObject({
      fromStaff: true,
      authorName: null,
    });
  });

  it("resposta e avaliação passam pelas RPCs com os argumentos validados", async () => {
    expect(await replySupport({ ticketId: TICKET, body: "  Obrigado  " })).toEqual({
      ok: true,
      value: null,
    });
    expect(await rateSupport({ ticketId: TICKET, rating: "4", comment: "" })).toEqual({
      ok: true,
      value: null,
    });
    expect(fake.rpcCalls).toEqual([
      { fn: "sd_client_reply", args: { p_ticket_id: TICKET, p_body: "Obrigado" } },
      { fn: "sd_submit_survey", args: { p_ticket_id: TICKET, p_rating: 4, p_comment: null } },
    ]);
  });

  it("artigo com slug inválido não consulta a base; PT404 → null", async () => {
    expect(await getKnowledgeArticle("../x")).toEqual({ ok: true, value: null });
    expect(fake.rpcCalls).toHaveLength(0);
    fake.rpc.sd_kb_article = { data: null, error: { code: "PT404", message: "x" } };
    expect(await getKnowledgeArticle("artigo-interno")).toEqual({ ok: true, value: null });
  });
});

describe("Agent Workspace", () => {
  it("sem papel de suporte (PT404) → contexto null", async () => {
    fake.rpc.sd_agent_context = { data: null, error: { code: "PT404", message: "x" } };
    expect(await getAgentContext()).toEqual({ ok: true, value: null });
  });

  it("contexto do agente interpretado", async () => {
    fake.rpc.sd_agent_context = {
      data: {
        level: 2,
        is_manager: false,
        is_config_admin: false,
        teams: [{ id: ORG, code: "sd-hcm", name: "HCM", product: "hcm" }],
      },
      error: null,
    };
    expect(await getAgentContext()).toEqual({
      ok: true,
      value: {
        level: 2,
        isManager: false,
        isConfigAdmin: false,
        teams: [{ id: ORG, code: "sd-hcm", name: "HCM", product: "hcm" }],
      },
    });
  });

  it("triagem e atribuição enviam NULL para opcionais e a versão optimista", async () => {
    await triageTicket({
      ticketId: TICKET,
      impact: "alto",
      urgency: "alta",
      priority: "",
      reason: "",
      version: "4",
    });
    await assignTicket({ ticketId: TICKET, teamId: "", assigneeId: KEY, reason: "", version: "" });
    expect(fake.rpcCalls).toEqual([
      {
        fn: "sd_triage",
        args: {
          p_ticket_id: TICKET,
          p_impact: "alto",
          p_urgency: "alta",
          p_priority: null,
          p_reason: null,
          p_expected_version: 4,
        },
      },
      {
        fn: "sd_assign",
        args: {
          p_ticket_id: TICKET,
          p_team_id: null,
          p_assignee_id: KEY,
          p_reason: null,
          p_expected_version: null,
        },
      },
    ]);
  });

  it("conflito de versão é traduzido", async () => {
    fake.rpc.sd_triage = { data: null, error: { code: "PT409", message: "version_conflict" } };
    expect(await triageTicket({ ticketId: TICKET, impact: "alto", urgency: "alta" })).toMatchObject(
      {
        ok: false,
        error: { kind: "conflict", reason: "version_conflict" },
      },
    );
  });

  it("detalhe fora do âmbito → null", async () => {
    fake.rpc.sd_staff_ticket = { data: null, error: { code: "PT404", message: "x" } };
    expect(await getStaffSupportTicket(TICKET)).toEqual({ ok: true, value: null });
  });

  it("indicadores com denominadores explícitos", () => {
    const d = toDashboard({
      backlog: 3,
      open_overdue: 1,
      by_priority: { P1: 1, P3: 2 },
      first_response: { count: 2, median_minutes: 30, p90_minutes: 54 },
      resolution: { count: 0, median_minutes: null, p90_minutes: null },
      sla: { eligible: 4, met: 3, compliance_pct: 75 },
      csat: {
        responses: 2,
        positive: 1,
        csat_pct: 50,
        eligible_resolutions: 2,
        response_rate_pct: 100,
      },
    });
    expect(d).toMatchObject({
      backlog: 3,
      byPriority: { P1: 1, P3: 2 },
      resolution: { median: null },
      sla: { eligible: 4, met: 3, pct: 75 },
      csat: { responses: 2, eligible: 2, rate: 100 },
    });
  });

  it("publicação de política envia o JSON de metas esperado pela RPC", async () => {
    const raw: Record<string, string> = { tier: "premium", pause: "true", note: "v2" };
    for (const p of ["P1", "P2", "P3", "P4"]) {
      raw[`${p}_fr_amount`] = "2";
      raw[`${p}_fr_unit`] = "horas_uteis";
    }
    await publishSlaPolicy(raw);
    expect(fake.rpcCalls[0]).toMatchObject({
      fn: "sd_admin_publish_sla_policy",
      args: {
        p_tier: "premium",
        p_pause_on_customer_wait: true,
        p_note: "v2",
        p_targets: { P1: { first_response: { amount: 2, unit: "horas_uteis" }, resolution: null } },
      },
    });
  });

  it("configuração sem permissão (PT404) → null", async () => {
    fake.rpc.sd_admin_services = { data: null, error: { code: "PT404", message: "x" } };
    expect(await getSupportConfiguration()).toEqual({ ok: true, value: null });
  });
});
