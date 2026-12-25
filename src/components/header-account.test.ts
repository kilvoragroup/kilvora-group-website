import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Viewer } from "@/domain/portal/types";
import { getViewer, PortalDataError } from "@/lib/portal/dal";

import { getHeaderAccount } from "./header-account";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/portal/dal", () => ({
  getViewer: vi.fn(),
  consolePaths: { home: "/interno" },
  PortalDataError: class extends Error {},
}));

const internal: Viewer = {
  session: { userId: "u", aal: "aal2" },
  profile: { id: "u", kind: "interno", status: "activo", locale: "pt-AO", fullName: null },
  roles: ["admin"],
};

const visitor = { label: "Entrar", href: "/cliente/entrar" };

describe("atalho da conta no cabeçalho", () => {
  beforeEach(() => {
    vi.mocked(getViewer).mockReset();
  });

  it("sem sessão apresenta Entrar", async () => {
    vi.mocked(getViewer).mockResolvedValue(null);
    expect(await getHeaderAccount()).toEqual(visitor);
  });

  it.each(["aal1", "aal2"] as const)(
    "leva o staff à consola com %s; a rota exige MFA",
    async (aal) => {
      vi.mocked(getViewer).mockResolvedValue({
        ...internal,
        session: { ...internal.session, aal },
      });
      expect(await getHeaderAccount()).toEqual({ label: "Consola interna", href: "/interno" });
    },
  );

  it("apresenta MY KILVORA a clientes sem transmitir o perfil", async () => {
    vi.mocked(getViewer).mockResolvedValue({
      ...internal,
      profile: { ...internal.profile, kind: "cliente" },
      roles: [],
    });
    expect(await getHeaderAccount()).toEqual({ label: "MY KILVORA", href: "/cliente" });
  });

  it("nunca indica a consola sem papel activo ou com perfil suspenso", async () => {
    vi.mocked(getViewer)
      .mockResolvedValueOnce({ ...internal, roles: [] })
      .mockResolvedValueOnce({ ...internal, profile: { ...internal.profile, status: "suspenso" } });
    expect(await getHeaderAccount()).toEqual(visitor);
    expect(await getHeaderAccount()).toEqual(visitor);
  });

  it("não conserva o destino de outra sessão nem falha com a DAL indisponível", async () => {
    vi.mocked(getViewer)
      .mockResolvedValueOnce(internal)
      .mockRejectedValueOnce(new PortalDataError())
      .mockResolvedValueOnce(null);
    expect((await getHeaderAccount()).href).toBe("/interno");
    expect(await getHeaderAccount()).toEqual(visitor);
    expect(await getHeaderAccount()).toEqual(visitor);
  });
});
