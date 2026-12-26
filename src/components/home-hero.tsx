"use client";

import { type ReactNode, useState } from "react";

import { cx } from "@/lib/cx";

export type HeroStage = {
  /** Rótulo do separador («Grupo», «Kilvora POS»…). */
  readonly label: string;
  /** Texto do destaque (servidor). */
  readonly copy: ReactNode;
  /** Visual à direita (imagem emoldurada ou gráfico conceptual); ausente no destaque do grupo. */
  readonly visual?: ReactNode;
};

/**
 * Destaque do início (referência Premium Transversal): fotografia institucional, fitas douradas,
 * mudança entre Grupo, POS, HCM e Core e pausa da animação. Os conteúdos vêm do servidor; aqui
 * só se escolhe o destaque visível. Sem rotação automática (o utilizador escolhe).
 */
export function HomeHero({
  background,
  stages,
  labels,
}: {
  background: ReactNode;
  stages: readonly HeroStage[];
  labels: { group: string; pause: string; resume: string };
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const stage = stages[index]!;
  const product = Boolean(stage.visual);

  return (
    <section
      id="inicio"
      aria-roledescription="destaque"
      data-tone="inverse"
      data-surface="navy"
      className={cx(
        "bg-surface text-foreground relative isolate overflow-hidden",
        paused && "kg-paused",
      )}
    >
      <div className={cx("transition-opacity", product && "opacity-15")}>{background}</div>
      <div
        aria-hidden="true"
        className={cx("kg-veil-product absolute inset-0 -z-10", !product && "hidden")}
      />
      <div className="max-w-content px-gutter relative mx-auto w-full">
        <div
          aria-live="polite"
          className={cx(
            "grid min-h-112 items-center gap-6 lg:gap-12",
            product ? "py-9 sm:py-12 lg:grid-cols-2 lg:py-16" : "py-14 sm:py-20",
          )}
        >
          <div key={`copy-${index}`} className="kg-rise min-w-0">
            {stage.copy}
          </div>
          {stage.visual && (
            <div key={`visual-${index}`} className="kg-rise min-w-0">
              {stage.visual}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-4 pb-6 sm:pb-7">
          <div
            role="group"
            aria-label={labels.group}
            className="kg-ctrl grid grid-cols-2 gap-x-5 text-sm sm:flex sm:flex-wrap sm:gap-x-7"
          >
            {stages.map((item, i) => (
              <button
                key={item.label}
                type="button"
                aria-pressed={i === index}
                onClick={() => setIndex(i)}
                className="text-muted-foreground min-h-10 border-b-2 border-transparent py-2 text-left whitespace-nowrap"
              >
                <b className="text-gold mr-1.5 text-xs">{String(i + 1).padStart(2, "0")}</b>
                {item.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setPaused((value) => !value)}
            aria-label={paused ? labels.resume : labels.pause}
            title={paused ? labels.resume : labels.pause}
            className="kg-motion border-foreground/40 text-gold hover:bg-foreground/10 grid size-10 shrink-0 place-items-center rounded-full border"
          >
            {paused ? (
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-current">
                <path d="M8 5l11 7-11 7Z" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="size-5 fill-none stroke-current stroke-3"
              >
                <path d="M9 6v12m6-12v12" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
