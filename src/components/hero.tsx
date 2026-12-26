import type { ReactNode } from "react";

import { media, type MediaAsset } from "@/config/media";

import { cx } from "@/lib/cx";

import { Container } from "./container";
import { MediaPicture } from "./media-figure";

type HeroProps = {
  eyebrow?: string;
  title: string;
  /** Parte final do título destacada a dourado (referência Premium Transversal). */
  accent?: string;
  description?: string;
  actions?: ReactNode;
  /** "home" para a página inicial; "page" para páginas interiores; "product" para produtos. */
  size?: "home" | "page" | "product";
  /** Fotografia de fundo decorativa (por omissão, a fotografia institucional). */
  image?: MediaAsset | null;
  /** Conteúdo visual à direita em ecrãs largos e logo abaixo do texto no telemóvel. */
  aside?: ReactNode;
  /** Título longo (duas frases): escala menor, como na referência do HCM. */
  longTitle?: boolean;
  /** Título de uma linha em ecrãs largos (ex.: Academia, WEB-PREMIUM-04.R1). */
  wide?: boolean;
  children?: ReactNode;
};

/** Fitas douradas do hero (desenho da referência aprovada; decorativas). */
export function HeroRibbons({ className }: { className?: string }) {
  const lines = Array.from({ length: 16 }, (_, i) => i);
  const main = "M 540 640 C 966 357 1327 613 1500 161";
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 1440 570"
      preserveAspectRatio="none"
      className={cx("kg-ribbons pointer-events-none absolute inset-0 size-full", className)}
    >
      <defs>
        <linearGradient id="kg-spark">
          <stop stopColor="#bf8424" stopOpacity="0" />
          <stop offset=".38" stopColor="#ffdc8d" />
          <stop offset=".71" stopColor="#fff5ce" />
          <stop offset="1" stopColor="#dda839" stopOpacity=".38" />
        </linearGradient>
      </defs>
      {lines.map((i) => (
        <path
          key={i}
          d={`M 540 ${610 + 5 * i} C 966 ${429 - 12 * i} 1327 ${565 + 8 * i} 1500 ${65 + 16 * i}`}
          stroke="url(#kg-spark)"
          opacity={i === 6 ? 0.94 : 0.27}
        />
      ))}
      <circle r="3" stroke="none" fill="#ffe0a2" style={{ offsetPath: `path('${main}')` }} />
    </svg>
  );
}

/** Faixa de abertura azul-noite com fotografia institucional, véu e fitas douradas. */
export function Hero({
  eyebrow,
  title,
  accent,
  description,
  actions,
  size = "page",
  image = media.heroEmpresarial,
  aside,
  longTitle = false,
  wide = false,
  children,
}: HeroProps) {
  const home = size === "home";
  const product = size === "product";
  return (
    <div
      data-tone="inverse"
      data-surface="navy"
      className="bg-surface text-foreground relative isolate overflow-hidden"
    >
      {image && (
        <div aria-hidden="true" className="absolute inset-0 -z-10">
          <MediaPicture
            asset={image}
            sizes="100vw"
            priority
            className={cx(
              "size-full object-cover",
              home ? "kg-photo" : product ? "opacity-10" : "opacity-50",
            )}
          />
          <div
            className={cx(
              "absolute inset-0",
              home ? "kg-veil-home" : product ? "kg-veil-product" : "kg-veil-page",
            )}
          />
        </div>
      )}
      {(home || product) && <HeroRibbons className={product ? "opacity-35" : undefined} />}
      <Container
        className={cx(
          "relative",
          home ? "py-16 sm:py-20" : product ? "py-10 sm:py-16 lg:py-24" : "py-12 sm:py-20",
          aside ? "grid items-center gap-8 lg:grid-cols-2 lg:gap-12" : undefined,
        )}
      >
        <div
          className={cx(
            "min-w-0",
            !aside && (home ? "max-w-4xl" : wide ? "max-w-5xl" : "max-w-3xl"),
          )}
        >
          {eyebrow && <p className="kg-tag mb-5">{eyebrow}</p>}
          <h1
            className={cx(
              "kg-heading",
              home
                ? "text-hero"
                : longTitle
                  ? "text-display-sm"
                  : product
                    ? "text-display"
                    : wide
                      ? "text-display"
                      : "text-display max-w-4xl",
            )}
          >
            {title}
            {accent && (
              <>
                {" "}
                <em>{accent}</em>
              </>
            )}
          </h1>
          {description && (
            <p className="text-muted-foreground mt-5 max-w-xl text-base text-pretty sm:text-lg">
              {description}
            </p>
          )}
          {actions && <div className="mt-7 flex flex-wrap items-center gap-3">{actions}</div>}
          {children}
        </div>
        {aside && <div className="min-w-0">{aside}</div>}
      </Container>
    </div>
  );
}
