import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { hcmCaptures } from "@/content/hcm-gallery";

import { type MediaAsset, media, mediaSrc } from "./media";

const assets = Object.values(media) as MediaAsset[];

describe("registo de recursos visuais", () => {
  it.each(assets.map((a) => [a.id, a] as const))(
    "%s: ficheiros AVIF e WebP em todas as larguras",
    (_, asset) => {
      for (const w of asset.widths) {
        for (const f of ["avif", "webp"] as const) {
          expect(existsSync(join(process.cwd(), "public", mediaSrc(asset, w, f)))).toBe(true);
        }
      }
      expect(asset.widths[0]).toBe(asset.width);
    },
  );

  it("imagens ilustrativas têm texto alternativo que as declara fictícias; decorativas não têm", () => {
    for (const asset of assets) {
      if (asset.kind === "ilustrativa") expect(asset.alt).toMatch(/^Ilustração .+fictícios/);
      else expect(asset.alt).toBe("");
    }
  });

  it("nenhuma imagem ilustrativa entra na galeria de capturas reais homologadas", () => {
    const ids = assets.map((a) => a.id);
    expect(hcmCaptures.some((c) => ids.some((id) => c.src.includes(id)))).toBe(false);
  });
});
