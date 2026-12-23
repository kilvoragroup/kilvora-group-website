"use client";

import { useId, useState } from "react";

import { ChevronDownIcon } from "@/components/icons";
import type { Content } from "@/content";
import { cx } from "@/lib/cx";

type Page = Content["hcm"]["page"];

/** Doze cartões funcionais com filtro por domínio e detalhe expansível (teclado e leitores de ecrã). */
export function FeatureExplorer({
  categories,
  features,
  labels,
}: {
  categories: Page["categories"];
  features: Page["features"];
  labels: Page["featureLabels"];
}) {
  const [active, setActive] = useState<string>("todos");
  const [open, setOpen] = useState<string | null>(null);
  const baseId = useId();
  const visible = features.filter((feature) => active === "todos" || feature.category === active);

  return (
    <div>
      <div role="group" aria-label="Filtrar por domínio" className="flex flex-wrap gap-2">
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            aria-pressed={active === category.id}
            onClick={() => setActive(category.id)}
            className={cx(
              "focus-visible:ring-ring rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none motion-reduce:transition-none",
              active === category.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background hover:bg-muted",
            )}
          >
            {category.label}
          </button>
        ))}
      </div>
      <p className="text-muted-foreground mt-4 text-sm" aria-live="polite">
        {visible.length} {labels.showing}
      </p>
      <ul
        className="mt-6 grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3"
        data-testid="hcm-features"
      >
        {visible.map((feature) => {
          const expanded = open === feature.id;
          const panelId = `${baseId}-${feature.id}`;
          const categoryLabel = categories.find((c) => c.id === feature.category)?.label;
          return (
            <li
              key={feature.id}
              className={cx(
                "bg-background flex flex-col rounded-xl border p-5 transition-shadow motion-reduce:transition-none",
                expanded ? "border-primary shadow-md" : "border-border",
              )}
            >
              <p className="border-highlight text-foreground self-start rounded-sm border px-2 py-0.5 text-xs font-semibold tracking-wide uppercase">
                {categoryLabel}
              </p>
              <h3 className="text-title mt-3 font-semibold">{feature.title}</h3>
              <p className="text-muted-foreground mt-2 text-sm text-pretty">{feature.summary}</p>
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => setOpen(expanded ? null : feature.id)}
                className="text-primary focus-visible:ring-ring mt-4 inline-flex items-center gap-1 self-start rounded-sm text-sm font-semibold underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
              >
                {expanded ? labels.hide : labels.details}
                <ChevronDownIcon
                  className={cx(
                    "size-4 transition-transform motion-reduce:transition-none",
                    expanded && "rotate-180",
                  )}
                />
                <span className="sr-only">: {feature.title}</span>
              </button>
              <div
                id={panelId}
                hidden={!expanded}
                className="border-border mt-4 border-t pt-4 text-sm"
              >
                <ul className="space-y-1.5">
                  {feature.details.map((detail) => (
                    <li key={detail} className="flex gap-2">
                      <span aria-hidden="true" className="bg-highlight mt-2 h-0.5 w-3 shrink-0" />
                      <span>{detail}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3">
                  <span className="font-semibold">{labels.profiles}:</span>{" "}
                  <span className="text-muted-foreground">{feature.profiles.join(" · ")}</span>
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
