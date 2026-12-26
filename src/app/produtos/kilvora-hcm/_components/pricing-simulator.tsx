"use client";

import { useId, useMemo, useState } from "react";

import { LinkButton } from "@/components/button";
import { mailtoHref } from "@/config/contacts";
import type { Content } from "@/content";
import type { Market } from "@/content/catalog/hcm";
import { formatMoney, simulate, type Cycle, type SimulationInput } from "@/domain/hcm-pricing";
import { simulationToParams } from "@/domain/portal/commercial-hcm";

type Catalog = Content["hcm"]["catalog"];

const selectClass =
  "border-input bg-background focus-visible:ring-ring mt-1 block h-11 w-full rounded-md border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none";

/**
 * Simulador comercial v3.1. Recebe o catálogo central (só quando o preçário é publicável) e
 * calcula com o motor de domínio; não guarda nem envia dados. O pedido de proposta abre o
 * cliente de email com o resumo da simulação (sem confirmação fictícia de envio).
 */
export function PricingSimulator({
  catalog,
  labels,
  portalProposalPath = null,
  portalDemoPath = null,
}: {
  catalog: Catalog;
  labels: {
    markets: Record<Market, string>;
    cycles: Record<Cycle, string>;
    proposal: string;
    portalProposal: string;
    demo: string;
  };
  /** WC.INT-HCM: com o portal activo, pedido de proposta no MY KILVORA (só escolhas no URL). */
  portalProposalPath?: string | null;
  /** WC.INT-HCM: pedido de DEMO pré-preenchido (mercado e colaboradores) no MY KILVORA. */
  portalDemoPath?: string | null;
}) {
  const id = useId();
  const [input, setInput] = useState<SimulationInput>({
    market: "ao",
    employees: 85,
    cycle: "annual",
    storageId: null,
    supportId: "standard",
    testEnvironment: false,
    implementationId: "self-service",
    migration: false,
    trainingId: null,
  });
  const set = (patch: Partial<SimulationInput>) =>
    setInput((current) => ({ ...current, ...patch }));
  const result = useMemo(() => simulate(catalog, input), [catalog, input]);
  const money = (value: number) => formatMoney(value, input.market);

  const summary =
    result.kind === "quote"
      ? [
          `Simulação Kilvora HCM (catálogo v${catalog.version}, indicativa)`,
          `Mercado: ${labels.markets[input.market]}`,
          `Colaboradores activos: ${input.employees} (${result.tierName})`,
          `Ciclo: ${labels.cycles[input.cycle]}`,
          ...result.lines.map((line) => `- ${line.label}: ${money(line.amount)}`),
          `Primeiro ano (anual): ${money(result.firstYearAnnual)}`,
        ].join("\n")
      : `Pedido de proposta Kilvora HCM — ${input.employees} colaboradores activos`;
  const proposalHref = mailtoHref("Pedido de proposta — Kilvora HCM", summary);

  return (
    <div className="grid gap-8 lg:grid-cols-5" data-testid="hcm-simulador">
      <form
        className="kg-card grid content-start gap-4 p-6 sm:grid-cols-2 lg:col-span-3 lg:p-8"
        onSubmit={(e) => e.preventDefault()}
      >
        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-semibold">Mercado</legend>
          <div className="mt-2 flex flex-wrap gap-4">
            {(Object.keys(labels.markets) as Market[]).map((market) => (
              <label key={market} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name={`${id}-market`}
                  value={market}
                  checked={input.market === market}
                  onChange={() => set({ market })}
                  className="accent-primary size-4"
                />
                {labels.markets[market]}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="text-sm font-semibold">
          Colaboradores activos
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={5000}
            value={Number.isFinite(input.employees) ? input.employees : ""}
            onChange={(e) => set({ employees: Number.parseInt(e.target.value, 10) })}
            className={selectClass}
            aria-describedby={`${id}-employees-hint`}
          />
          <span
            id={`${id}-employees-hint`}
            className="text-muted-foreground mt-1 block text-xs font-normal"
          >
            De 1 a 1.000 no preçário público; acima, Corporate sob consulta.
          </span>
        </label>
        <label className="text-sm font-semibold">
          Ciclo de pagamento
          <select
            value={input.cycle}
            onChange={(e) => set({ cycle: e.target.value as Cycle })}
            className={selectClass}
          >
            {(Object.keys(labels.cycles) as Cycle[]).map((cycle) => (
              <option key={cycle} value={cycle}>
                {labels.cycles[cycle]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Armazenamento adicional
          <select
            value={input.storageId ?? ""}
            onChange={(e) => set({ storageId: e.target.value || null })}
            className={selectClass}
          >
            <option value="">Sem adicional</option>
            {catalog.storage.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label} · {money(item.price[input.market])}/mês
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Suporte
          <select
            value={input.supportId}
            onChange={(e) => set({ supportId: e.target.value })}
            className={selectClass}
          >
            {catalog.support.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
                {item.price[input.market] > 0
                  ? ` · ${money(item.price[input.market])}/mês`
                  : " · incluído"}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Implementação
          <select
            value={input.implementationId}
            onChange={(e) => set({ implementationId: e.target.value })}
            className={selectClass}
          >
            {catalog.implementation.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
                {item.price[input.market]
                  ? ` · ${money(item.price[input.market] ?? 0)}`
                  : " · gratuita"}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Formação remota
          <select
            value={input.trainingId ?? ""}
            onChange={(e) => set({ trainingId: e.target.value || null })}
            className={selectClass}
          >
            <option value="">Sem formação adicional</option>
            {catalog.services
              .filter((item) => item.id.startsWith("training-"))
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label} · {money(item.price[input.market] ?? 0)}
                </option>
              ))}
          </select>
        </label>
        <div className="flex flex-col gap-3 text-sm sm:col-span-2 sm:flex-row sm:gap-8">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={input.migration}
              onChange={(e) => set({ migration: e.target.checked })}
              className="accent-primary size-4"
            />
            Migração de dados pela KILVORA
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={input.testEnvironment}
              onChange={(e) => set({ testEnvironment: e.target.checked })}
              className="accent-primary size-4"
            />
            {catalog.testEnvironment.label}
          </label>
        </div>
      </form>

      <section
        aria-labelledby={`${id}-result`}
        aria-live="polite"
        data-surface="navy"
        className="kg-result text-foreground rounded-2xl p-6 lg:col-span-2 lg:self-start lg:p-8"
      >
        <h3 id={`${id}-result`} className="text-title font-semibold">
          Estimativa indicativa
        </h3>
        {result.kind === "quote" ? (
          <>
            <p className="text-muted-foreground mt-1 text-sm" data-testid="hcm-escalao">
              Escalão {result.tierName}
            </p>
            <ul className="divide-border mt-4 divide-y text-sm">
              {result.lines.map((line) => (
                <li key={line.label} className="flex justify-between gap-4 py-2">
                  <span>
                    {line.label}
                    <span className="text-muted-foreground block text-xs">
                      {line.kind === "recurring" ? "mensal" : "serviço único"}
                    </span>
                  </span>
                  <span className="tabular-nums">{money(line.amount)}</span>
                </li>
              ))}
            </ul>
            <dl className="border-border mt-4 space-y-2 border-t pt-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt>Mensalidade recorrente</dt>
                <dd className="font-semibold tabular-nums">{money(result.monthlyRecurring)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>Primeiro ano em pagamento anual</dt>
                <dd className="font-semibold tabular-nums" data-testid="hcm-primeiro-ano">
                  {money(result.firstYearAnnual)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>Renovação anual estimada</dt>
                <dd className="tabular-nums">{money(result.annualRenewal)}</dd>
              </div>
              <div className="text-heading flex justify-between gap-4 pt-2">
                <dt className="text-base font-semibold">Primeiro pagamento</dt>
                <dd className="text-primary text-base font-semibold tabular-nums">
                  {money(result.firstPayment)}
                </dd>
              </div>
            </dl>
          </>
        ) : (
          <p className="mt-3 text-sm" data-testid="hcm-sob-consulta">
            {result.kind === "corporate"
              ? "Acima de 1.000 colaboradores: plano Corporate, com proposta individual após diagnóstico."
              : result.kind === "on-request"
                ? "Migração acima de 500 colaboradores: sob orçamento. Desmarque a migração para estimar o restante."
                : "Indique um número de colaboradores activos entre 1 e 1.000."}
          </p>
        )}
        <p className="text-muted-foreground mt-4 text-xs">
          Valores sem impostos; não constitui proposta nem compromisso de preço.
        </p>
        {portalProposalPath && result.kind === "quote" && (
          <LinkButton
            href={`${portalProposalPath}?${new URLSearchParams(simulationToParams(input)).toString()}`}
            variant="accent"
            className="mt-4 w-full"
          >
            {labels.portalProposal}
          </LinkButton>
        )}
        <LinkButton
          href={proposalHref}
          variant={portalProposalPath && result.kind === "quote" ? "outline" : "accent"}
          className="mt-4 w-full"
        >
          {labels.proposal}
        </LinkButton>
        {portalDemoPath && (
          <LinkButton
            href={`${portalDemoPath}?${new URLSearchParams({
              mercado: input.market,
              colaboradores: String(input.employees),
            }).toString()}`}
            variant="outline"
            className="mt-4 w-full"
          >
            {labels.demo}
          </LinkButton>
        )}
      </section>
    </div>
  );
}
