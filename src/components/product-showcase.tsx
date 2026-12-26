"use client";

import { type ReactNode, useRef, useState } from "react";

import { type MediaAsset, mediaSrc, mediaSrcSet } from "@/config/media";
import { cx } from "@/lib/cx";

import { ArtIcon, UiIcon } from "./premium-icons";

export type ShowcaseView = {
  readonly asset: MediaAsset;
  readonly title: string;
  readonly text: string;
  /** Resumo curto para a faixa sob o hero (opcional). */
  readonly strip?: string;
};

export type ShowcaseLabels = {
  readonly view: string;
  readonly open: string;
  readonly close: string;
  readonly previous: string;
  readonly next: string;
  readonly illustrative: string;
  readonly hint: string;
};

function Picture({
  asset,
  sizes,
  className,
  eager = false,
}: {
  asset: MediaAsset;
  sizes: string;
  className?: string;
  eager?: boolean;
}) {
  return (
    <picture>
      <source type="image/avif" srcSet={mediaSrcSet(asset, "avif")} sizes={sizes} />
      <source type="image/webp" srcSet={mediaSrcSet(asset, "webp")} sizes={sizes} />
      <img
        src={mediaSrc(asset, asset.widths[asset.widths.length - 1], "webp")}
        width={asset.width}
        height={asset.height}
        alt={asset.alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        className={className}
      />
    </picture>
  );
}

/** Ampliação com navegação anterior/seguinte (`<dialog>` nativo: foco retido, Esc fecha). */
function useLightbox(count: number) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  return {
    dialog,
    index,
    open: (i: number) => {
      setIndex(i);
      dialog.current?.showModal();
    },
    move: (delta: number) => setIndex((i) => (i + delta + count) % count),
    close: () => dialog.current?.close(),
  };
}

function Lightbox({
  views,
  labels,
  dialog,
  index,
  move,
  close,
}: {
  views: readonly ShowcaseView[];
  labels: ShowcaseLabels;
} & Omit<ReturnType<typeof useLightbox>, "open">) {
  const current = views[index]!;
  return (
    <dialog
      ref={dialog}
      aria-label={current.title}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") move(1);
        if (e.key === "ArrowLeft") move(-1);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      data-surface="navy"
      className="bg-surface text-foreground m-auto max-h-dvh w-full max-w-7xl overflow-hidden rounded-2xl p-0 backdrop:bg-black/80 backdrop:backdrop-blur-sm"
    >
      <figure>
        <Picture
          asset={current.asset}
          sizes="95vw"
          eager
          className="kg-lightbox-img bg-surface block w-full object-contain"
        />
        <figcaption className="flex items-center justify-between gap-2 px-3 py-3 sm:px-5">
          <button
            type="button"
            onClick={() => move(-1)}
            aria-label={labels.previous}
            className="border-foreground/40 text-gold hover:bg-foreground/10 grid size-10 shrink-0 place-items-center rounded-full border"
          >
            <UiIcon name="back" />
          </button>
          <p className="text-center text-sm">
            <span className="font-bold">
              {index + 1} / {views.length} · {current.title}
            </span>
            {current.asset.kind === "ilustrativa" && (
              <span className="text-muted-foreground block text-xs">{labels.hint}</span>
            )}
          </p>
          <span className="flex gap-2">
            <button
              type="button"
              onClick={() => move(1)}
              aria-label={labels.next}
              className="border-foreground/40 text-gold hover:bg-foreground/10 grid size-10 shrink-0 place-items-center rounded-full border"
            >
              <UiIcon name="next" />
            </button>
            <button
              type="button"
              onClick={close}
              aria-label={labels.close}
              className="bg-background text-gold border-foreground/40 grid size-10 shrink-0 place-items-center rounded-full border"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="kg-ui">
                <path d="m6 6 12 12M6 18 18 6" />
              </svg>
            </button>
          </span>
        </figcaption>
      </figure>
    </dialog>
  );
}

