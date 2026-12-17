import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const admin = vi.hoisted(() => ({
  assignProspect: vi.fn(),
  decideAgreement: vi.fn(),
  decidePartner: vi.fn(),
  decideProposal: vi.fn(),
  publishPrice: vi.fn(),
  registerAgreement: vi.fn(),
  resolveConflict: vi.fn(),
  revokeAgreement: vi.fn(),
  setPartnerStatus: vi.fn(),
  setTeamActive: vi.fn(),
}));
vi.mock("@/services/portal/partner-admin", () => admin);

const dal = vi.hoisted(() => ({
  checkStaffAccess: vi.fn(),
  consolePaths: { mfa: "/interno/mfa" },
}));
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
  decideAgreementAction,
  setPartnerStatusAction,
  setTeamActiveAction,
} from "./partner-actions";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const allowed = { viewer: null, decision: { allowed: true } };

beforeEach(() => {
  for (const fn of Object.values(admin)) fn.mockReset();
  dal.checkStaffAccess.mockReset();
  cache.refresh.mockReset();
  vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_ficticia_teste_000");
});

afterEach(() => vi.unstubAllEnvs());

describe("acções da gestão comercial de parceiros", () => {
  it("qualquer staff com aal2 chega ao serviço: a base decide o papel comercial", async () => {
    dal.checkStaffAccess.mockResolvedValue(allowed);
    admin.decideAgreement.mockResolvedValue({ ok: true, value: null });
    const state = await decideAgreementAction(
      PORTAL_IDLE,
      form({ agreementId: "a", decision: "aprovar", signatureConfirmed: "sim" }),
    );
    expect(dal.checkStaffAccess).toHaveBeenCalledWith(undefined);
    expect(admin.decideAgreement).toHaveBeenCalledWith({
      agreementId: "a",
      decision: "aprovar",
      signatureConfirmed: "sim",
      reason: "",
    });
    expect(state.status).toBe("success");
    expect(cache.refresh).toHaveBeenCalled();
  });

  it("sem aal2 → TOTP; sem sessão → entrar; recusado → erro; nunca chega ao serviço", async () => {
    dal.checkStaffAccess.mockResolvedValue({
      viewer: null,
      decision: { allowed: false, reason: "mfa_required" },
    });
    await expect(setPartnerStatusAction(PORTAL_IDLE, form({}))).rejects.toThrow(
      "REDIRECT:/interno/mfa",
    );
    dal.checkStaffAccess.mockResolvedValue({
      viewer: null,
      decision: { allowed: false, reason: "unauthenticated" },
    });
    await expect(setPartnerStatusAction(PORTAL_IDLE, form({}))).rejects.toThrow(
      "REDIRECT:/cliente/entrar",
    );
    dal.checkStaffAccess.mockResolvedValue({
      viewer: null,
      decision: { allowed: false, reason: "forbidden" },
    });
    expect((await setPartnerStatusAction(PORTAL_IDLE, form({}))).status).toBe("error");
    expect(admin.setPartnerStatus).not.toHaveBeenCalled();
  });

  it("cessação mostra o resumo da cascata devolvido pela base", async () => {
    dal.checkStaffAccess.mockResolvedValue(allowed);
    admin.setPartnerStatus.mockResolvedValue({
      ok: true,
      value: {
        status: "cessado",
        opportunitiesCancelled: 1,
        prospectsReleased: 2,
        conflictsVoided: 3,
        roleRevoked: true,
      },
    });
    const state = await setPartnerStatusAction(
      PORTAL_IDLE,
      form({ partnerId: "p", to: "cessado", reason: "Fim" }),
    );
    expect(state.status).toBe("success");
    if (state.status === "success") {
      expect(state.message).toContain("1");
      expect(state.message).toContain("2");
      expect(state.message).toContain("3");
      expect(state.message).not.toContain("{");
    }
  });

  it("recusa da base (segregação) é mostrada sem sucesso fictício", async () => {
    dal.checkStaffAccess.mockResolvedValue(allowed);
    admin.decideAgreement.mockResolvedValue({
      ok: false,
      error: {
        kind: "business_rule",
        reason: "self_review_forbidden",
        message: { "pt-AO": "Segregação", "pt-BR": "Segregação" },
        retryable: false,
      },
    });
    const state = await decideAgreementAction(PORTAL_IDLE, form({ agreementId: "a" }));
    expect(state.status).toBe("error");
    expect(cache.refresh).not.toHaveBeenCalled();
  });

  it("R-G3-01: activação de equipas exige ADMIN na DAL", async () => {
    dal.checkStaffAccess.mockResolvedValue(allowed);
    admin.setTeamActive.mockResolvedValue({ ok: true, value: null });
    await setTeamActiveAction(
      PORTAL_IDLE,
      form({ teamId: "t", active: "false", reason: "Extinção" }),
    );
    expect(dal.checkStaffAccess).toHaveBeenCalledWith(["admin"]);
    expect(admin.setTeamActive).toHaveBeenCalledWith({
      teamId: "t",
      active: "false",
      reason: "Extinção",
    });
  });

  it("interruptor desligado → erro, sem DAL nem serviço", async () => {
    vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "");
    const state = await setTeamActiveAction(PORTAL_IDLE, form({}));
    expect(state.status).toBe("error");
    expect(dal.checkStaffAccess).not.toHaveBeenCalled();
    expect(admin.setTeamActive).not.toHaveBeenCalled();
  });
});
