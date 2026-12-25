"use client";

import { useId, useState } from "react";

import { type MediaAsset, mediaSrc, mediaSrcSet } from "@/config/media";
import type { MediaItem } from "@/services/web/types";

import { DocumentIcon, ExternalIcon, PlayIcon } from "./icons";

export type MediaLibraryLabels = {
  search: string;
  category: string;
  product: string;
  all: string;
  empty: string;
  duration: string;
  captions: string;
  external: string;
  document: string;
  video: string;
  reserved: string;
  categories: Record<string, string>;
  products: Record<string, string>;
};

/**
 * Biblioteca KILVORA Media & Academy. Vídeos próprios (`/media/`) reproduzem-se no próprio site
 * só depois do clique (sem reprodução automática nem som), com legendas quando existem; ligações
 * externas abrem num novo separador (nenhum leitor de terceiros incorporado).
 */
export function MediaLibrary({
  items,
  labels,
  thumbnails,
}: {
  items: readonly MediaItem[];
  labels: MediaLibraryLabels;
  thumbnails: Readonly<Record<string, MediaAsset>>;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [product, setProduct] = useState("");
  const q = query.trim().toLowerCase();
  const visible = items.filter(
    (i) =>
      (!category || i.category === category) &&
      (!product || i.product === product) &&
      (!q || `${i.title} ${i.description ?? ""}`.toLowerCase().includes(q)),
  );
  if (items.length === 0)
    return <p className="border-border rounded-lg border p-6">{labels.empty}</p>;
  return (
    <div className="grid gap-6">
      <div className="grid gap-4 md:grid-cols-3" role="search">
        <label className="grid gap-1 text-sm font-medium" htmlFor={`${id}-q`}>
          {labels.search}
          <input
            id={`${id}-q`}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="border-input bg-background h-11 rounded-md border px-3"
          />
        </label>
        <label className="grid gap-1 text-sm font-medium" htmlFor={`${id}-c`}>
          {labels.category}
          <select
            id={`${id}-c`}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="border-input bg-background h-11 rounded-md border px-3"
          >
            <option value="">{labels.all}</option>
            {[...new Set(items.map((i) => i.category))].map((c) => (
              <option key={c} value={c}>
                {labels.categories[c] ?? c}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium" htmlFor={`${id}-p`}>
          {labels.product}
          <select
            id={`${id}-p`}
            value={product}
            onChange={(e) => setProduct(e.target.value)}
            className="border-input bg-background h-11 rounded-md border px-3"
          >
            <option value="">{labels.all}</option>
            {[
              ...new Set(
                items.map((i) => i.product).filter((p): p is NonNullable<typeof p> => p !== null),
              ),
            ].map((p) => (
              <option key={p} value={p}>
                {labels.products[p] ?? p}
              </option>
            ))}
          </select>
        </label>
      </div>
      {visible.length === 0 ? (
        <p className="border-border rounded-lg border p-6">{labels.empty}</p>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((item) => (
            <MediaCard
              key={item.id}
              item={item}
              labels={labels}
              thumb={item.thumbnailKey ? thumbnails[item.thumbnailKey] : undefined}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function MediaCard({
  item,
  labels,
  thumb,
}: {
  item: MediaItem;
  labels: MediaLibraryLabels;
  thumb?: MediaAsset;
}) {
  const [playing, setPlaying] = useState(false);
  const own = item.sourceKind === "ficheiro";
  const isVideo = item.kind === "video" && own && /\.(mp4|webm)$/.test(item.url);
  const duration = item.durationSeconds
    ? `${Math.floor(item.durationSeconds / 60)}:${String(item.durationSeconds % 60).padStart(2, "0")}`
    : null;
  return (
    <li className="border-border bg-background flex flex-col overflow-hidden rounded-xl border">
      <div className="bg-inverse relative aspect-video">
        {playing && isVideo ? (
          <video
            controls
            autoPlay={false}
            preload="metadata"
            className="h-full w-full"
            src={item.url}
          >
            {item.captionsUrl && (
              <track
                kind="captions"
                src={item.captionsUrl}
                srcLang="pt"
                label="Português"
                default
              />
            )}
          </video>
        ) : (
          <>
            {thumb && (
              <picture>
                <source type="image/avif" srcSet={mediaSrcSet(thumb, "avif")} sizes="400px" />
                <img
                  src={mediaSrc(thumb, thumb.widths[thumb.widths.length - 1], "webp")}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover opacity-80"
                />
              </picture>
            )}
            <span className="text-gold absolute inset-0 flex items-center justify-center text-5xl">
              {item.kind === "video" ? <PlayIcon /> : <DocumentIcon />}
            </span>
          </>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <p className="text-muted-foreground text-xs">
          {labels.categories[item.category] ?? item.category}
          {item.product && ` · ${labels.products[item.product] ?? item.product}`}
          {item.visibility === "clientes" && ` · ${labels.reserved}`}
        </p>
        <h3 className="font-semibold">{item.title}</h3>
        {item.description && <p className="text-muted-foreground text-sm">{item.description}</p>}
        <p className="text-muted-foreground text-xs">
          {duration && `${labels.duration}: ${duration}`}
          {item.captionsUrl && ` · ${labels.captions}`}
        </p>
        <div className="mt-auto pt-2">
          {isVideo ? (
            !playing && (
              <button
                type="button"
                onClick={() => setPlaying(true)}
                className="bg-primary text-primary-foreground inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold"
              >
                <PlayIcon /> {labels.video}
              </button>
            )
          ) : (
            <a
              href={item.url}
              {...(own ? {} : { target: "_blank", rel: "noopener noreferrer" })}
              className="text-primary inline-flex items-center gap-1 text-sm font-semibold underline underline-offset-4"
            >
              {item.kind === "documento" ? labels.document : labels.video}
              {!own && (
                <>
                  <ExternalIcon /> <span className="sr-only">({labels.external})</span>
                </>
              )}
            </a>
          )}
        </div>
      </div>
    </li>
  );
}
