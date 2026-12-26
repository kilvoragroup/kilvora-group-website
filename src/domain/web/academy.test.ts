import { describe, expect, it } from "vitest";

import { academySlots } from "@/content/academy";
import { isMediaKey } from "@/domain/web/premium";

import { academyCoverConflict, inTab, linkAcademy, normaliseSearch } from "./academy";

const video = (
  over: Partial<{
    id: string;
    title: string;
    thumbnailKey: string | null;
    product: string | null;
    kind: string;
  }>,
) => ({
  id: "v1",
  title: "Vídeo",
  kind: "video",
  thumbnailKey: "hcmDashboard",
  product: "hcm",
  ...over,
});

describe("biblioteca da Academia", () => {
  it("seis cartões com capas distintas, todas no registo de imagens", () => {
    expect(academySlots).toHaveLength(6);
    expect(new Set(academySlots.map((s) => s.id)).size).toBe(6);
    for (const slot of academySlots) {
      expect(isMediaKey(slot.id)).toBe(true);
      expect(slot.views[0]).toBe(slot.id);
      for (const view of slot.views) expect(isMediaKey(view)).toBe(true);
    }
  });

  it("o vídeo ocupa o lugar do cartão pela capa, mesmo com outro título, sem duplicar", () => {
    const item = video({ title: "Título completamente novo" });
    const { cards, extras } = linkAcademy(academySlots, [item]);
    expect(cards).toHaveLength(6);
    expect(cards[0]!.item).toBe(item);
    expect(cards.slice(1).every((c) => c.item === null)).toBe(true);
    expect(extras).toEqual([]);
  });

  it("outros conteúdos publicados aparecem a seguir; produto diferente não substitui", () => {
    const other = video({ id: "v2", thumbnailKey: "hcmDashboard", product: "pos" });
    const doc = video({ id: "v3", kind: "documento" });
    const second = video({ id: "v4" });
    const first = video({ id: "v5" });
    const { cards, extras } = linkAcademy(academySlots, [first, other, doc, second]);
    expect(cards[0]!.item).toBe(first);
    expect(extras).toEqual([other, doc, second]);
  });

  it("separadores e pesquisa", () => {
    expect(inTab("todos", "comercial")).toBe(true);
    expect(inTab("formacao", "tutorial")).toBe(true);
    expect(inTab("comercial", "formacao")).toBe(false);
    expect(inTab("comercial", "demonstracao")).toBe(true);
    expect(normaliseSearch(" Formação ")).toBe("formacao");
  });

  it("capa já ocupada: recusa outro vídeo activo; o próprio registo, retirados e outro produto não contam", () => {
    const slots = academySlots.map((s) => s.id);
    const held = {
      id: "v1",
      kind: "video",
      thumbnailKey: "hcmDashboard",
      product: "hcm",
      status: "publicado",
    };
    const records = [held];
    // Mesmo registo com outro título (editar): sem conflito, sem perda de vínculo.
    expect(academyCoverConflict({ ...held, status: "rascunho" }, records, slots)).toBe(false);
    // Novo vídeo com a mesma capa e produto: conflito (evita substituição silenciosa/duplicação).
    expect(academyCoverConflict({ ...held, id: null }, records, slots)).toBe(true);
    expect(academyCoverConflict({ ...held, id: "v2", status: "rascunho" }, records, slots)).toBe(
      true,
    );
    // Retirar nunca é bloqueado; um vídeo retirado liberta a capa.
    expect(academyCoverConflict({ ...held, id: "v2", status: "arquivado" }, records, slots)).toBe(
      false,
    );
    expect(
      academyCoverConflict({ ...held, id: null }, [{ ...held, status: "arquivado" }], slots),
    ).toBe(false);
    // Outro produto, documento ou capa fora dos cartões: sem conflito.
    expect(academyCoverConflict({ ...held, id: null, product: "pos" }, records, slots)).toBe(false);
    expect(academyCoverConflict({ ...held, id: null, kind: "documento" }, records, slots)).toBe(
      false,
    );
    expect(
      academyCoverConflict({ ...held, id: null, thumbnailKey: "heroEmpresarial" }, records, slots),
    ).toBe(false);
  });
});
