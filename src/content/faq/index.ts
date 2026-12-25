/**
 * Centro de Perguntas Frequentes — catálogo versionado e fusão com a camada administrável.
 *
 * - `faqCatalog`: todas as perguntas (publicadas e rascunhos), por área.
 * - `resolveFaq`: perguntas PUBLICADAS no idioma pedido, já fundidas com a camada da base
 *   (`web_public_faq`, quando activa): uma entrada da base com a mesma chave substitui a do
 *   catálogo; uma chave arquivada na base oculta a do catálogo; chaves novas acrescentam-se.
 * - Rascunhos (`answer: null`) nunca são devolvidos.
 */
import { resolve, type PtLocale, type Text } from "../types";
import { coreFaq } from "./catalog/core";
import { formacaoFaq } from "./catalog/formacao";
import { grupoFaq } from "./catalog/grupo";
import { hcmFaq } from "./catalog/hcm";
import { myKilvoraFaq } from "./catalog/my-kilvora";
import { parceirosFaq } from "./catalog/parceiros";
import { posFaq } from "./catalog/pos";
import { segurancaFaq } from "./catalog/seguranca";
import { serviceDeskFaq } from "./catalog/service-desk";
import { subscricoesFaq } from "./catalog/subscricoes";
import {
  faqAreas,
  faqCategories,
  type FaqArea,
  type FaqAvailability,
  type FaqCategory,
  type FaqEntry,
} from "./types";

export * from "./types";

export const faqCatalog: readonly FaqEntry[] = [
  ...grupoFaq,
  ...hcmFaq,
  ...coreFaq,
  ...posFaq,
  ...myKilvoraFaq,
  ...serviceDeskFaq,
  ...parceirosFaq,
  ...subscricoesFaq,
  ...segurancaFaq,
  ...formacaoFaq,
];

/** Pergunta publicada, resolvida para um idioma (forma usada pela interface). */
export type FaqItem = {
  readonly id: string;
  readonly area: FaqArea;
  readonly category: FaqCategory;
  readonly question: string;
  readonly answer: string;
  readonly availability: FaqAvailability;
  readonly source: string;
  readonly owner: string;
  readonly reviewedAt: string;
  readonly keywords: readonly string[];
  readonly related: readonly string[];
  readonly origin: "catalogo" | "administracao";
};

/** Entrada publicada vinda da base (`web_public_faq`). */
export type FaqOverlayEntry = {
  key: string;
  area: string;
  category: string;
  question_ao: string;
  question_br: string | null;
  answer_ao: string;
  answer_br: string | null;
  availability: string;
  source: string;
  owner: string;
  reviewed_at: string;
  sort: number;
};

export type FaqOverlay = { entries: readonly FaqOverlayEntry[]; hidden: readonly string[] };

export const EMPTY_OVERLAY: FaqOverlay = { entries: [], hidden: [] };

const text = (value: Text, locale: PtLocale) => resolve(value, locale) as string;
const isArea = (v: string): v is FaqArea => (faqAreas as readonly string[]).includes(v);
const isCategory = (v: string): v is FaqCategory =>
  (faqCategories as readonly string[]).includes(v);
const AVAILABILITY = ["disponivel", "homologacao", "planeado", "nao-aplicavel"] as const;
const isAvailability = (v: string): v is FaqAvailability =>
  (AVAILABILITY as readonly string[]).includes(v);

export function resolveFaq(
  locale: PtLocale,
  overlay: FaqOverlay = EMPTY_OVERLAY,
  catalog: readonly FaqEntry[] = faqCatalog,
): FaqItem[] {
  const hidden = new Set(overlay.hidden);
  const fromDb = new Map<string, FaqItem>();
  for (const e of overlay.entries) {
    if (!isArea(e.area) || !isCategory(e.category) || !isAvailability(e.availability)) continue;
    fromDb.set(e.key, {
      id: e.key,
      area: e.area,
      category: e.category,
      question: locale === "pt-BR" && e.question_br ? e.question_br : e.question_ao,
      answer: locale === "pt-BR" && e.answer_br ? e.answer_br : e.answer_ao,
      availability: e.availability,
      source: e.source,
      owner: e.owner,
      reviewedAt: e.reviewed_at,
      keywords: [],
      related: [],
      origin: "administracao",
    });
  }
  const out: FaqItem[] = [];
  for (const entry of catalog) {
    if (hidden.has(entry.id)) continue;
    const override = fromDb.get(entry.id);
    if (override) {
      out.push({ ...override, keywords: entry.keywords ?? [], related: entry.related ?? [] });
      fromDb.delete(entry.id);
      continue;
    }
    if (entry.status !== "publicada" || entry.answer === null) continue;
    out.push({
      id: entry.id,
      area: entry.area,
      category: entry.category,
      question: text(entry.question, locale),
      answer: text(entry.answer, locale),
      availability: entry.availability,
      source: entry.source,
      owner: entry.owner,
      reviewedAt: entry.reviewedAt,
      keywords: entry.keywords ?? [],
      related: entry.related ?? [],
      origin: "catalogo",
    });
  }
  return [...out, ...fromDb.values()];
}

/** Contagens editoriais por área (publicadas / rascunhos) do catálogo versionado. */
export function faqInventory(catalog: readonly FaqEntry[] = faqCatalog) {
  return faqAreas.map((area) => {
    const items = catalog.filter((e) => e.area === area);
    return {
      area,
      published: items.filter((e) => e.status === "publicada").length,
      drafts: items.filter((e) => e.status === "rascunho").length,
    };
  });
}

/** Normalização para pesquisa (minúsculas, sem acentos). */
export function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

export function matchesFaq(item: FaqItem, query: string): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  const haystack = normalizeSearch([item.question, item.answer, ...item.keywords].join(" "));
  return q.split(/\s+/).every((word) => haystack.includes(word));
}
