import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const services = vi.hoisted(() => ({
  cancelSupport: vi.fn(),
  confirmSupport: vi.fn(),
  createSupportTicket: vi.fn(),
  markSupportNotificationsRead: vi.fn(),
  rateSupport: vi.fn(),
  reopenSupport: vi.fn(),
  replySupport: vi.fn(),
}));
vi.mock("@/services/portal/support", () => services);

const org = vi.hoisted(() => ({ getActiveOrganization: vi.fn() }));
vi.mock("@/services/portal/active-organization", () => org);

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

import { PORTAL_IDLE } from "./_lib/portal-form-state";
import { createSupportTicketAction, replySupportAction } from "./support-actions";

// Valores FICTÍCIOS.
const ORG = "00000000-0000-4000-8000-0000000000c1";
const TICKET = "00000000-0000-4000-8000-00000000000a";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const client = { viewer: { profile: { id: "u1" } }, decision: { allowed: true } };

beforeEach(() => {
  for (const fn of Object.values(services)) fn.mockReset();
  org.getActiveOrganization.mockReset();
  dal.checkClientAccess.mockReset();
  cache.refresh.mockReset();
  vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_ficticia_teste_000");
});

afterEach(() => vi.unstubAllEnvs());

describe("acções do portal de suporte", () => {
  it("portal desligado → indisponível, sem DAL nem serviço", async () => {
    vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "");
    const state = await replySupportAction(PORTAL_IDLE, form({ ticketId: TICKET, body: "x" }));
    expect(state.status).toBe("error");
    expect(dal.checkClientAccess).not.toHaveBeenCalled();
    expect(services.replySupport).not.toHaveBeenCalled();
  });

  it("sem sessão → entrar", async () => {
    dal.checkClientAccess.mockResolvedValue({
      viewer: null,
      decision: { allowed: false, reason: "unauthenticated" },
    });
    await expect(replySupportAction(PORTAL_IDLE, form({}))).rejects.toThrow(
      "REDIRECT:/cliente/entrar",
    );
  });

  it("abertura usa a organização ACTIVA do servidor e redirige para o detalhe", async () => {
    dal.checkClientAccess.mockResolvedValue(client);
    org.getActiveOrganization.mockResolvedValue({
      ok: true,
      value: { organizations: [], active: { id: ORG, role: "membro" } },
    });
    services.createSupportTicket.mockResolvedValue({
      ok: true,
      value: { id: TICKET, reference: "SD-2026-000001", created: true },
    });
    await expect(
      createSupportTicketAction(PORTAL_IDLE, form({ subject: "Erro", accountId: "forjado" })),
    ).rejects.toThrow(`REDIRECT:/cliente/suporte/${TICKET}`);
    expect(services.createSupportTicket).toHaveBeenCalledWith(
      ORG,
      expect.not.objectContaining({ accountId: expect.anything() }),
    );
  });

  it("sem organização activa → recusa, sem serviço", async () => {
    dal.checkClientAccess.mockResolvedValue(client);
    org.getActiveOrganization.mockResolvedValue({
      ok: true,
      value: { organizations: [], active: null },
    });
    const state = await createSupportTicketAction(PORTAL_IDLE, form({}));
    expect(state.status).toBe("error");
    expect(services.createSupportTicket).not.toHaveBeenCalled();
  });

  it("erro com campos → mensagens por campo e valores preservados; sucesso só após a base", async () => {
    dal.checkClientAccess.mockResolvedValue(client);
    services.replySupport.mockResolvedValueOnce({
      ok: false,
      error: {
        kind: "invalid_input",
        reason: null,
        message: { "pt-AO": "x", "pt-BR": "x" },
        retryable: false,
      },
      issues: { body: "body" },
    });
    const failed = await replySupportAction(PORTAL_IDLE, form({ ticketId: TICKET, body: "" }));
    expect(failed).toMatchObject({ status: "error", values: { ticketId: TICKET } });
    expect(failed.status === "error" && failed.fieldErrors?.body).toBeTruthy();
    expect(cache.refresh).not.toHaveBeenCalled();
    services.replySupport.mockResolvedValueOnce({ ok: true, value: null });
    const ok = await replySupportAction(PORTAL_IDLE, form({ ticketId: TICKET, body: "Olá" }));
    expect(ok.status).toBe("success");
    expect(cache.refresh).toHaveBeenCalledTimes(1);
  });
});
