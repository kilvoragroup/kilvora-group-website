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
  applyAsPartner,
  createOpportunity,
  getMyPartner,
  getOpportunity,
  getProposal,
  listMyProspects,
  registerProspect,
  setOpportunityStage,
  setProposalLine,
} from "./partner";
import {
  decideAgreement,
  getPartner,
  listConflicts,
  listPartners,
  publishPrice,
  setPartnerStatus,
  setTeamActive,
} from "./partner-admin";

// Valores FICTÍCIOS.
const PARTNER = "00000000-0000-4000-8000-0000000000a1";
const PROSPECT = "00000000-0000-4000-8000-0000000000b2";
const OPP = "00000000-0000-4000-8000-0000000000c3";
const PROP = "00000000-0000-4000-8000-0000000000d4";
const TEAM = "00000000-0000-4000-8000-0000000000e5";

const pt404 = { code: "PT404", message: "not_found_or_forbidden", details: "x", hint: "y" };

beforeEach(() => {
  fake.rpc = {};
  fake.rpcCalls = [];
  fake.factoryCalls = 0;
  vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_ficticia_teste_000");
});

afterEach(() => vi.unstubAllEnvs());

describe("Partner Portal — lado do parceiro", () => {
  it("interruptor desligado → indisponível, sem cliente Supabase", async () => {
    vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "");
    const results = await Promise.all([
      getMyPartner(),
      listMyProspects(),
      listPartners(null),
      setTeamActive({ teamId: TEAM, active: "false", reason: "Equipa extinta" }),
    ]);
    for (const result of results) {
      expect(result).toMatchObject({ ok: false, error: { kind: "unavailable" } });
    }
    expect(fake.factoryCalls).toBe(0);
  });

  it("sem registo de parceiro → null; com registo → estado tipado", async () => {
    expect(await getMyPartner()).toEqual({ ok: true, value: null });
    fake.rpc.pt_my_partner = {
      data: {
        id: PARTNER,
        display_name: "Parceira A",
        country: "AO",
        status: "activo",
        active: true,
        nda_valid: true,
        contract_valid: false,
        applied_at: "2026-12-17T10:00:00Z",
        counts: { prospects: 2, open_opportunities: 1, won: 0 },
        claims: [{ id: PROSPECT, claimed_name: "Alfa", status: "aberto", created_at: "x" }],
      },
      error: null,
    };
    const result = await getMyPartner();
    expect(result.ok && result.value).toMatchObject({
      status: "activo",
      active: true,
      contractValid: false,
      counts: { prospects: 2, openOpportunities: 1, won: 0 },
      claims: [{ claimedName: "Alfa", status: "aberto" }],
    });
  });

  it("candidatura envia NULL nos campos opcionais vazios", async () => {
    fake.rpc.pt_apply = { data: PARTNER, error: null };
    const result = await applyAsPartner({ displayName: "Parceira A", country: "AO" });
    expect(result).toEqual({ ok: true, value: PARTNER });
    expect(fake.rpcCalls[0]).toEqual({
      fn: "pt_apply",
      args: { p_display_name: "Parceira A", p_country: "AO", p_sector: null, p_presentation: null },
    });
  });

  it("validação local falha sem chamar a base", async () => {
    const result = await applyAsPartner({ displayName: "AB", country: "PT" });
    expect(result).toMatchObject({
      ok: false,
      error: { kind: "invalid_input" },
      issues: { displayName: "partnerName", country: "partnerCountry" },
    });
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("parceiro inactivo: carteira → null (PT404 neutro, sem detalhes)", async () => {
    fake.rpc.pt_my_prospects = { data: null, error: pt404 };
    expect(await listMyProspects()).toEqual({ ok: true, value: null });
  });

  it("registo de prospecto normaliza o NIF e devolve o resultado da deduplicação", async () => {
    fake.rpc.pt_register_prospect = { data: { result: "conflito", id: PROSPECT }, error: null };
    const result = await registerProspect({
      companyName: "Empresa Alfa",
      country: "AO",
      taxId: "5000-123-456",
    });
    expect(result).toEqual({ ok: true, value: { result: "conflito", id: PROSPECT } });
    expect(fake.rpcCalls[0].args).toEqual({
      p_company_name: "Empresa Alfa",
      p_country: "AO",
      p_tax_id: "5000123456",
    });
  });

  it("oportunidade: valor decimal com vírgula e erro de negócio traduzido", async () => {
    fake.rpc.pt_create_opportunity = {
      data: null,
      error: { code: "PT422", message: "nda_required" },
    };
    const result = await createOpportunity({
      prospectId: PROSPECT,
      product: "hcm",
      title: "HCM 200",
      estimatedValue: "1500,50",
    });
    expect(result).toMatchObject({ ok: false, error: { reason: "nda_required" } });
    expect(fake.rpcCalls[0].args).toMatchObject({ p_estimated_value: 1500.5 });
  });

  it("detalhe de oportunidade: id inválido ou PT404 → null; flags da base preservadas", async () => {
    expect(await getOpportunity("x")).toEqual({ ok: true, value: null });
    expect(fake.rpcCalls).toHaveLength(0);
    fake.rpc.pt_opportunity = { data: null, error: pt404 };
    expect(await getOpportunity(OPP)).toEqual({ ok: true, value: null });
    fake.rpc.pt_opportunity = {
      data: {
        id: OPP,
        reference: "OP-2026-000001",
        stage: "qualificada",
        currency: "AOA",
        is_owner: true,
        can_advance: true,
        next_stage: "em_negociacao",
        can_propose: true,
        partner_name: null,
        proposals: [{ id: PROP, reference: "PP-2026-000001", status: "rascunho", total: 0 }],
        events: [{ kind: "opportunity_created", actor_role: "parceiro", created_at: "x" }],
      },
      error: null,
    };
    const result = await getOpportunity(OPP);
    expect(result.ok && result.value).toMatchObject({
      stage: "qualificada",
      nextStage: "em_negociacao",
      canPropose: true,
      canWin: false,
      partnerName: null,
      proposals: [{ reference: "PP-2026-000001", status: "rascunho" }],
    });
  });

  it("perda exige motivo antes de chamar a base", async () => {
    const result = await setOpportunityStage({ opportunityId: OPP, to: "perdida" });
    expect(result).toMatchObject({ ok: false, issues: { reason: "reasonRequired" } });
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("linha de proposta nunca envia preço (só serviço e quantidade)", async () => {
    fake.rpc.pt_set_proposal_line = { data: 12000, error: null };
    const result = await setProposalLine({
      proposalId: PROP,
      serviceCode: "hcm_starter",
      quantity: "10",
      unitPrice: "1",
      version: "3",
    });
    expect(result).toEqual({ ok: true, value: 12000 });
    expect(fake.rpcCalls[0].args).toEqual({
      p_proposal_id: PROP,
      p_service_code: "hcm_starter",
      p_quantity: 10,
      p_expected_version: 3,
    });
  });

  it("proposta com preço substituído é traduzida (price_outdated)", async () => {
    fake.rpc.pt_proposal = {
      data: {
        id: PROP,
        status: "rascunho",
        prices_current: false,
        opportunity: { id: OPP, product: "hcm" },
        lines: [{ service_code: "hcm_starter", quantity: 10, price_current: false }],
      },
      error: null,
    };
    const result = await getProposal(PROP);
    expect(result.ok && result.value).toMatchObject({
      pricesCurrent: false,
      lines: [{ serviceCode: "hcm_starter", priceCurrent: false }],
    });
  });
});

describe("Partner Portal — gestão comercial", () => {
  it("sem papel comercial: listas e ficha → null (PT404 neutro)", async () => {
    fake.rpc.pt_admin_partners = { data: null, error: pt404 };
    fake.rpc.pt_admin_partner = { data: null, error: pt404 };
    fake.rpc.pt_admin_conflicts = { data: null, error: pt404 };
    expect(await listPartners(null)).toEqual({ ok: true, value: null });
    expect(await getPartner(PARTNER)).toEqual({ ok: true, value: null });
    expect(await listConflicts(true)).toEqual({ ok: true, value: null });
  });

  it("filtro de estado só é enviado quando indicado", async () => {
    fake.rpc.pt_admin_partners = { data: [], error: null };
    await listPartners(null);
    await listPartners("pendente");
    expect(fake.rpcCalls.map((call) => call.args)).toEqual([{}, { p_status: "pendente" }]);
  });

  it("aprovação de documento exige confirmação explícita da assinatura", async () => {
    const missing = await decideAgreement({ agreementId: PROP, decision: "aprovar" });
    expect(missing).toMatchObject({ ok: false, issues: { signatureConfirmed: "signature" } });
    expect(fake.rpcCalls).toHaveLength(0);
    await decideAgreement({ agreementId: PROP, decision: "aprovar", signatureConfirmed: "sim" });
    expect(fake.rpcCalls[0].args).toEqual({
      p_id: PROP,
      p_approve: true,
      p_signature_confirmed: true,
      p_reason: null,
    });
  });

  it("segregação de funções da base é traduzida", async () => {
    fake.rpc.pt_admin_decide_agreement = {
      data: null,
      error: { code: "PT422", message: "self_review_forbidden" },
    };
    const result = await decideAgreement({
      agreementId: PROP,
      decision: "aprovar",
      signatureConfirmed: "sim",
    });
    expect(result).toMatchObject({ ok: false, error: { reason: "self_review_forbidden" } });
  });

  it("cessação devolve o resumo da cascata PP08", async () => {
    fake.rpc.pt_admin_set_partner_status = {
      data: {
        status: "cessado",
        opportunities_cancelled: 1,
        prospects_released: 2,
        conflicts_voided: 1,
        role_revoked: true,
      },
      error: null,
    };
    const result = await setPartnerStatus({
      partnerId: PARTNER,
      to: "cessado",
      reason: "Fim da parceria",
    });
    expect(result).toEqual({
      ok: true,
      value: {
        status: "cessado",
        opportunitiesCancelled: 1,
        prospectsReleased: 2,
        conflictsVoided: 1,
        roleRevoked: true,
      },
    });
  });

  it("publicação de preço: valor decimal e moeda validados localmente", async () => {
    const bad = await publishPrice({ serviceCode: "hcm_starter", currency: "EUR", unitPrice: "1" });
    expect(bad).toMatchObject({ ok: false, issues: { currency: "currency" } });
    fake.rpc.pt_admin_publish_price = { data: PROP, error: null };
    await publishPrice({ serviceCode: "hcm_starter", currency: "AOA", unitPrice: "1000,25" });
    expect(fake.rpcCalls[0].args).toEqual({
      p_service_code: "hcm_starter",
      p_currency: "AOA",
      p_unit_price: 1000.25,
    });
  });

  it("R-G3-01: dependências da equipa traduzidas", async () => {
    fake.rpc.admin_set_team_active = {
      data: null,
      error: { code: "PT422", message: "team_has_members" },
    };
    const result = await setTeamActive({ teamId: TEAM, active: "false", reason: "Extinção" });
    expect(result).toMatchObject({ ok: false, error: { reason: "team_has_members" } });
    expect(fake.rpcCalls[0].args).toEqual({
      p_team_id: TEAM,
      p_active: false,
      p_reason: "Extinção",
    });
  });
});
