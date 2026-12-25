"use client";

import { useRef, useState } from "react";

import { type MediaAsset, mediaSrc, mediaSrcSet } from "@/config/media";

import { CloseIcon, ExpandIcon } from "./icons";

export type GalleryItem = { asset: MediaAsset; caption: string };

/**
 * Galeria com ampliação (`<dialog>` nativo: foco retido, Esc fecha, setas navegam). Imagens
 * ilustrativas mantêm a etiqueta e a nota obrigatórias. Carregamento diferido.
 */
export function ImageGallery({
  items,
  labels,
}: {
  items: readonly GalleryItem[];
  labels: {
    open: string;
    close: string;
    previous: string;
    next: string;
    illustrative: string;
    hint: string;
  };
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const open = (i: number) => {
    setIndex(i);
    dialog.current?.showModal();
  };
  const move = (delta: number) => setIndex((i) => (i + delta + items.length) % items.length);
  const current = items[index];

  return (
    <>
      <ul className="grid gap-6 sm:grid-cols-2" data-testid="gallery">
        {items.map((item, i) => (
          <li key={item.asset.id}>
            <figure>
              <button
                type="button"
                onClick={() => open(i)}
                className="border-border bg-surface shadow-raised focus-visible:ring-ring group relative block w-full overflow-hidden rounded-xl border focus-visible:ring-2 focus-visible:outline-none"
              >
                <picture>
                  <source
                    type="image/avif"
                    srcSet={mediaSrcSet(item.asset, "avif")}
                    sizes="(min-width: 640px) 50vw, 100vw"
                  />
                  <img
                    src={mediaSrc(
                      item.asset,
                      item.asset.widths[item.asset.widths.length - 1],
                      "webp",
                    )}
                    srcSet={mediaSrcSet(item.asset, "webp")}
                    sizes="(min-width: 640px) 50vw, 100vw"
                    width={item.asset.width}
                    height={item.asset.height}
                    alt={item.asset.alt}
                    loading="lazy"
                    decoding="async"
                    className="block h-auto w-full transition-transform group-hover:scale-[1.01]"
                  />
                </picture>
                {item.asset.kind === "ilustrativa" && (
                  <span className="bg-inverse/85 text-inverse-foreground absolute top-3 left-3 rounded-full px-2.5 py-1 text-xs font-semibold">
                    {labels.illustrative}
                  </span>
                )}
                <span className="bg-background/90 text-gold absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold">
                  <ExpandIcon /> <span className="text-foreground">{labels.open}</span>
                </span>
              </button>
              <figcaption className="text-muted-foreground mt-3 text-sm">
                <span className="text-foreground font-medium">{item.caption}. </span>
                {item.asset.kind === "ilustrativa" && labels.hint}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        aria-label={current?.caption}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") move(1);
          if (e.key === "ArrowLeft") move(-1);
        }}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
        className="bg-background text-foreground m-auto max-h-[92vh] w-[min(96vw,1600px)] max-w-none rounded-xl p-0 backdrop:bg-black/80"
      >
        {current && (
          <figure className="grid gap-3 p-3">
            <picture>
              <source type="image/avif" srcSet={mediaSrcSet(current.asset, "avif")} sizes="96vw" />
              <source type="image/webp" srcSet={mediaSrcSet(current.asset, "webp")} sizes="96vw" />
              <img
                src={mediaSrc(current.asset, current.asset.widths[0], "webp")}
                width={current.asset.width}
                height={current.asset.height}
                alt={current.asset.alt}
                className="h-auto max-h-[78vh] w-full rounded-lg object-contain"
              />
            </picture>
            <figcaption className="flex flex-wrap items-center justify-between gap-3 px-2 pb-1 text-sm">
              <span>
                <span className="font-medium">{current.caption}. </span>
                <span className="text-muted-foreground">
                  {current.asset.kind === "ilustrativa" && labels.hint}
                </span>
              </span>
              <span className="flex gap-2">
                {items.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => move(-1)}
                      className="border-border rounded-md border px-3 py-1"
                    >
                      {labels.previous}
                    </button>
                    <button
                      type="button"
                      onClick={() => move(1)}
                      className="border-border rounded-md border px-3 py-1"
                    >
                      {labels.next}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => dialog.current?.close()}
                  className="bg-primary text-primary-foreground inline-flex items-center gap-1 rounded-md px-3 py-1"
                >
                  <CloseIcon /> {labels.close}
                </button>
              </span>
            </figcaption>
          </figure>
        )}
      </dialog>
    </>
  );
}
