import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const services = vi.hoisted(() => ({
  acceptInvitation: vi.fn(),
  createOrganization: vi.fn(),
  declineInvitation: vi.fn(),
  inviteMember: vi.fn(),
  listMyOrganizations: vi.fn(),
  markNotificationsRead: vi.fn(),
  removeMember: vi.fn(),
  setMemberTicketAccess: vi.fn(),
  requestCapacity: vi.fn(),
  revokeInvitation: vi.fn(),
}));
vi.mock("@/services/portal/my-kilvora", () => services);

const ORG = vi.hoisted(() => ({
  id: "00000000-0000-4000-8000-0000000000c1",
  name: "Empresa",
  country: null,
  sector: null,
  role: "titular" as const,
}));
const orgContext = vi.hoisted(() => ({
  getActiveOrganization: vi.fn(),
  activeOrganizationCookie: (secure: boolean) => ({
    name: "kg-org",
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/cliente",
    maxAge: 1,
  }),
}));
vi.mock("@/services/portal/active-organization", () => orgContext);

const dal = vi.hoisted(() => ({ checkClientAccess: vi.fn() }));
vi.mock("@/lib/portal/dal", () => dal);

const cache = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/cache", () => cache);

const jar = vi.hoisted(() => ({ set: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => jar,
  headers: async () => new Headers({ host: "localhost:3000", "x-forwarded-proto": "http" }),
}));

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

import {
  acceptInvitationAction,
  inviteMemberAction,
  leaveOrganizationAction,
  removeMemberAction,
  setMemberTicketAccessAction,
  requestCapacityAction,
  selectOrganizationAction,
} from "./my-kilvora-actions";
import { mapPortalError } from "@/domain/portal/errors";

import { PORTAL_IDLE } from "./_lib/portal-form-state";

// Valores FICTÍCIOS.
const USER = "00000000-0000-4000-8000-000000000001";
const OTHER_ORG = "00000000-0000-4000-8000-0000000000c9";
const INVITATION = "00000000-0000-4000-8000-00000000000b";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const allowed = () => ({
  viewer: {
    session: { userId: USER, aal: "aal1" },
    profile: { id: USER, kind: "cliente", status: "activo", fullName: "Ana", locale: "pt-AO" },
    roles: [],
  },
  decision: { allowed: true },
});

beforeEach(() => {
  for (const fn of Object.values(services)) fn.mockReset();
  dal.checkClientAccess.mockReset();
  cache.refresh.mockReset();
  jar.set.mockReset();
  orgContext.getActiveOrganization.mockReset();
  orgContext.getActiveOrganization.mockResolvedValue({
    ok: true,
    value: { organizations: [ORG], active: ORG },
  });
  vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_ficticia_teste_000");
});

afterEach(() => vi.unstubAllEnvs());

describe("barreiras", () => {
  it("portal desligado → erro, sem DAL nem serviço", async () => {
    vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "");
    const state = await inviteMemberAction(PORTAL_IDLE, form({ email: "a@example.test" }));
    expect(state.status).toBe("error");
    expect(dal.checkClientAccess).not.toHaveBeenCalled();
    expect(services.inviteMember).not.toHaveBeenCalled();
  });

  it("sem sessão → entrada", async () => {
    dal.checkClientAccess.mockResolvedValue({
      viewer: null,
      decision: { allowed: false, reason: "unauthenticated" },
    });
    await expect(
      inviteMemberAction(PORTAL_IDLE, form({ email: "a@example.test" })),
    ).rejects.toThrow("REDIRECT:/cliente/entrar");
  });

  it("sem organização activa → recusa, sem serviço", async () => {
    dal.checkClientAccess.mockResolvedValue(allowed());
    orgContext.getActiveOrganization.mockResolvedValue({
      ok: true,
      value: { organizations: [], active: null },
    });
    const state = await inviteMemberAction(PORTAL_IDLE, form({ email: "a@example.test" }));
    expect(state.status).toBe("error");
    expect(services.inviteMember).not.toHaveBeenCalled();
  });
});

