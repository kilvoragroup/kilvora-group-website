import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { academySlots } from "@/content/academy";

describe("M12 — capas da Academia", () => {
  it("o índice cobre exactamente os mesmos cartões que a biblioteca", () => {
    const path = "supabase/migrations/20261228120000_web_academy_cover.sql";
    const sql = readFileSync(path, "utf8");
    const predicate = sql.match(/thumbnail_key in \(([^)]+)\)/)?.[1] ?? "";
    const keys = Array.from(predicate.matchAll(/'([^']+)'/g), (match) => match[1]);
    expect(keys.sort()).toEqual(academySlots.map((slot) => slot.id).sort());
  });
});
