import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const agent = vi.hoisted(() => ({
  addHoliday: vi.fn(),
  addInternalNote: vi.fn(),
  agentReply: vi.fn(),
  archiveKbArticle: vi.fn(),
  assignTicket: vi.fn(),
  changeWorkStatus: vi.fn(),
  closeTicket: vi.fn(),
  escalateTicket: vi.fn(),
  linkIncident: vi.fn(),
  publishSlaPolicy: vi.fn(),
  removeHoliday: vi.fn(),
  resolveTicket: vi.fn(),
  reviewKbArticle: vi.fn(),
  runSlaScan: vi.fn(),
  saveKbArticle: vi.fn(),
  setAccountSupport: vi.fn(),
  staffCancel: vi.fn(),
  staffReopen: vi.fn(),
  submitKbArticle: vi.fn(),
  triageTicket: vi.fn(),
  upsertSupportService: vi.fn(),
}));
vi.mock("@/services/portal/support-agent", () => agent);
vi.mock("@/services/portal/support", () => ({ markSupportNotificationsRead: vi.fn() }));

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
import { escalateAction, publishPolicyAction, triageAction } from "./support-actions";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  for (const fn of Object.values(agent)) fn.mockReset();
  dal.checkStaffAccess.mockReset();
  cache.refresh.mockReset();
  vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_ficticia_teste_000");
});

afterEach(() => vi.unstubAllEnvs());

describe("acções do Agent Workspace", () => {
  it("pessoal com aal2 (qualquer papel base): a base decide o papel de suporte", async () => {
    dal.checkStaffAccess.mockResolvedValue({ viewer: null, decision: { allowed: true } });
    agent.triageTicket.mockResolvedValue({ ok: true, value: null });
    const state = await triageAction(
      PORTAL_IDLE,
      form({ ticketId: "t", impact: "alto", urgency: "alta" }),
    );
    expect(dal.checkStaffAccess).toHaveBeenCalledWith();
    expect(agent.triageTicket).toHaveBeenCalledWith(
      expect.objectContaining({ ticketId: "t", impact: "alto", urgency: "alta", version: "" }),
    );
    expect(state.status).toBe("success");
    expect(cache.refresh).toHaveBeenCalled();
  });

  it("sem aal2 → verificação TOTP; sem sessão → entrar; nunca chega ao serviço", async () => {
    dal.checkStaffAccess.mockResolvedValue({
      viewer: null,
      decision: { allowed: false, reason: "mfa_required" },
    });
    await expect(escalateAction(PORTAL_IDLE, form({}))).rejects.toThrow("REDIRECT:/interno/mfa");
    dal.checkStaffAccess.mockResolvedValue({
      viewer: null,
      decision: { allowed: false, reason: "unauthenticated" },
    });
    await expect(escalateAction(PORTAL_IDLE, form({}))).rejects.toThrow("REDIRECT:/cliente/entrar");
    dal.checkStaffAccess.mockResolvedValue({
      viewer: null,
      decision: { allowed: false, reason: "forbidden" },
    });
    expect((await escalateAction(PORTAL_IDLE, form({}))).status).toBe("error");
    expect(agent.escalateTicket).not.toHaveBeenCalled();
  });

  it("recusa da base (nível insuficiente) é mostrada sem sucesso fictício", async () => {
    dal.checkStaffAccess.mockResolvedValue({ viewer: null, decision: { allowed: true } });
    agent.escalateTicket.mockResolvedValue({
      ok: false,
      error: {
        kind: "business_rule",
        reason: "level_insufficient",
        message: { "pt-AO": "Nível", "pt-BR": "Nível" },
        retryable: false,
      },
    });
    const state = await escalateAction(
      PORTAL_IDLE,
      form({ ticketId: "t", level: "2", reason: "x" }),
    );
    expect(state).toMatchObject({ status: "error", message: "Nível" });
    expect(cache.refresh).not.toHaveBeenCalled();
  });

  it("publicação de política lê todos os campos das quatro prioridades", async () => {
    dal.checkStaffAccess.mockResolvedValue({ viewer: null, decision: { allowed: true } });
    agent.publishSlaPolicy.mockResolvedValue({ ok: true, value: null });
    await publishPolicyAction(PORTAL_IDLE, form({ tier: "standard", P4_res_unit: "dias_uteis" }));
    const sent = agent.publishSlaPolicy.mock.calls[0][0] as Record<string, string>;
    expect(Object.keys(sent)).toHaveLength(3 + 16);
    expect(sent.P4_res_unit).toBe("dias_uteis");
  });
});
