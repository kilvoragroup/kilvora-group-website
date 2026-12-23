import { describe, expect, it } from "vitest";

import { hcmCatalog } from "@/content/catalog/hcm";
import { resolve } from "@/content/types";

import { annualPrice, findTier, formatMoney, simulate, type SimulationInput } from "./hcm-pricing";

// Exemplo oficial da proposta v3.1 (diap. 26–27): 85 activos, Professional 100, +5 GB,
// implementação assistida, migração e formação de 4 horas, pagamento anual.
const example: SimulationInput = {
  market: "ao",
  employees: 85,
  cycle: "annual",
  storageId: "storage-5",
  supportId: "standard",
  testEnvironment: false,
  implementationId: "assistida",
  migration: true,
  trainingId: "training-4h",
};

describe("catálogo HCM v3.1", () => {
  it("tem nove escalões contíguos de 1 a 1.000 colaboradores", () => {
    expect(hcmCatalog.tiers).toHaveLength(9);
    hcmCatalog.tiers.forEach((tier, index) => {
      const previous = hcmCatalog.tiers[index - 1];
      expect(tier.minEmployees).toBe(previous ? previous.maxEmployees + 1 : 1);
    });
    expect(hcmCatalog.tiers.at(-1)?.maxEmployees).toBe(1000);
  });

  it("reproduz os preços anuais publicados na proposta (−10% só na base)", () => {
    const annual = hcmCatalog.tiers.map((tier) => [
      formatMoney(annualPrice(hcmCatalog, tier.monthly.ao), "ao"),
      formatMoney(annualPrice(hcmCatalog, tier.monthly.br), "br"),
    ]);
    expect(annual[0]).toEqual(["324.000 Kz", "R$ 2.689,20"]);
    expect(annual[2]).toEqual(["918.000 Kz", "R$ 8.629,20"]);
    expect(annual[8]).toEqual(["5.670.000 Kz", "R$ 59.389,20"]);
  });
});

describe("simulador HCM", () => {
  it("reproduz o exemplo oficial de Angola", () => {
    const result = simulate(hcmCatalog, example);
    expect(result.kind).toBe("quote");
    if (result.kind !== "quote") return;
    expect(result.tierName).toBe("Professional 100");
    expect(result.firstYearAnnual).toBe(1_153_000);
    expect(result.annualRenewal).toBe(978_000);
  });

  it("reproduz o exemplo oficial do Brasil com o catálogo resolvido em pt-BR", () => {
    const result = simulate(resolve(hcmCatalog, "pt-BR"), { ...example, market: "br" });
    if (result.kind !== "quote") throw new Error(result.kind);
    expect(formatMoney(result.firstYearAnnual, "br")).toBe("R$ 10.174,20");
    expect(formatMoney(result.annualRenewal, "br")).toBe("R$ 8.977,20");
  });

  it("no ciclo mensal cobra a primeira mensalidade e os serviços únicos", () => {
    const result = simulate(hcmCatalog, { ...example, cycle: "monthly" });
    if (result.kind !== "quote") throw new Error(result.kind);
    expect(result.monthlyRecurring).toBe(90_000);
    expect(result.firstPayment).toBe(90_000 + 175_000);
  });

  it("escolhe o escalão pela capacidade e encaminha casos fora do preço público", () => {
    expect(findTier(hcmCatalog, 26)?.id).toBe("starter-50");
    expect(simulate(hcmCatalog, { ...example, employees: 1001 }).kind).toBe("corporate");
    expect(simulate(hcmCatalog, { ...example, employees: 0 }).kind).toBe("invalid");
    expect(simulate(hcmCatalog, { ...example, employees: 600 }).kind).toBe("on-request");
    expect(simulate(hcmCatalog, { ...example, employees: 600, migration: false }).kind).toBe(
      "quote",
    );
  });

  it("recusa opções desconhecidas e valores sob orçamento", () => {
    expect(() => simulate(hcmCatalog, { ...example, storageId: "x" })).toThrow();
    expect(() => simulate(hcmCatalog, { ...example, trainingId: "integration" })).toThrow();
  });
});
