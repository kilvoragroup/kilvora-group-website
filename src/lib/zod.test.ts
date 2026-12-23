import { describe, expect, it } from "vitest";
import { globalConfig } from "zod/v4/core";

import { z } from "./zod";

describe("Zod sem JIT (compatível com a CSP sem eval)", () => {
  it("activa o modo jitless e mantém a validação", () => {
    expect(globalConfig.jitless).toBe(true);
    expect(z.object({ a: z.string() }).safeParse({ a: "x" }).success).toBe(true);
    expect(z.object({ a: z.string() }).safeParse({ a: 1 }).success).toBe(false);
  });
});
