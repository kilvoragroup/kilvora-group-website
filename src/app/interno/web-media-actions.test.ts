import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mapPortalError } from "@/domain/portal/errors";

vi.mock("server-only", () => ({}));

/** WEB-PREMIUM-04.R1 — `saveMediaAction`: capa de cartão ocupada e vídeo importado inexistente. */
const services = vi.hoisted(() => ({
  adminMedia: vi.fn(),
  saveMedia: vi.fn(),
  moderateReview: vi.fn(),
  saveCampaign: vi.fn(),
  saveFaq: vi.fn(),
  updateFeedback: vi.fn(),
}));
vi.mock("@/services/web/premium", () => services);

const dal = vi.hoisted(() => ({
  checkStaffAccess: vi.fn(),
  consolePaths: { mfa: "/interno/mfa" },
}));
vi.mock("@/lib/portal/dal", () => dal);

const store = vi.hoisted(() => ({ localAcademyStore: vi.fn(), academyVideoExists: vi.fn() }));
vi.mock("@/lib/media-store/academy-local", () => store);

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (location: string) => {
    throw new Error(`REDIRECT:${location}`);
  },
}));

import { PORTAL_IDLE } from "../cliente/_lib/portal-form-state";
import { saveMediaAction } from "./web-actions";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const video = {
  title: "Vídeo sintético",
  category: "comercial",
  product: "hcm",
  kind: "video",
  source_kind: "ligacao",
  url: "https://www.youtube.com/watch?v=Abc123Az_12",
  thumbnail_key: "hcmDashboard",
  status: "publicado",
};
const held = {
  id: "11111111-1111-1111-1111-111111111111",
  kind: "video",
  thumbnailKey: "hcmDashboard",
  product: "hcm",
  status: "publicado",
};

beforeEach(() => {
  for (const fn of Object.values(services)) fn.mockReset();
  dal.checkStaffAccess.mockResolvedValue({ viewer: null, decision: { allowed: true } });
  services.saveMedia.mockResolvedValue({ ok: true, value: { id: held.id, version: 2 } });
  store.localAcademyStore.mockReturnValue(null);
  store.academyVideoExists.mockResolvedValue(false);
  vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_ficticia_teste_000");
});
afterEach(() => vi.unstubAllEnvs());

describe("saveMediaAction — Academia", () => {
  it("mostra a capa ocupada se outra sessão gravou depois da leitura", async () => {
    services.adminMedia.mockResolvedValue({ ok: true, value: [] });
    const error = mapPortalError({ code: "PT409", message: "academy_cover_taken" });
    services.saveMedia.mockResolvedValue({ ok: false, error });
    const state = await saveMediaAction(PORTAL_IDLE, form(video));
    expect(services.saveMedia).toHaveBeenCalledTimes(1);
    expect(state.status === "error" && state.fieldErrors.thumbnail_key).toMatch(/capa/i);
  });

  it("um conflito de versão não é um conflito de capa", async () => {
    services.adminMedia.mockResolvedValue({ ok: true, value: [] });
    const error = mapPortalError({ code: "PT409", message: "version_conflict" });
    services.saveMedia.mockResolvedValue({ ok: false, error });
    const state = await saveMediaAction(PORTAL_IDLE, form(video));
    expect(state.status).toBe("error");
    expect(state.status === "error" && state.fieldErrors.thumbnail_key).toBeUndefined();
  });

  it("recusa um segundo vídeo activo com a capa de um cartão já ocupado (sem gravar)", async () => {
    services.adminMedia.mockResolvedValue({ ok: true, value: [held] });
    const state = await saveMediaAction(PORTAL_IDLE, form(video));
    expect(state.status).toBe("error");
    expect(state.status === "error" && state.fieldErrors.thumbnail_key).toMatch(/capa/);
    expect(services.saveMedia).not.toHaveBeenCalled();
  });

  it("o próprio registo pode mudar de título (mesma capa, mesma versão optimista)", async () => {
    services.adminMedia.mockResolvedValue({ ok: true, value: [held] });
    const state = await saveMediaAction(
      PORTAL_IDLE,
      form({ ...video, id: held.id, version: "1", title: "Título alterado sintético" }),
    );
    expect(state.status).toBe("success");
    expect(services.saveMedia).toHaveBeenCalledWith(
      held.id,
      expect.objectContaining({
        title: "Título alterado sintético",
        thumbnail_key: "hcmDashboard",
      }),
      1,
    );
  });

  it("retirar nunca é bloqueado; vídeo retirado liberta a capa", async () => {
    services.adminMedia.mockResolvedValue({ ok: true, value: [{ ...held, status: "arquivado" }] });
    expect((await saveMediaAction(PORTAL_IDLE, form(video))).status).toBe("success");
  });

  it("vídeo importado só é aceite se existir no armazenamento aprovado (alojado: recusado)", async () => {
    services.adminMedia.mockResolvedValue({ ok: true, value: [] });
    const state = await saveMediaAction(
      PORTAL_IDLE,
      form({
        ...video,
        source_kind: "ficheiro",
        url: "/media/academia/0123456789abcdef0123456789abcdef.mp4",
      }),
    );
    expect(state.status).toBe("error");
    expect(services.saveMedia).not.toHaveBeenCalled();
  });

  it("perfil sem autorização: recusado antes de qualquer leitura ou escrita", async () => {
    dal.checkStaffAccess.mockResolvedValue({
      viewer: null,
      decision: { allowed: false, reason: "forbidden" },
    });
    const state = await saveMediaAction(PORTAL_IDLE, form(video));
    expect(state.status).toBe("error");
    expect(services.adminMedia).not.toHaveBeenCalled();
    expect(services.saveMedia).not.toHaveBeenCalled();
  });
});
