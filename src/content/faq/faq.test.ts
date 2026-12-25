import { describe, expect, it } from "vitest";

import { isLocalizedText } from "../types";
import { faqAreas, faqCatalog, faqInventory, matchesFaq, resolveFaq, type FaqEntry } from "./index";

const texts = (e: FaqEntry): string[] =>
  [e.question, e.answer]
    .filter((t) => t !== null)
    .flatMap((t) => (isLocalizedText(t) ? [t["pt-AO"], t["pt-BR"]] : [t as string]));

describe("catálogo FAQ (DP-WEB-16)", () => {
  it("tem ids únicos, prefixados pela área e relacionados existentes", () => {
    const ids = faqCatalog.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const prefix: Record<string, string> = { "service-desk": "sd-" };
    for (const e of faqCatalog) {
      expect(e.id).toMatch(/^[a-z0-9][a-z0-9-]{2,79}$/);
      expect(e.id.startsWith(prefix[e.area] ?? `${e.area}-`)).toBe(true);
      for (const r of e.related ?? []) expect(ids).toContain(r);
    }
  });

  it("publica só com resposta, fonte, responsável e data de revisão; rascunho sem resposta", () => {
    for (const e of faqCatalog) {
      if (e.status === "publicada") expect(e.answer).not.toBeNull();
      else expect(e.answer).toBeNull();
      expect(e.source.length).toBeGreaterThan(3);
      expect(e.owner.length).toBeGreaterThan(3);
      expect(e.reviewedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("não contém valores, percentagens nem condições comerciais reservadas", () => {
    for (const e of faqCatalog) {
      for (const t of texts(e)) {
        expect(t).not.toMatch(/\d\s?%|\bKz\b|R\$|\bAOA\b|\bBRL\b/);
        expect(t.toLowerCase()).not.toMatch(/comiss[aã]o\D{0,20}\d/);
        expect(t).not.toMatch(/supabase|vercel|pgtap|\brls\b|migra[cç][aã]o M\d/i);
      }
    }
  });

  it("cobre todas as áreas, com perto de 180 perguntas", () => {
    const inv = faqInventory();
    expect(inv.map((i) => i.area)).toEqual([...faqAreas]);
    for (const i of inv) expect(i.published + i.drafts).toBeGreaterThan(0);
    expect(faqCatalog.length).toBeGreaterThanOrEqual(170);
  });

  it("resolveFaq devolve só publicadas e aplica a camada administrável", () => {
    const base = resolveFaq("pt-AO");
    expect(base.length).toBe(faqCatalog.filter((e) => e.status === "publicada").length);
    const first = base[0];
    const merged = resolveFaq("pt-AO", {
      hidden: [first.id],
      entries: [
        {
          key: "grupo-nova-pergunta",
          area: "grupo",
          category: "geral",
          question_ao: "Pergunta nova da administração?",
          question_br: null,
          answer_ao: "Resposta publicada pela administração.",
          answer_br: null,
          availability: "nao-aplicavel",
          source: "Consola",
          owner: "Comercial",
          reviewed_at: "2026-12-25",
          sort: 1,
        },
      ],
    });
    expect(merged.find((i) => i.id === first.id)).toBeUndefined();
    expect(merged.find((i) => i.id === "grupo-nova-pergunta")?.origin).toBe("administracao");
  });

  it("pesquisa sem acentos e por várias palavras", () => {
    const item = resolveFaq("pt-AO").find((i) => i.id === "hcm-o-que-e");
    expect(item).toBeDefined();
    expect(matchesFaq(item!, "plataforma CAPITAL")).toBe(true);
    expect(matchesFaq(item!, "inexistentexyz")).toBe(false);
  });
});
