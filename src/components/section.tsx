import type { ReactNode } from "react";

import { getContent } from "@/content";
import type { ContentStatus } from "@/content/types";
import { cx } from "@/lib/cx";

import { Container } from "./container";

type Tone = "default" | "muted" | "inverse";

const tones: Record<Tone, string> = {
  default: "bg-background text-foreground",
  muted: "bg-surface text-surface-foreground",
  // Faixa azul-noite com brilho (identidade Premium Transversal).
  inverse: "kg-band text-foreground",
};

type SectionProps = {
  id?: string;
  eyebrow?: string;
  title?: string;
  intro?: string;
  /** Conteúdo provisório é sempre assinalado como «Em validação». */
  status?: ContentStatus;
  tone?: Tone;
  children?: ReactNode;
  className?: string;
  /** Ligação ou acção alinhada à direita do título (por exemplo, «Falar com a equipa»). */
  aside?: ReactNode;
};

export function Section({
  id,
  eyebrow,
  title,
  intro,
  status = "aprovado",
  tone = "default",
  children,
  className,
  aside,
}: SectionProps) {
  const headingId = id && title ? `${id}-titulo` : undefined;
  const { common } = getContent();
  const inverse = tone === "inverse";

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      data-tone={inverse ? "inverse" : undefined}
      data-surface={inverse ? "navy" : undefined}
      className={cx("py-section", tones[tone], className)}
    >
      <Container>
        {(eyebrow || title || intro || status === "provisorio") && (
          <header
            className={cx(
              "mb-9 flex flex-wrap items-end justify-between gap-6",
              !aside && "max-w-3xl",
            )}
          >
            <div className="max-w-3xl min-w-0">
              {eyebrow && <p className="kg-tag mb-3">{eyebrow}</p>}
              {title && (
                <h2 id={headingId} className="text-heading kg-heading">
                  {title}
                </h2>
              )}
              {status === "provisorio" && (
                <p className="border-warning bg-warning/15 mt-4 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm">
                  <span className="font-semibold">{common.inValidation}</span>
                  <span className="text-muted-foreground">{common.inValidationHint}</span>
                </p>
              )}
              {intro && <p className="text-muted-foreground mt-4 text-pretty">{intro}</p>}
            </div>
            {aside}
          </header>
        )}
        {children}
      </Container>
    </section>
  );
}