describe("organização activa", () => {
  it("escolha forjada/revogada (fora de my_organizations) → recusa neutra, cookie intacto", async () => {
    dal.checkClientAccess.mockResolvedValue(allowed());
    services.listMyOrganizations.mockResolvedValue({ ok: true, value: [ORG] });
    const state = await selectOrganizationAction(PORTAL_IDLE, form({ accountId: OTHER_ORG }));
    expect(state).toMatchObject({ status: "error" });
    expect(jar.set).not.toHaveBeenCalled();
  });

  it("escolha válida → cookie httpOnly, só /cliente, depois da validação na base", async () => {
    dal.checkClientAccess.mockResolvedValue(allowed());
    services.listMyOrganizations.mockResolvedValue({ ok: true, value: [ORG] });
    const state = await selectOrganizationAction(PORTAL_IDLE, form({ accountId: ORG.id }));
    expect(state.status).toBe("success");
    expect(jar.set).toHaveBeenCalledWith(
      "kg-org",
      ORG.id,
      expect.objectContaining({ httpOnly: true, path: "/cliente", sameSite: "lax" }),
    );
  });

  it("aceitar convite → cookie aponta para a organização devolvida pela base", async () => {
    dal.checkClientAccess.mockResolvedValue(allowed());
    services.acceptInvitation.mockResolvedValue({ ok: true, value: { accountId: OTHER_ORG } });
    const state = await acceptInvitationAction(PORTAL_IDLE, form({ invitationId: INVITATION }));
    expect(state.status).toBe("success");
    expect(jar.set).toHaveBeenCalledWith("kg-org", OTHER_ORG, expect.anything());
  });

  it("erro do serviço → nenhum cookie", async () => {
    dal.checkClientAccess.mockResolvedValue(allowed());
    services.acceptInvitation.mockResolvedValue({
      ok: false,
      error: { kind: "conflict", message: { "pt-AO": "ao", "pt-BR": "br" } },
    });
    const state = await acceptInvitationAction(PORTAL_IDLE, form({ invitationId: INVITATION }));
    expect(state).toMatchObject({ status: "error", message: "ao" });
    expect(jar.set).not.toHaveBeenCalled();
  });
});

describe("acções na organização activa", () => {
  it("convidar: a organização é a activa do servidor, nunca um campo do formulário", async () => {
    dal.checkClientAccess.mockResolvedValue(allowed());
    services.inviteMember.mockResolvedValue({ ok: true, value: { id: INVITATION } });
    await inviteMemberAction(PORTAL_IDLE, form({ email: "a@example.test", accountId: OTHER_ORG }));
    expect(services.inviteMember).toHaveBeenCalledWith(ORG.id, { email: "a@example.test" });
    expect(cache.refresh).toHaveBeenCalled();
  });

  it("remover: o titular não se remove a si próprio por esta acção", async () => {
    dal.checkClientAccess.mockResolvedValue(allowed());
    const state = await removeMemberAction(PORTAL_IDLE, form({ userId: USER }));
    expect(state.status).toBe("error");
    expect(services.removeMember).not.toHaveBeenCalled();
  });

  it("acesso aos pedidos: organização activa do servidor; nunca o próprio titular", async () => {
    dal.checkClientAccess.mockResolvedValue(allowed());
    services.setMemberTicketAccess.mockResolvedValue({ ok: true, value: null });
    const sent = { userId: INVITATION, allowed: "true", accountId: OTHER_ORG };
    const state = await setMemberTicketAccessAction(PORTAL_IDLE, form(sent));
    expect(state.status).toBe("success");
    expect(services.setMemberTicketAccess).toHaveBeenCalledWith(ORG.id, {
      userId: INVITATION,
      allowed: "true",
    });
    const self = await setMemberTicketAccessAction(
      PORTAL_IDLE,
      form({ userId: USER, allowed: "true" }),
    );
    expect(self.status).toBe("error");
    expect(services.setMemberTicketAccess).toHaveBeenCalledTimes(1);
  });

  it("acesso aos pedidos: falha da base nunca indica sucesso", async () => {
    dal.checkClientAccess.mockResolvedValue(allowed());
    services.setMemberTicketAccess.mockResolvedValue({
      ok: false,
      error: mapPortalError({ code: "PT404" }),
    });
    const state = await setMemberTicketAccessAction(
      PORTAL_IDLE,
      form({ userId: INVITATION, allowed: "false" }),
    );
    expect(state.status).toBe("error");
    expect(cache.refresh).not.toHaveBeenCalled();
  });

  it("sair: usa o id verificado pela DAL", async () => {
    dal.checkClientAccess.mockResolvedValue(allowed());
    services.removeMember.mockResolvedValue({ ok: true, value: null });
    await leaveOrganizationAction(
      PORTAL_IDLE,
      form({ userId: "00000000-0000-4000-8000-0000000000ff" }),
    );
    expect(services.removeMember).toHaveBeenCalledWith(ORG.id, { userId: USER });
  });

  it("ampliação: sucesso só com a referência devolvida pela base", async () => {
    dal.checkClientAccess.mockResolvedValue(allowed());
    services.requestCapacity.mockResolvedValue({
      ok: true,
      value: { ticketId: INVITATION, reference: "KG-2026-000010" },
    });
    const state = await requestCapacityAction(
      PORTAL_IDLE,
      form({ subscriptionId: INVITATION, requestedTotal: "15", justification: "Justificação." }),
    );
    expect(state).toMatchObject({ status: "success" });
    expect(state.status === "success" && state.message).toContain("KG-2026-000010");
  });
});
