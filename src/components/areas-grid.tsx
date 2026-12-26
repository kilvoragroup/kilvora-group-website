"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import { cx } from "@/lib/cx";

import { buttonClasses } from "./button";
import { type ArtIconName, ArtIcon, Ornament, UiIcon } from "./premium-icons";
import { applyTheme, useEffectiveTheme } from "./theme-toggle";

export type AreaCard = {
  readonly slug: string;
  readonly icon: ArtIconName;
  readonly name: string;
  readonly summary: string;
  readonly overview: string;
  readonly href: string;
  readonly links: readonly { readonly label: string; readonly href: string }[];
};

/**
 * Áreas de actuação (#areas) da referência Premium Transversal: seis cartões com ícone dourado,
 * ornamento, abertura de detalhes (`<dialog>`) e selector Marfim/Azul-noite. O selector aplica
 * a preferência de tema do website (mesma política do selector do cabeçalho).
 */
export function AreasGrid({
  areas,
  labels,
}: {
  areas: readonly AreaCard[];
  labels: {
    eyebrow: string;
    title: string;
    theme: string;
    light: string;
    dark: string;
    dialogTag: string;
    discover: string;
    talk: string;
    talkHref: string;
    close: string;
  };
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState<AreaCard | null>(null);
  const theme = useEffectiveTheme();
  const open = (area: AreaCard) => {
    setActive(area);
    dialog.current?.showModal();
  };

  return (
    <section id="areas" aria-labelledby="areas-titulo" className="bg-background py-section">
      <div className="max-w-content px-gutter mx-auto w-full">
        <header className="mb-9 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="kg-tag mb-3">{labels.eyebrow}</p>
            <h2 id="areas-titulo" className="text-heading kg-heading">
              {labels.title}
            </h2>
          </div>
          <div
            role="group"
            aria-label={labels.theme}
            className="border-border bg-elevated flex w-max gap-0.5 rounded-full border p-1 text-xs font-bold sm:text-sm"
          >
            {(
              [
                ["light", labels.light, "sun"],
                ["dark", labels.dark, "moon"],
              ] as const
            ).map(([value, label, icon]) => (
              <button
                key={value}
                type="button"
                aria-pressed={theme === value}
                onClick={() => applyTheme(value)}
                className={cx(
                  "flex items-center gap-1.5 rounded-full px-3 py-2 sm:px-4",
                  theme === value ? "bg-primary text-primary-foreground" : "text-foreground",
                )}
              >
                {icon === "sun" ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="kg-ui size-4">
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="kg-ui size-4">
                    <path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5Z" />
                  </svg>
                )}
                {label}
              </button>
            ))}
          </div>
        </header>

        <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          {areas.map((area) => (
            <li key={area.slug} className="flex">
              <button
                type="button"
                onClick={() => open(area)}
                aria-haspopup="dialog"
                className="kg-card kg-card-hover flex w-full flex-col p-6 lg:p-8"
              >
                <Ornament />
                <ArtIcon name={area.icon} className="size-13 sm:size-14.5" />
                <UiIcon name="ne" className="kg-arrow absolute top-7 right-6" />
                <h3 className="text-card mt-5 font-bold sm:mt-6">{area.name}</h3>
                <p className="text-muted-foreground mt-2.5 text-sm sm:text-base">{area.summary}</p>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <dialog
        ref={dialog}
        aria-labelledby="area-dialog-titulo"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
        onClose={() => setActive(null)}
        className="bg-elevated text-foreground shadow-float m-auto w-full max-w-lg overflow-y-auto rounded-2xl p-0 backdrop:bg-black/70 backdrop:backdrop-blur-sm"
      >
        {active && (
          <article className="relative px-6 pt-10 pb-8 sm:px-8">
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              aria-label={labels.close}
              className="bg-inverse text-gold absolute top-3 right-3 grid size-10 place-items-center rounded-full"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="kg-ui">
                <path d="m6 6 12 12M6 18 18 6" />
              </svg>
            </button>
            <ArtIcon name={active.icon} className="mb-5 size-14" />
            <p className="kg-tag">{labels.dialogTag}</p>
            <h2 id="area-dialog-titulo" className="kg-heading text-subheading mt-4">
              {active.name}
            </h2>
            <p className="mt-4">{active.summary}</p>
            <p className="text-muted-foreground mt-3 text-sm">{active.overview}</p>
            <nav aria-label={active.name} className="mt-5">
              {[{ label: labels.discover, href: active.href }, ...active.links].map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="border-border hover:text-gold flex w-full items-center gap-2 border-t py-3.5 text-left font-bold"
                >
                  {link.label}
                  <UiIcon name="ne" className="text-gold ml-auto" />
                </Link>
              ))}
            </nav>
            <Link href={labels.talkHref} className={buttonClasses("accent", "md", "mt-4 w-full")}>
              {labels.talk} {active.name}
              <UiIcon name="ne" className="size-4" />
            </Link>
          </article>
        )}
      </dialog>
    </section>
  );
}
