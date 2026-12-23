/**
 * Motor do simulador comercial Kilvora HCM v3.1 (puro, sem E/S; usado no servidor e no navegador).
 *
 * Lê SEMPRE o catálogo central (`src/content/catalog/hcm.ts`): nenhum valor é repetido aqui.
 * Montantes inteiros: kwanzas em Angola, centavos no Brasil (sem vírgula flutuante).
 * Resultado indicativo; não constitui proposta, cotação nem compromisso de preço.
 */
import type { Market } from "@/content/catalog/hcm";

type Price = { ao: number | null; br: number | null };
type Priced = { id: string; label: unknown; price: Price };

/** Forma mínima do catálogo (aceita o catálogo bruto ou já resolvido para uma variante). */
export type PricingCatalog = {
  annualDiscountOnBase: number;
  tiers: readonly {
    id: string;
    name: string;
    minEmployees: number;
    maxEmployees: number;
    monthly: { ao: number; br: number };
  }[];
  storage: readonly Priced[];
  support: readonly Priced[];
  testEnvironment: Priced;
  implementation: readonly Priced[];
  services: readonly Priced[];
};

export type Cycle = "monthly" | "annual";

export type SimulationInput = {
  market: Market;
  employees: number;
  cycle: Cycle;
  storageId: string | null;
  supportId: string;
  testEnvironment: boolean;
  implementationId: string;
  migration: boolean;
  trainingId: string | null;
};

export type SimulationLine = { label: string; amount: number; kind: "recurring" | "one-off" };

export type SimulationResult =
  | { kind: "invalid"; reason: "employees" }
  | { kind: "corporate" }
  | { kind: "on-request"; reason: "migration" }
  | {
      kind: "quote";
      tierId: string;
      tierName: string;
      lines: SimulationLine[];
      /** Recorrente mensal (base + extras). */
      monthlyRecurring: number;
      /** Serviços únicos. */
      oneOff: number;
      /** Primeiro ano em pagamento anual antecipado (base com desconto, extras e serviços sem). */
      firstYearAnnual: number;
      /** Renovação anual estimada (base com desconto + extras). */
      annualRenewal: number;
      /** Primeiro pagamento no ciclo escolhido. */
      firstPayment: number;
    };

const MAX_PUBLIC_EMPLOYEES = 1000;

function pick<T extends Priced>(items: readonly T[], id: string | null): T | null {
  if (id === null) return null;
  const item = items.find((entry) => entry.id === id);
  if (!item) throw new Error(`Opção desconhecida no catálogo: ${id}`);
  return item;
}

function amount(price: Price, market: Market): number {
  const value = price[market];
  if (value === null) throw new Error("Valor sob orçamento não pode entrar no cálculo.");
  return value;
}

/** Desconto anual aplicado à subscrição base (em percentagem inteira do catálogo). */
function annualBase(monthly: number, discount: number): number {
  return Math.round((monthly * 12 * (100 - discount)) / 100);
}

export function findTier(catalog: PricingCatalog, employees: number) {
  return (
    catalog.tiers.find(
      (tier) => employees >= tier.minEmployees && employees <= tier.maxEmployees,
    ) ?? null
  );
}

export function simulate(catalog: PricingCatalog, input: SimulationInput): SimulationResult {
  const { market, employees } = input;
  if (!Number.isInteger(employees) || employees < 1)
    return { kind: "invalid", reason: "employees" };
  if (employees > MAX_PUBLIC_EMPLOYEES) return { kind: "corporate" };
  const tier = findTier(catalog, employees);
  if (!tier) return { kind: "invalid", reason: "employees" };

  const lines: SimulationLine[] = [];
  const recurring = (label: string, value: number) => {
    if (value > 0) lines.push({ label, amount: value, kind: "recurring" });
    return value;
  };
  const oneOff = (label: string, value: number) => {
    if (value > 0) lines.push({ label, amount: value, kind: "one-off" });
    return value;
  };

  const base = recurring(`Subscrição base · ${tier.name}`, tier.monthly[market]);
  let extras = 0;
  const storage = pick(catalog.storage, input.storageId);
  if (storage) extras += recurring(labelOf(storage.label), amount(storage.price, market));
  const support = pick(catalog.support, input.supportId);
  if (support)
    extras += recurring(`Suporte ${labelOf(support.label)}`, amount(support.price, market));
  if (input.testEnvironment) {
    extras += recurring(
      labelOf(catalog.testEnvironment.label),
      amount(catalog.testEnvironment.price, market),
    );
  }

  let services = 0;
  const implementation = pick(catalog.implementation, input.implementationId);
  if (implementation) {
    services += oneOff(
      `Implementação ${labelOf(implementation.label)}`,
      amount(implementation.price, market),
    );
  }
  if (input.migration) {
    if (employees > 500) return { kind: "on-request", reason: "migration" };
    const migration = pick(catalog.services, employees <= 100 ? "migration-100" : "migration-500");
    if (migration) services += oneOff(labelOf(migration.label), amount(migration.price, market));
  }
  const training = pick(catalog.services, input.trainingId);
  if (training) services += oneOff(labelOf(training.label), amount(training.price, market));

  const monthlyRecurring = base + extras;
  const annualRenewal = annualBase(base, catalog.annualDiscountOnBase) + extras * 12;
  const firstYearAnnual = annualRenewal + services;
  const firstPayment = input.cycle === "annual" ? firstYearAnnual : monthlyRecurring + services;

  return {
    kind: "quote",
    tierId: tier.id,
    tierName: tier.name,
    lines,
    monthlyRecurring,
    oneOff: services,
    firstYearAnnual,
    annualRenewal,
    firstPayment,
  };
}

/** Rótulos do catálogo podem ser variantes pt-AO/pt-BR já resolvidas (string) no cliente. */
function labelOf(label: unknown): string {
  if (typeof label === "string") return label;
  if (label && typeof label === "object" && "pt-AO" in label)
    return String((label as Record<string, string>)["pt-AO"]);
  return "";
}

export function annualPrice(catalog: PricingCatalog, monthly: number): number {
  return annualBase(monthly, catalog.annualDiscountOnBase);
}

/** Formata um montante do mercado: «85.000 Kz» ou «R$ 8.629,20». */
export function formatMoney(value: number, market: Market): string {
  if (!Number.isInteger(value) || value < 0) throw new Error(`Montante inválido: ${value}`);
  const thousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  if (market === "ao") return `${thousands(value)} Kz`;
  const reais = Math.floor(value / 100);
  const cents = value % 100;
  return cents === 0
    ? `R$ ${thousands(reais)}`
    : `R$ ${thousands(reais)},${String(cents).padStart(2, "0")}`;
}
