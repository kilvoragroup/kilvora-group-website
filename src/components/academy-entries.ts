import "server-only";

import { media, type MediaAsset } from "@/config/media";
import { site } from "@/config/site";
import { academy, academySlots, type AcademySlot } from "@/content/academy";
import { resolve, type Text } from "@/content/types";
import { mediaCategoryLabels, productLabels, webPremium } from "@/content/web-premium";
import { linkAcademy } from "@/domain/web/academy";
import { formatDuration, isMediaKey, MEDIA_CATEGORIES } from "@/domain/web/premium";
import type { MediaItem } from "@/services/web/types";

import type { AcademyEntry, AcademyLabels } from "./academy-library";

/**
 * WEB-PREMIUM-04.R1 — Entradas da biblioteca (servidor): os seis cartões de apresentação, com o
 * vídeo associado pela capa quando existe, seguidos dos restantes conteúdos publicados.
 */
const t = (value: Text) => resolve(value, site.locale) as string;

function tag(product: string | null, category: string): string {
  const cat = t(mediaCategoryLabels[category as keyof typeof mediaCategoryLabels] ?? category);
  return product
    ? `${productLabels[product as keyof typeof productLabels] ?? product} · ${cat}`
    : cat;
}

function cover(item: MediaItem): MediaAsset {
  if (item.thumbnailKey && isMediaKey(item.thumbnailKey)) return media[item.thumbnailKey];
  if (item.product === "pos") return media.posVisaoGeral;
  if (item.product === "hcm") return media.hcmDashboard;
  return media.heroEmpresarial;
}

const toMedia = (item: MediaItem) => ({
  kind: item.kind,
  sourceKind: item.sourceKind,
  url: item.url,
  captionsUrl: item.captionsUrl,
  duration: formatDuration(item.durationSeconds),
});

function slotEntry(slot: AcademySlot, item: MediaItem | null, status?: string): AcademyEntry {
  return {
    key: `slot-${slot.id}`,
    slotId: slot.id,
    title: item?.title ?? t(slot.title),
    description: item?.description ?? t(slot.description),
    category: item?.category ?? slot.category,
    product: slot.product,
    tag: tag(slot.product, item?.category ?? slot.category),
    cover: media[slot.id],
    views: item ? [] : slot.views.map((key) => media[key]),
    media: item ? toMedia(item) : null,
    ...(status ? { status } : {}),
  };
}

/** Biblioteca pública: só conteúdos publicados (a RPC já filtra estado e visibilidade). */
export function publicAcademyEntries(items: readonly MediaItem[]): AcademyEntry[] {
  const { cards, extras } = linkAcademy(academySlots, items);
  return [
    ...cards.map(({ slot, item }) => slotEntry(slot, item)),
    ...extras.map((item) => ({
      key: `item-${item.id}`,
      slotId: null,
      title: item.title,
      description: item.description ?? "",
      category: item.category,
      product: item.product,
      tag: tag(item.product, item.category),
      cover: cover(item),
      views: [],
      media: toMedia(item),
    })),
  ];
}

/**
 * Consola: os seis cartões com o registo associado em QUALQUER estado (rascunho, publicado,
 * retirado), para inserir, substituir ou retirar sem duplicar. O cartão mostra a apresentação
 * enquanto não houver vídeo publicado.
 */
export function managedAcademyEntries<M extends MediaItem & { status: string }>(
  records: readonly M[],
): { entry: AcademyEntry; record: M | null }[] {
  // Registos activos primeiro: um vídeo retirado nunca esconde o vídeo activo do mesmo cartão.
  const ordered = [...records].sort(
    (a, b) => Number(a.status === "arquivado") - Number(b.status === "arquivado"),
  );
  const { cards } = linkAcademy(academySlots, ordered);
  const statusLabels = academy.manager.status as Record<string, string>;
  return cards.map(({ slot, item }) => ({
    entry: slotEntry(slot, null, item ? (statusLabels[item.status] ?? item.status) : undefined),
    record: item,
  }));
}

export function academyLabels(): AcademyLabels {
  const l = academy.library;
  const a = webPremium.academy;
  return {
    eyebrow: l.eyebrow,
    title: t(l.title),
    filterGroup: l.filterGroup,
    tabs: { todos: l.tabs.todos, comercial: l.tabs.comercial, formacao: t(l.tabs.formacao) },
    more: t(l.more),
    search: a.search,
    product: a.product,
    category: a.category,
    all: a.all,
    products: { ...productLabels },
    categories: Object.fromEntries(MEDIA_CATEGORIES.map((c) => [c, t(mediaCategoryLabels[c])])),
    openPresentation: t(l.openPresentation),
    playVideo: t(l.playVideo),
    youtube: l.youtube,
    external: t(a.external),
    document: a.document,
    newTab: t(l.newTab),
    captions: t(a.captions),
    note: t(l.note),
    illustrative: l.illustrative,
    previous: l.previous,
    next: l.next,
    close: l.close,
    noResults: t(l.noResults),
    clear: l.clear,
  };
}
