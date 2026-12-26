"use client";

import Link from "next/link";
import { useState } from "react";

import { cx } from "@/lib/cx";

import { buttonClasses } from "./button";
import { type ArtIconName, ArtIcon, Ornament, UiIcon } from "./premium-icons";

export type WebPlanCard = {
  readonly id: string;
  readonly icon: ArtIconName;
  readonly name: string;
  readonly subtitle: string;
  readonly seal?: string;
  readonly creation: { readonly price: string; readonly items: readonly string[] };
  readonly maintenance: { readonly price: string; readonly items: readonly string[] };
};

/**
 * Planos de websites (referência Premium Transversal): alternância «Criação do website» /
 * «Manutenção mensal», cartão central em azul-noite. Valores do catálogo de websites aprovado
 * (Angola, Kz) e formatados no servidor.
 */
export function WebPlans({
  plans,
  labels,
  ctaHref,
}: {
  plans: readonly WebPlanCard[];
  labels: {
    eyebrow: string;
    title: string;
    modes: string;
    creation: string;
    maintenance: string;
    perProject: string;
    perMonth: string;
    cta: string;
    note: string;
  };
  ctaHref: string;
}) {
  const [mode, setMode] = useState<"creation" | "maintenance">("creation");
  return (
    <section id="websites" aria-labelledby="websites-titulo" className="bg-background py-section">
      <div className="max-w-content px-gutter mx-auto w-full">
        <header className="mb-9 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="kg-tag mb-3">{labels.eyebrow}</p>
            <h2 id="websites-titulo" className="text-heading kg-heading">
              {labels.title}
            </h2>
          </div>
          <div
            role="group"
            aria-label={labels.modes}
            className="border-border bg-elevated flex w-max gap-0.5 rounded-full border p-1 text-xs font-bold sm:text-sm"
          >
            {(["creation", "maintenance"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
                className={cx(
                  "rounded-full px-3 py-2 sm:px-4",
                  mode === value ? "bg-primary text-primary-foreground" : "text-foreground",
                )}
              >
                {value === "creation" ? labels.creation : labels.maintenance}
              </button>
            ))}
          </div>
        </header>

        <ul className="grid gap-4 lg:grid-cols-3 lg:gap-5">
          {plans.map((plan, i) => {
            const feature = i === 1;
            const data = plan[mode];
            return (
              <li key={plan.id} className="flex">
                <article
                  aria-labelledby={`web-${plan.id}`}
                  data-surface={feature ? "navy" : undefined}
                  className={cx(
                    "kg-card flex w-full flex-col p-7 sm:p-8",
                    feature && "kg-card-feature text-foreground",
                  )}
                >
                  <Ornament />
                  <div className="flex items-center justify-between gap-3">
                    <ArtIcon name={plan.icon} className="size-12 sm:size-14.5" />
                    {feature && plan.seal && (
                      <span className="border-gold/55 text-gold rounded-full border px-3 py-1.5 text-xs font-bold tracking-wide">
                        {plan.seal}
                      </span>
                    )}
                  </div>
                  <h3 id={`web-${plan.id}`} className="kg-heading mt-4 text-3xl sm:mt-6">
                    {plan.name}
                  </h3>
                  <p className="text-muted-foreground mt-1 text-sm">{plan.subtitle}</p>
                  <p className="mt-5 text-3xl font-bold tracking-tight tabular-nums">
                    {data.price}{" "}
                    <small className="text-sm font-bold tracking-normal">
                      / {mode === "creation" ? labels.perProject : labels.perMonth}
                    </small>
                  </p>
                  <ul className="border-border mt-5 flex-1 border-t pt-5 text-sm">
                    {data.items.map((item) => (
                      <li key={item} className="mb-3 flex items-start gap-2.5">
                        <UiIcon name="check" className="text-gold mt-0.5 size-4.5" />
                        {item}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={ctaHref}
                    className={buttonClasses(feature ? "accent" : "ink", "md", "mt-4 w-fit")}
                  >
                    {labels.cta}
                    <UiIcon name="ne" className="size-4" />
                  </Link>
                </article>
              </li>
            );
          })}
        </ul>
        <p className="text-muted-foreground mx-auto mt-6 max-w-3xl text-center text-sm">
          {labels.note}
        </p>
      </div>
    </section>
  );
}
