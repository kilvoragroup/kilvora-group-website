"use client";

import { useId, useMemo, useState, useSyncExternalStore, useTransition } from "react";

import type { FaqItem } from "@/content/faq";
import { matchesFaq } from "@/content/faq";
import { cx } from "@/lib/cx";

import { SearchIcon } from "./icons";

export type FaqCenterLabels = {
  search: string;
  searchPlaceholder: string;
  area: string;
  category: string;
  all: string;
  empty: string;
  related: string;
  source: string;
  owner: string;
  reviewed: string;
  useful: string;
  yes: string;
  no: string;
  results: Record<"one" | "other", string>;
  pagination: string;
  previous: string;
  next: string;
  /** Modelos com `{page}` e `{total}`. */
  pageOf: string;
  goToPage: string;
  areas: Record<string, string>;
  categories: Record<string, string>;
  availability: Record<string, string>;
};

type VoteAction = (key: string, useful: boolean) => Promise<string>;

/**
 * Centro de perguntas frequentes: pesquisa (sem acentos, várias palavras), filtros por área e
 * categoria, acordeões nativos (`<details>`, acessíveis por teclado), perguntas relacionadas e
 * avaliação opcional da utilidade (a acção do servidor exige sessão). Pesquisa e filtros
 * aplicam-se a todo o catálogo autorizado; a lista é paginada (12 por página, DP-WEB-19).
 * `compact` omite filtros e paginação (FAQ contextual de um produto, já limitada).
 */
export const FAQ_PAGE_SIZE = 12;
const noSubscribe = () => () => {};
const readAreaParam = () => new URLSearchParams(window.location.search).get("area") ?? "";

