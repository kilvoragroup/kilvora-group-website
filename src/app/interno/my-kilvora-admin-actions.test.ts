import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const services = vi.hoisted(() => ({
  createTeam: vi.fn(),
  decideCapacityRequest: vi.fn(),
  grantRoleAssignment: vi.fn(),
  registerDocument: vi.fn(),
  revokeRoleAssignment: vi.fn(),
  setTeamMember: vi.fn(),
  upsertSubscription: vi.fn(),
  withdrawDocument: vi.fn(),
}));
vi.mock("@/services/portal/my-kilvora-admin", () => services);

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
  createTeamAction,
  decideCapacityAction,
  grantRoleAssignmentAction,
} from "./my-kilvora-admin-actions";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  for (const fn of Object.values(services)) fn.mockReset();
  dal.checkStaffAccess.mockReset();
  cache.refresh.mockReset();
  vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_ficticia_teste_000");
});

afterEach(() => vi.unstubAllEnvs());

describe("administração MY KILVORA", () => {
  it("só ADMIN: a DAL é chamada com ['admin']", async () => {
    dal.checkStaffAccess.mockResolvedValue({ viewer: null, decision: { allowed: true } });
    services.createTeam.mockResolvedValue({ ok: true, value: { id: "x" } });
    const state = await createTeamAction(PORTAL_IDLE, form({ code: "suporte-hcm" }));
    expect(dal.checkStaffAccess).toHaveBeenCalledWith(["admin"]);
    expect(state.status).toBe("success");
    expect(cache.refresh).toHaveBeenCalled();
  });

  it("sem aal2 → verificação TOTP; operador → recusa, sem serviço", async () => {
    dal.checkStaffAccess.mockResolvedValue({
      viewer: null,
      decision: { allowed: false, reason: "mfa_required" },
    });
    await expect(grantRoleAssignmentAction(PORTAL_IDLE, form({}))).rejects.toThrow(
      "REDIRECT:/interno/mfa",
    );
    dal.checkStaffAccess.mockResolvedValue({
      viewer: null,
      decision: { allowed: false, reason: "forbidden" },
    });
    const state = await decideCapacityAction(PORTAL_IDLE, form({}));
    expect(state.status).toBe("error");
    expect(services.decideCapacityRequest).not.toHaveBeenCalled();
  });

  it("portal desligado → erro, sem DAL", async () => {
    vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "");
    const state = await createTeamAction(PORTAL_IDLE, form({}));
    expect(state.status).toBe("error");
    expect(dal.checkStaffAccess).not.toHaveBeenCalled();
  });
});
