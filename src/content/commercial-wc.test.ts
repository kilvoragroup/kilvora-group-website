import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { isHcmPricingPublic } from "@/config/commercial";

import { getContent } from "./index";
import { hcmCatalog } from "./catalog/hcm";
import { validCaptures, type HcmCapture } from "./hcm-gallery";
import { hcmPage } from "./hcm";
import { partnerProgram } from "./partner-program";
import { portfolioProjects, publishedProjects, type PortfolioProject } from "./portfolio";

const percent = /\d{1,3}(?:[.,]\d{1,2})?\s?(?:%|por\s?cento)/i;

describe("WC-HCM", () => {
  it("tem 6 benefícios e 12 cartões funcionais distribuídos pelos 4 domínios", () => {
    expect(hcmPage.benefits).toHaveLength(6);
    expect(hcmPage.features).toHaveLength(12);
    const ids = new Set(hcmPage.features.map((feature) => feature.id));
    expect(ids.size).toBe(12);
    const categories = new Set(hcmPage.categories.map((category) => category.id));
    for (const feature of hcmPage.features) expect(categories.has(feature.category)).toBe(true);
  });

  it("o catálogo é versionado e assinalado como oferta indicativa", () => {
    expect(hcmCatalog.version).toBe("3.1");
    expect(hcmCatalog.status).toBe("provisorio");
    expect(JSON.stringify(hcmCatalog.notices)).toMatch(/indicativa/);
  });

  it("o preçário fica oculto em Production sem autorização comercial expressa", () => {
    expect(isHcmPricingPublic({ VERCEL_ENV: "production" })).toBe(false);
    expect(
      isHcmPricingPublic({
        VERCEL_ENV: "production",
        KILVORA_HCM_PRICING_PUBLIC: "1",
      }),
    ).toBe(false);
    expect(
      isHcmPricingPublic({
        VERCEL_ENV: "production",
        KILVORA_HCM_PRICING_PUBLIC: "true",
      }),
    ).toBe(true);
    expect(isHcmPricingPublic({ VERCEL_ENV: "preview" })).toBe(true);
    expect(isHcmPricingPublic({})).toBe(true);
  });

  it("a galeria rejeita capturas vazias, em carregamento, com erro ou fora da pasta", () => {
    const base: HcmCapture = {
      id: "a",
      src: "/produtos/kilvora-hcm/painel.webp",
      alt: "Painel",
      caption: "Painel",
      device: "desktop",
      width: 1440,
      height: 900,
      state: "ok",
      syntheticData: true,
    };
    const states = (["empty", "loading", "error"] as const).map((state) => ({ ...base, state }));
    expect(
      validCaptures([base, ...states, { ...base, src: "/outro/x.png" }, { ...base, alt: " " }]),
    ).toEqual([base]);
  });

  it("o catálogo PDF publicado existe", () => {
    expect(existsSync(join(process.cwd(), "public", hcmPage.catalogPdf.href))).toBe(true);
  });
});

describe("WC-PORTFOLIO", () => {
  it("nenhum projecto é publicado sem autorização registada", () => {
    const pending: PortfolioProject = {
      ...portfolioProjects[0]!,
      authorization: "concedida",
      authorizationRef: null,
    };
    expect(publishedProjects([pending])).toEqual([]);
    expect(publishedProjects()).toEqual(
      portfolioProjects.filter((p) => p.authorization === "concedida" && p.authorizationRef),
    );
  });

  it("imagens de projectos pendentes não estão em public/", () => {
    for (const project of portfolioProjects.filter((p) => p.authorization !== "concedida")) {
      expect(project.images).toEqual([]);
      const dir = join(process.cwd(), "public", "portfolio", project.id);
      expect(existsSync(dir) ? readdirSync(dir) : []).toEqual([]);
    }
  });

  it("o conteúdo resolvido só expõe projectos publicados", () => {
    expect(getContent().portfolio.projects).toHaveLength(publishedProjects().length);
  });
});

describe("WC-PARTNER (confidencialidade)", () => {
  it("a página pública do programa não contém percentagens nem valores monetários", () => {
    for (const locale of ["pt-AO", "pt-BR"] as const) {
      const text = JSON.stringify(getContent(locale).partnerProgram);
      expect(text).not.toMatch(percent);
      expect(text).not.toMatch(/\bKz\b|R\$|margem|margens/i);
    }
  });

  it("o catálogo comercial público não contém regras de remuneração de parceiros", () => {
    expect(JSON.stringify(hcmCatalog)).not.toMatch(/comiss|revend|reseller|commission|parceir/i);
    expect(JSON.stringify(partnerProgram.benefits)).not.toMatch(percent);
  });
});