/** Imagem emoldurada com botão de ampliação (hero de produto e cartões). */
function ZoomFrame({
  view,
  label,
  onOpen,
  small = false,
  eager = false,
  sizes,
}: {
  view: ShowcaseView;
  label: string;
  onOpen: () => void;
  small?: boolean;
  eager?: boolean;
  sizes: string;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${label}: ${view.title}`}
      className={cx(
        "kg-zoomable kg-screen relative block w-full cursor-zoom-in rounded-xl",
        small && "kg-screen-sm",
      )}
    >
      <Picture asset={view.asset} sizes={sizes} eager={eager} />
      <span className="kg-zoom" aria-hidden="true">
        <UiIcon name="loupe" />
      </span>
    </button>
  );
}

/**
 * Imagem em destaque do hero de produto (primeiro ecrã): ampliação com as quatro vistas.
 */
export function ProductHeroScreen({
  views,
  labels,
  caption,
}: {
  views: readonly ShowcaseView[];
  labels: ShowcaseLabels;
  caption: string;
}) {
  const box = useLightbox(views.length);
  return (
    <figure>
      <ZoomFrame
        view={views[0]!}
        label={labels.open}
        onOpen={() => box.open(0)}
        eager
        sizes="(min-width: 1024px) 50vw, 100vw"
      />
      <figcaption className="text-muted-foreground mt-3 text-left text-xs sm:text-center">
        {caption}
      </figcaption>
      <Lightbox views={views} labels={labels} {...box} />
    </figure>
  );
}

/**
 * Galeria de produto com as quatro vistas, legendas, selecção, ampliação e navegação.
 * - `show`: selector em botões ao lado da imagem (faixa azul-noite, POS).
 * - `tour`: separadores por cima, imagem e descrição lado a lado (HCM).
 */
export function ProductShowcase({
  views,
  labels,
  layout,
  intro,
}: {
  views: readonly ShowcaseView[];
  labels: ShowcaseLabels;
  layout: "show" | "tour";
  /** Cabeçalho da secção (servidor), mostrado ao lado do selector no modo `show`. */
  intro?: ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const box = useLightbox(views.length);
  const current = views[index]!;
  const number = `${labels.view} · ${String(index + 1).padStart(2, "0")} / ${String(views.length).padStart(2, "0")}`;
  const icons = ["chart", "store", "chip", "web"] as const;

  if (layout === "show") {
    return (
      <div className="kg-show-grid grid items-center gap-7">
        <div className="min-w-0">
          {intro}
          <div
            role="group"
            aria-label={labels.view}
            data-testid="gallery"
            className="mt-6 grid grid-cols-2 gap-2 lg:grid-cols-1"
          >
            {views.map((view, i) => (
              <button
                key={view.asset.id}
                type="button"
                aria-pressed={i === index}
                onClick={() => setIndex(i)}
                className={cx(
                  "border-foreground/15 text-muted-foreground hover:border-gold/70 flex items-center gap-2 rounded-lg border px-2.5 py-2.5 text-left text-xs font-semibold sm:gap-3 sm:px-4 sm:text-sm",
                  i === index && "border-gold/70 bg-foreground/5 text-gold",
                )}
              >
                <ArtIcon name={icons[i % icons.length]!} className="size-5 sm:size-6" />
                {view.title}
                <UiIcon name="next" className="ml-auto max-lg:hidden" />
              </button>
            ))}
          </div>
        </div>
        <figure className="min-w-0">
          <ZoomFrame
            view={current}
            label={labels.open}
            onOpen={() => box.open(index)}
            small
            sizes="(min-width: 1024px) 60vw, 100vw"
          />
          <figcaption className="text-muted-foreground mt-5 text-sm">
            <strong className="text-foreground block text-lg font-bold tracking-tight sm:text-xl">
              {current.title}
            </strong>
            {current.text}
            {current.asset.kind === "ilustrativa" && (
              <small className="mt-2 block text-xs">{labels.hint}</small>
            )}
          </figcaption>
        </figure>
        <Lightbox views={views} labels={labels} {...box} />
      </div>
    );
  }

  return (
    <div>
      <div
        role="group"
        aria-label={labels.view}
        data-testid="gallery"
        className="mb-7 grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:gap-2"
      >
        {views.map((view, i) => (
          <button
            key={view.asset.id}
            type="button"
            aria-pressed={i === index}
            onClick={() => setIndex(i)}
            className={cx(
              "border-border bg-elevated hover:border-gold rounded-lg border px-2 py-2.5 text-xs font-bold sm:px-4 sm:text-sm",
              i === index && "bg-inverse text-inverse-foreground border-inverse",
            )}
          >
            {view.title}
          </button>
        ))}
      </div>
      <div className="kg-tour-grid grid items-center gap-6">
        <ZoomFrame
          view={current}
          label={labels.open}
          onOpen={() => box.open(index)}
          small
          sizes="(min-width: 1024px) 64vw, 100vw"
        />
        <div className="min-w-0">
          <p className="kg-tag">{number}</p>
          <h3 className="kg-heading text-subheading mt-3">{current.title}</h3>
          <p className="text-muted-foreground mt-3">{current.text}</p>
          {current.asset.kind === "ilustrativa" && (
            <p className="text-muted-foreground mt-4 text-xs">{labels.hint}</p>
          )}
        </div>
      </div>
      <Lightbox views={views} labels={labels} {...box} />
    </div>
  );
}
