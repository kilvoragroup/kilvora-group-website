import { describe, expect, it } from "vitest";

import { isSameOrigin, parseTracking, WindowLimiter } from "./tracking";

const ID = "11111111-2222-4333-8444-555555555555";

describe("C9-W — contagem anónima de campanhas", () => {
  it("aceita só JSON curto com uuid e tipo válidos", () => {
    expect(parseTracking(JSON.stringify({ id: ID, kind: "impressao" }))).toEqual({
      id: ID,
      kind: "impressao",
    });
    expect(parseTracking(JSON.stringify({ id: ID, kind: "visita" }))).toBeNull();
    expect(parseTracking(JSON.stringify({ id: "x", kind: "clique" }))).toBeNull();
    expect(parseTracking("não é json")).toBeNull();
    expect(
      parseTracking(JSON.stringify({ id: ID, kind: "clique", pad: "x".repeat(300) })),
    ).toBeNull();
  });

  it("só a própria origem", () => {
    expect(isSameOrigin("https://kilvora.example", "kilvora.example")).toBe(true);
    expect(isSameOrigin("https://outro.example", "kilvora.example")).toBe(false);
    expect(isSameOrigin(null, "kilvora.example")).toBe(false);
  });

  it("limita por janela e por chave, com memória limitada", () => {
    const limiter = new WindowLimiter(2, 60_000, 3);
    expect([1, 2, 3].map(() => limiter.allow("a", 0))).toEqual([true, true, false]);
    expect(limiter.allow("a", 60_000)).toBe(true);
    expect(limiter.allow("b", 60_000)).toBe(true);
  });
});
