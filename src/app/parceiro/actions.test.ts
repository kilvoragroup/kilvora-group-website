import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const svc = vi.hoisted(() => ({
  applyAsPartner: vi.fn(),
  cancelProposal: vi.fn(),
  createOpportunity: vi.fn(),
  createProposal: vi.fn(),
  registerProspect: vi.fn(),
  setOpportunityStage: vi.fn(),
  setProposalLine: vi.fn(),
  submitProposal: vi.fn(),
}));
vi.mock("@/services/portal/partner", () => svc);

const dal = vi.hoisted(() => ({ checkClientAccess: vi.fn() }));
vi.mock("@/lib/portal/dal", () => dal);

const cache = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/cache", () => cache);

class RedirectSignal extends Error {
  constructor(readonly location: string) {
    super(`REDIRECT:${location}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (location: string) => {
    throw new RedirectSignal(location);
  },
}));

import { PORTAL_IDLE } from "../cliente/_lib/portal-form-state";
import { createOpportunityAction, registerProspectAction, setProposalLineAction } from "./actions";

const OPP = "00000000-0000-4000-8000-0000000000c3";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const client = { viewer: { profile: { id: "u" } }, decision: { allowed: true } };

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset();
  dal.checkClientAccess.mockReset();
  cache.refresh.mockReset();
  vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_ficticia_teste_000");
});

afterEach(() => vi.unstubAllEnvs());

describe("acções do Partner Portal", () => {
  it("registo de prospecto: mensagem de conflito sem revelar o detentor", async () => {
    dal.checkClientAccess.mockResolvedValue(client);
    svc.registerProspect.mockResolvedValue({ ok: true, value: { result: "conflito", id: "p" } });
    const state = await registerProspectAction(
      PORTAL_IDLE,
      form({ companyName: "Alfa", country: "AO", taxId: "" }),
    );
    expect(state.status).toBe("success");
    if (state.status === "success") expect(state.message).toMatch(/outra carteira/);
    expect(cache.refresh).toHaveBeenCalled();
  });

  it("criar oportunidade redirecciona para o detalhe só depois da base", async () => {
    dal.checkClientAccess.mockResolvedValue(client);
    svc.createOpportunity.mockResolvedValue({ ok: true, value: OPP });
    await expect(
      createOpportunityAction(PORTAL_IDLE, form({ prospectId: "p", product: "hcm", title: "T" })),
    ).rejects.toThrow(`REDIRECT:/parceiro/oportunidades/${OPP}`);
  });

  it("o formulário nunca envia preço à linha de proposta", async () => {
    dal.checkClientAccess.mockResolvedValue(client);
    svc.setProposalLine.mockResolvedValue({ ok: true, value: 100 });
    const data = form({ proposalId: "x", serviceCode: "hcm_starter", quantity: "1" });
    data.set("unitPrice", "0.01");
    await setProposalLineAction(PORTAL_IDLE, data);
    expect(svc.setProposalLine).toHaveBeenCalledWith({
      proposalId: "x",
      serviceCode: "hcm_starter",
      quantity: "1",
      version: "",
    });
  });

  it("sem sessão → entrar; recusado → erro; nunca chega ao serviço", async () => {
    dal.checkClientAccess.mockResolvedValue({
      viewer: null,
      decision: { allowed: false, reason: "unauthenticated" },
    });
    await expect(registerProspectAction(PORTAL_IDLE, form({}))).rejects.toThrow(
      "REDIRECT:/cliente/entrar",
    );
    dal.checkClientAccess.mockResolvedValue({
      viewer: null,
      decision: { allowed: false, reason: "forbidden" },
    });
    expect((await registerProspectAction(PORTAL_IDLE, form({}))).status).toBe("error");
    expect(svc.registerProspect).not.toHaveBeenCalled();
  });

  it("erro da base mantém os valores e não indica sucesso", async () => {
    dal.checkClientAccess.mockResolvedValue(client);
    svc.createOpportunity.mockResolvedValue({
      ok: false,
      error: {
        kind: "business_rule",
        reason: "nda_required",
        message: { "pt-AO": "NDA", "pt-BR": "NDA" },
        retryable: false,
      },
    });
    const state = await createOpportunityAction(
      PORTAL_IDLE,
      form({ prospectId: "p", product: "hcm", title: "T" }),
    );
    expect(state).toMatchObject({ status: "error", values: { title: "T" } });
  });
});