export function FaqCenter({
  items,
  labels,
  initialArea = "",
  compact = false,
  vote,
}: {
  items: readonly FaqItem[];
  labels: FaqCenterLabels;
  initialArea?: string;
  compact?: boolean;
  vote?: VoteAction;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [chosenArea, setArea] = useState<string | null>(null);
  const [category, setCategory] = useState("");
  const [requestedPage, setPage] = useState(1);
  // Filtro inicial por área a partir de `?area=` (lido no cliente, sem tornar a página dinâmica
  // no servidor); a escolha do utilizador prevalece.
  const urlArea = useSyncExternalStore(noSubscribe, readAreaParam, () => "");
  const area =
    chosenArea ??
    (!compact && urlArea && items.some((i) => i.area === urlArea) ? urlArea : initialArea);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const visible = items.filter(
    (i) =>
      (!area || i.area === area) && (!category || i.category === category) && matchesFaq(i, query),
  );
  const totalPages = compact ? 1 : Math.max(1, Math.ceil(visible.length / FAQ_PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const shown = compact ? visible : visible.slice((page - 1) * FAQ_PAGE_SIZE, page * FAQ_PAGE_SIZE);
  const goTo = (next: number) => {
    setPage(next);
    document.getElementById(`${id}-lista`)?.scrollIntoView({ block: "start" });
  };
  // Pergunta relacionada: abre a página onde está (limpando filtros se estiver oculta).
  const showItem = (target: string) => {
    let index = visible.findIndex((i) => i.id === target);
    if (index < 0) {
      setQuery("");
      setArea("");
      setCategory("");
      index = items.findIndex((i) => i.id === target);
    }
    if (!compact) setPage(Math.floor(Math.max(index, 0) / FAQ_PAGE_SIZE) + 1);
    setTimeout(() => {
      const node = document.getElementById(`faq-${target}`);
      node?.querySelector("details")?.setAttribute("open", "");
      node?.scrollIntoView({ block: "start" });
      node?.querySelector("summary")?.focus();
    }, 0);
  };
  const areaOptions = [...new Set(items.map((i) => i.area))];
  const categoryOptions = [
    ...new Set(items.filter((i) => !area || i.area === area).map((i) => i.category)),
  ];
  const count =
    visible.length === 1
      ? labels.results.one
      : labels.results.other.replace("{n}", String(visible.length));

  return (
    <div className="grid gap-6">
      {!compact && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[2fr_1fr_1fr]" role="search">
          <label className="grid min-w-0 gap-1 text-sm font-medium" htmlFor={`${id}-q`}>
            {labels.search}
            <span className="relative">
              <SearchIcon className="text-gold pointer-events-none absolute top-1/2 left-4 -translate-y-1/2" />
              <input
                id={`${id}-q`}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder={labels.searchPlaceholder}
                className="border-border bg-elevated focus-visible:ring-ring focus-visible:border-gold h-12 w-full rounded-lg border pr-3 pl-11 focus-visible:ring-2 focus-visible:outline-none"
              />
            </span>
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-medium" htmlFor={`${id}-a`}>
            {labels.area}
            <select
              id={`${id}-a`}
              value={area}
              onChange={(e) => {
                setArea(e.target.value);
                setCategory("");
                setPage(1);
              }}
              className="border-border bg-elevated h-12 w-full min-w-0 rounded-lg border px-4"
            >
              <option value="">{labels.all}</option>
              {areaOptions.map((a) => (
                <option key={a} value={a}>
                  {labels.areas[a] ?? a}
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
                setCategory(e.target.value);
                setPage(1);
              }}
              className="border-border bg-elevated h-12 w-full min-w-0 rounded-lg border px-4"
            >
              <option value="">{labels.all}</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {labels.categories[c] ?? c}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {!compact && (
        <p className="text-muted-foreground text-sm" aria-live="polite" data-testid="faq-count">
          {count}
        </p>
      )}
      {visible.length === 0 ? (
        <p className="border-border rounded-lg border p-6">{labels.empty}</p>
      ) : (
        <ul
          className="divide-border border-border divide-y border-b"
          data-testid="faq-list"
          id={`${id}-lista`}
        >
          {shown.map((item) => (
            <li key={item.id} id={`faq-${item.id}`}>
              <details className="kg-details group">
                <summary className="focus-visible:ring-ring flex cursor-pointer items-center justify-between gap-4 px-1 py-5 text-base font-bold tracking-tight focus-visible:ring-2 focus-visible:outline-none sm:text-lg">
                  <span>
                    <span className="text-gold mb-1.5 block text-xs font-bold tracking-wider uppercase">
                      {labels.areas[item.area] ?? item.area}
                    </span>
                    {item.question}
                  </span>
                </summary>
                <div className="text-muted-foreground grid gap-3 px-1 pb-6">
                  <p className="max-w-prose text-pretty">{item.answer}</p>
                  <p className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
                    {labels.availability[item.availability] && (
                      <span className="border-gold/50 text-foreground rounded-full border px-2">
                        {labels.availability[item.availability]}
                      </span>
                    )}
                    <span>
                      {labels.source}: {item.source}
                    </span>
                    <span>
                      {labels.owner}: {item.owner}
                    </span>
                    <span>
                      {labels.reviewed}: {item.reviewedAt}
                    </span>
                  </p>
                  {item.related.filter((r) => byId.has(r)).length > 0 && (
                    <div className="text-sm">
                      <p className="font-semibold">{labels.related}</p>
                      <ul className="mt-1 grid gap-1">
                        {item.related
                          .filter((r) => byId.has(r))
                          .map((r) => (
                            <li key={r}>
                              <a
                                href={`#faq-${r}`}
                                onClick={(event) => {
                                  event.preventDefault();
                                  showItem(r);
                                }}
                                className="underline underline-offset-4"
                              >
                                {byId.get(r)!.question}
                              </a>
                            </li>
                          ))}
                      </ul>
                    </div>
                  )}
                  {vote && <Vote faqKey={item.id} vote={vote} labels={labels} />}
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      {totalPages > 1 && (
        <nav
          aria-label={labels.pagination}
          className="flex flex-wrap items-center gap-2"
          data-testid="faq-pages"
        >
          <button
            type="button"
            onClick={() => goTo(page - 1)}
            disabled={page === 1}
            className="border-border bg-elevated hover:border-gold rounded-full border px-4 py-2 text-sm disabled:opacity-50"
          >
            {labels.previous}
          </button>
          <ol className="flex flex-wrap gap-1">
            {Array.from({ length: totalPages }, (_, k) => k + 1).map((n) => (
              <li key={n}>
                <button
                  type="button"
                  onClick={() => goTo(n)}
                  aria-current={n === page ? "page" : undefined}
                  aria-label={labels.goToPage.replace("{page}", String(n))}
                  className="border-border bg-elevated hover:border-gold aria-[current=page]:bg-inverse aria-[current=page]:text-gold grid size-10 place-items-center rounded-full border text-sm"
                >
                  {n}
                </button>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => goTo(page + 1)}
            disabled={page === totalPages}
            className="border-border bg-elevated hover:border-gold rounded-full border px-4 py-2 text-sm disabled:opacity-50"
          >
            {labels.next}
          </button>
          <p className="text-muted-foreground text-sm" aria-live="polite">
            {labels.pageOf.replace("{page}", String(page)).replace("{total}", String(totalPages))}
          </p>
        </nav>
      )}
    </div>
  );
}

function Vote({
  faqKey,
  vote,
  labels,
}: {
  faqKey: string;
  vote: VoteAction;
  labels: FaqCenterLabels;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const send = (useful: boolean) => start(async () => setMessage(await vote(faqKey, useful)));
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span>{labels.useful}</span>
      {[true, false].map((useful) => (
        <button
          key={String(useful)}
          type="button"
          disabled={pending}
          onClick={() => send(useful)}
          className={cx(
            "border-border hover:bg-surface focus-visible:ring-ring rounded-md border px-3 py-1 focus-visible:ring-2 focus-visible:outline-none",
          )}
        >
          {useful ? labels.yes : labels.no}
        </button>
      ))}
      {message && (
        <span role="status" className="text-muted-foreground">
          {message}
        </span>
      )}
    </div>
  );
}
