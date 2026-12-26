"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import type { MediaAsset } from "@/config/media";
import { inTab, normaliseSearch, type AcademyTab } from "@/domain/web/academy";
import { isYoutubeHost } from "@/domain/web/academy-links";
import { cx } from "@/lib/cx";

import { MediaPicture } from "./media-figure";
import { UiIcon } from "./premium-icons";

/** Conteúdo publicado associado a um cartão (ou entrada independente da biblioteca). */
export type AcademyMedia = {
  readonly kind: "video" | "documento";
  readonly sourceKind: "ficheiro" | "ligacao";
  readonly url: string;
  readonly captionsUrl: string | null;
  readonly duration: string | null;
};

export type AcademyEntry = {
  readonly key: string;
  /** Identificador estável do cartão de apresentação (chave da capa); `null` noutras entradas. */
  readonly slotId: string | null;
  readonly title: string;
  readonly description: string;
  readonly category: string;
  readonly product: string | null;
  readonly tag: string;
  readonly cover: MediaAsset;
  /** Vistas da apresentação de imagens (vazio quando há vídeo). */
  readonly views: readonly MediaAsset[];
  readonly media: AcademyMedia | null;
  /** Só no modo de gestão: estado do vídeo associado. */
  readonly status?: string;
};

export type AcademyLabels = {
  readonly eyebrow: string;
  readonly title: string;
  readonly filterGroup: string;
  readonly tabs: Readonly<Record<AcademyTab, string>>;
  readonly more: string;
  readonly search: string;
  readonly product: string;
  readonly category: string;
  readonly all: string;
  readonly products: Readonly<Record<string, string>>;
  readonly categories: Readonly<Record<string, string>>;
  readonly openPresentation: string;
  readonly playVideo: string;
  readonly youtube: string;
  readonly external: string;
  readonly document: string;
  readonly newTab: string;
  readonly captions: string;
  readonly note: string;
  readonly illustrative: string;
  readonly previous: string;
  readonly next: string;
  readonly close: string;
  readonly noResults: string;
  readonly clear: string;
};

const isOwnVideo = (m: AcademyMedia) =>
  m.kind === "video" &&
  m.sourceKind === "ficheiro" &&
  /^\/media\/[a-z0-9/_.-]+\.(mp4|webm)$/.test(m.url);

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

/**
 * KILVORA Media & Academy — «Apresentações e formação» (WEB-PREMIUM-04.R1).
 *
 * Visitante: cartões sem vídeo abrem apresentações de imagens ilustrativas; vídeos próprios
 * reproduzem-se só por clique (sem reprodução automática); ligações externas (YouTube) abrem no
 * fornecedor, num novo separador isolado, sem leitor incorporado nem pedidos automáticos.
 * Gestão (`onManage`, só na consola protegida): cada cartão abre «Inserir/Gerir vídeo».
 */
