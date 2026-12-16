import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

import InternoLayout, { metadata } from "./layout";

/**
 * Portal desligado (cenário 9 do G1): o layout cobre TODAS as rotas `/interno/*`, incluindo as
 * novas da administração MY KILVORA (`/interno/admin/equipas`, `/interno/admin/organizacoes`).
 */
afterEach(() => {
  vi.unstubAllEnvs();
});

function enablePortal() {
  // Valores FICTÍCIOS.
  vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_ficticia_teste_000");
}

describe("layout de /interno", () => {
  it("portal desligado → 404 (notFound), sem renderizar o conteúdo", () => {
    vi.stubEnv("NEXT_PUBLIC_PORTAL_ENABLED", "");
    expect(() => InternoLayout({ children: "consola" })).toThrow("NOT_FOUND");
  });

  it("flag ligada sem configuração Supabase → 404", () => {
    enablePortal();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    expect(() => InternoLayout({ children: "consola" })).toThrow("NOT_FOUND");
  });

  it("portal ligado → renderiza o conteúdo", () => {
    enablePortal();
    expect(InternoLayout({ children: "consola" })).toBe("consola");
  });

  it("nunca é indexável", () => {
    expect(metadata.robots).toMatchObject({ index: false, follow: false, nocache: true });
  });
});
