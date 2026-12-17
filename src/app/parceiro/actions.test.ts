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

const b05 = vi.hoisted(() => ({
  cancelDemo: vi.fn(),
  getPartnerMfaStatus: vi.fn(),
  openPartnerSupport: vi.fn(),
  requestDemo: vi.fn(),
  requestMfaRecovery: vi.fn(),
  startTraining: vi.fn(),
  submitTraining: vi.fn(),
}));
vi.mock("@/services/portal/partner-b05", () => b05);

const mfa = vi.hoisted(() => ({ startTotpEnrollment: vi.fn(), verifyTotp: vi.fn() }));
vi.mock("@/services/portal/mfa", () => mfa);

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
import {
  createOpportunityAction,
  registerProspectAction,
  requestDemoAction,
  requestMfaRecoveryAction,
  setProposalLineAction,
  submitTrainingAction,
  verifyPartnerTotpAction,
} from "./actions";

const OPP = "00000000-0000-4000-8000-0000000000c3";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const client = {
  viewer: { profile: { id: "u" }, session: { userId: "u", aal: "aal2" } },
  decision: { allowed: true },
};
const clientAal1 = {
  viewer: { profile: { id: "u" }, session: { userId: "u", aal: "aal1" } },
  decision: { allowed: true },
};

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset();
  for (const fn of Object.values(b05)) fn.mockReset();
  for (const fn of Object.values(mfa)) fn.mockReset();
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

describe("R-G3-05 e KG-B05 — acções do parceiro", () => {
  const entitled = (aal2: boolean) => ({
    ok: true,
    value: { entitled: true, aal2, recovery: null },
  });

  it("parceiro activo sem aal2 é enviado para o MFA e nunca chega ao serviço", async () => {
    dal.checkClientAccess.mockResolvedValue(clientAal1);
    b05.getPartnerMfaStatus.mockResolvedValue(entitled(false));
    await expect(
      requestDemoAction(PORTAL_IDLE, form({ product: "hcm", preferredAt: "2030-01-01T10:00" })),
    ).rejects.toThrow("REDIRECT:/parceiro/mfa");
    await expect(
      registerProspectAction(PORTAL_IDLE, form({ companyName: "Alfa", country: "AO" })),
    ).rejects.toThrow("REDIRECT:/parceiro/mfa");
    expect(b05.requestDemo).not.toHaveBeenCalled();
    expect(svc.registerProspect).not.toHaveBeenCalled();
  });

  it("candidato (sem direito) com aal1 segue para a base, que decide", async () => {
    dal.checkClientAccess.mockResolvedValue(clientAal1);
    b05.getPartnerMfaStatus.mockResolvedValue({
      ok: true,
      value: { entitled: false, aal2: false, recovery: null },
    });
    b05.requestDemo.mockResolvedValue({ ok: true, value: null });
    const state = await requestDemoAction(PORTAL_IDLE, form({ product: "hcm" }));
    expect(state.status).toBe("success");
  });

  it("pedido de reposição do MFA é aceite com aal1 (dispositivo perdido)", async () => {
    dal.checkClientAccess.mockResolvedValue(clientAal1);
    b05.requestMfaRecovery.mockResolvedValue({ ok: true, value: null });
    const state = await requestMfaRecoveryAction(
      PORTAL_IDLE,
      form({ reason: "Telemóvel perdido" }),
    );
    expect(state.status).toBe("success");
    expect(b05.requestMfaRecovery).toHaveBeenCalledWith({ reason: "Telemóvel perdido" });
    expect(b05.getPartnerMfaStatus).not.toHaveBeenCalled();
  });

  it("verificação TOTP do parceiro: só com direito; sucesso redirecciona para o início", async () => {
    dal.checkClientAccess.mockResolvedValue(clientAal1);
    b05.getPartnerMfaStatus.mockResolvedValue({
      ok: true,
      value: { entitled: false, aal2: false, recovery: null },
    });
    const denied = await verifyPartnerTotpAction({ status: "idle" }, form({ code: "123456" }));
    expect(denied.status).toBe("error");
    expect(mfa.verifyTotp).not.toHaveBeenCalled();

    b05.getPartnerMfaStatus.mockResolvedValue(entitled(false));
    mfa.verifyTotp.mockResolvedValue({ ok: true, value: { aal2: true } });
    await expect(
      verifyPartnerTotpAction({ status: "idle" }, form({ factorId: OPP, code: "123456" })),
    ).rejects.toThrow("REDIRECT:/parceiro");
  });

  it("avaliação: reprovação é erro (sem sucesso fictício) e envia só as respostas pedidas", async () => {
    dal.checkClientAccess.mockResolvedValue(client);
    b05.submitTraining.mockResolvedValue({
      ok: true,
      value: { score: 50, passed: false, passPct: 80 },
    });
    const state = await submitTrainingAction(
      PORTAL_IDLE,
      form({ id: OPP, questions: "2", q1: "0", q2: "1", q3: "9" }),
    );
    expect(state.status).toBe("error");
    expect(b05.submitTraining).toHaveBeenCalledWith({ id: OPP, questions: "2", q1: "0", q2: "1" });
  });
});