export function AcademyLibrary({
  entries,
  labels,
  onManage,
  manageAction,
  headingLevel = 2,
}: {
  entries: readonly AcademyEntry[];
  labels: AcademyLabels;
  onManage?: (entry: AcademyEntry) => void;
  manageAction?: (entry: AcademyEntry) => string;
  headingLevel?: 2 | 3;
}) {
  const id = useId();
  const [tab, setTab] = useState<AcademyTab>("todos");
  const [query, setQuery] = useState("");
  const [product, setProduct] = useState("");
  const [category, setCategory] = useState("");
  const [open, setOpen] = useState<AcademyEntry | null>(null);
  const q = normaliseSearch(query);
  const visible = entries.filter(
    (e) =>
      inTab(tab, e.category) &&
      (!product || e.product === product) &&
      (!category || e.category === category) &&
      (!q || normaliseSearch(`${e.title} ${e.description}`).includes(q)),
  );
  const hasPublished = !onManage && entries.some((e) => e.media !== null);
  const clear = () => {
    setTab("todos");
    setQuery("");
    setProduct("");
    setCategory("");
  };
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const products = [...new Set(entries.map((e) => e.product).filter((p): p is string => !!p))];
  const categories = [...new Set(entries.map((e) => e.category))];
  const field = "border-border bg-elevated h-12 w-full min-w-0 rounded-lg border px-4";

  return (
    <div>
      <header className="mb-9 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="kg-tag mb-3">{labels.eyebrow}</p>
          <Heading id={`${id}-titulo`} className="text-heading kg-heading">
            {labels.title}
          </Heading>
        </div>
        <div
          role="group"
          aria-label={labels.filterGroup}
          className="border-border bg-elevated flex w-max max-w-full gap-0.5 rounded-full border p-1 text-xs font-bold sm:text-sm"
        >
          {(["todos", "comercial", "formacao"] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => {
                setTab(key);
                setCategory("");
              }}
              className={cx(
                "rounded-full px-3.5 py-2 sm:px-5",
                tab === key ? "bg-primary text-primary-foreground" : "text-foreground",
              )}
            >
              {labels.tabs[key]}
            </button>
          ))}
        </div>
      </header>

      {hasPublished && (
        <details className="mb-6">
          <summary className="text-gold cursor-pointer text-sm font-bold">{labels.more}</summary>
          <div role="search" className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="grid min-w-0 gap-1 text-sm font-medium" htmlFor={`${id}-q`}>
              {labels.search}
              <input
                id={`${id}-q`}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className={field}
              />
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium" htmlFor={`${id}-p`}>
              {labels.product}
              <select
                id={`${id}-p`}
                value={product}
                onChange={(e) => setProduct(e.target.value)}
                className={field}
              >
                <option value="">{labels.all}</option>
                {products.map((p) => (
                  <option key={p} value={p}>
                    {labels.products[p] ?? p}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium" htmlFor={`${id}-c`}>
              {labels.category}
              <select
                id={`${id}-c`}
                value={category}
                onChange={(e) => {
                  setTab("todos");
                  setCategory(e.target.value);
                }}
                className={field}
              >
                <option value="">{labels.all}</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {labels.categories[c] ?? c}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </details>
      )}

      {visible.length === 0 ? (
        <p role="status" className="border-border rounded-xl border p-6">
          {labels.noResults}{" "}
          <button type="button" onClick={clear} className="text-gold font-bold underline">
            {labels.clear}
          </button>
        </p>
      ) : (
        <ul
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6"
          data-testid="academia-biblioteca"
        >
          {visible.map((entry) => (
            <li key={entry.key} className="min-w-0">
              <AcademyCard
                entry={entry}
                labels={labels}
                headingLevel={headingLevel === 2 ? 3 : 4}
                onOpen={onManage ? () => onManage(entry) : () => setOpen(entry)}
                manageAction={manageAction?.(entry)}
              />
            </li>
          ))}
        </ul>
      )}
      <p className="text-muted-foreground mt-6 text-sm">{labels.note}</p>
      {open && <AcademyViewer entry={open} labels={labels} onClose={() => setOpen(null)} />}
    </div>
  );
}

function AcademyCard({
  entry,
  labels,
  headingLevel,
  onOpen,
  manageAction,
}: {
  entry: AcademyEntry;
  labels: AcademyLabels;
  headingLevel: 3 | 4;
  onOpen: () => void;
  manageAction?: string;
}) {
  const m = entry.media;
  const external = !manageAction && m?.sourceKind === "ligacao";
  const ownDocument = !manageAction && m?.kind === "documento" && m.sourceKind === "ficheiro";
  const cta = manageAction
    ? manageAction
    : !m
      ? labels.openPresentation
      : isOwnVideo(m)
        ? labels.playVideo
        : external
          ? isYoutubeHost(hostOf(m.url))
            ? labels.youtube
            : labels.external
          : labels.document;
  const Heading = headingLevel === 3 ? "h3" : "h4";
  const body: ReactNode = (
    <>
      <span className="bg-inverse relative grid aspect-video w-full place-items-center overflow-hidden">
        <MediaPicture
          asset={entry.cover}
          sizes="(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 30vw"
          className={cx("absolute inset-0 h-full w-full object-cover", m && "brightness-75")}
        />
        {/* Símbolo só quando há conteúdo publicado: sem vídeo não se mostra reprodução. */}
        {m && (
          <span
            aria-hidden="true"
            className="border-gold bg-inverse/90 text-gold relative grid size-14 place-items-center rounded-full border"
          >
            <UiIcon name={m.kind === "documento" || external ? "ne" : "watch"} className="size-6" />
          </span>
        )}
        {entry.status && (
          <span className="bg-background text-foreground absolute top-3 left-3 rounded-full px-3 py-1 text-xs font-bold">
            {entry.status}
          </span>
        )}
      </span>
      <span className="flex flex-1 flex-col items-start gap-3 p-6 lg:p-7">
        <span className="text-gold text-tag tracking-tag font-bold uppercase">{entry.tag}</span>
        <Heading className="text-card kg-heading">{entry.title}</Heading>
        <span className="text-muted-foreground text-sm leading-relaxed">{entry.description}</span>
        {m?.duration && (
          <span className="text-muted-foreground text-xs font-bold">
            {m.duration}
            {m.captionsUrl ? ` · ${labels.captions}` : ""}
          </span>
        )}
        <span className="mt-auto flex w-full items-center justify-between pt-3 text-sm font-bold">
          {cta}
          {external && <span className="sr-only"> ({labels.newTab})</span>}
          <UiIcon name={external ? "ne" : "next"} className="text-gold size-5" />
        </span>
      </span>
    </>
  );
  const cls =
    "kg-card kg-card-hover focus-visible:ring-ring flex h-full w-full flex-col text-left focus-visible:ring-2 focus-visible:outline-none";
  if ((external || ownDocument) && m)
    return (
      <a
        href={m.url}
        className={cls}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {body}
      </a>
    );
  return (
    <button type="button" onClick={onOpen} className={cls}>
      {body}
    </button>
  );
}

function AcademyViewer({
  entry,
  labels,
  onClose,
}: {
  entry: AcademyEntry;
  labels: AcademyLabels;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const views = entry.views;
  const count = views.length;
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    // Sem limpeza: ao sair do DOM o diálogo fecha-se; chamar close() aqui (StrictMode) fecharia-o logo.
  }, []);
  const move = (delta: number) => setIndex((i) => (i + delta + count) % count);
  const round =
    "border-gold/60 text-gold hover:bg-foreground/10 grid size-11 shrink-0 place-items-center rounded-full border";
  return (
    <dialog
      ref={ref}
      aria-label={entry.title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      onKeyDown={(e) => {
        if (count < 2) return;
        if (e.key === "ArrowRight") move(1);
        if (e.key === "ArrowLeft") move(-1);
      }}
      data-surface="navy"
      className="bg-surface text-foreground m-auto max-h-dvh w-full max-w-5xl overflow-y-auto rounded-2xl p-0 backdrop:bg-black/80 backdrop:backdrop-blur-sm"
    >
      <div className="grid gap-4 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="kg-tag">{entry.tag}</p>
            <h2 className="kg-heading text-subheading mt-2">{entry.title}</h2>
          </div>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label={labels.close}
            className={round}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="kg-ui">
              <path d="m6 6 12 12M6 18 18 6" />
            </svg>
          </button>
        </div>
        {entry.media && isOwnVideo(entry.media) ? (
          <video
            controls
            preload="metadata"
            playsInline
            className="kg-lightbox-img bg-inverse w-full rounded-lg"
            src={entry.media.url}
            aria-label={entry.title}
          >
            {entry.media.captionsUrl && (
              <track
                kind="captions"
                src={entry.media.captionsUrl}
                srcLang="pt"
                label="Português"
                default
              />
            )}
          </video>
        ) : count > 0 ? (
          <figure>
            <MediaPicture
              asset={views[index]!}
              sizes="90vw"
              className="kg-lightbox-img bg-inverse block w-full rounded-lg object-contain"
            />
            <figcaption className="mt-3 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => move(-1)}
                aria-label={labels.previous}
                className={round}
              >
                <UiIcon name="back" />
              </button>
              <span className="text-center text-sm" aria-live="polite">
                <span className="block font-bold">
                  {index + 1} / {count} · {entry.title}
                </span>
                <span className="text-muted-foreground text-xs">{labels.illustrative}</span>
              </span>
              <button
                type="button"
                onClick={() => move(1)}
                aria-label={labels.next}
                className={round}
              >
                <UiIcon name="next" />
              </button>
            </figcaption>
          </figure>
        ) : null}
        <p className="text-muted-foreground">{entry.description}</p>
      </div>
    </dialog>
  );
}
