import "server-only";

import { media } from "@/config/media";
import { site } from "@/config/site";
import { faqAreas, faqCategories } from "@/content/faq";
import { resolve, type Text } from "@/content/types";
import {
  availabilityLabels,
  faqAreaLabels,
  faqCategoryLabels,
  mediaCategoryLabels,
  productLabels,
  webPremium,
} from "@/content/web-premium";
import { MEDIA_CATEGORIES } from "@/domain/web/premium";

import type { FaqCenterLabels } from "./faq-center";
import type { MediaLibraryLabels } from "./media-library";

/** Textos resolvidos (servidor) para os componentes de cliente WEB-PREMIUM-02. */
const t = (value: Text) => resolve(value, site.locale) as string;

export function faqLabels(): FaqCenterLabels {
  const f = webPremium.faq;
  return {
    search: f.search,
    searchPlaceholder: f.searchPlaceholder,
    area: t(f.area),
    category: f.category,
    all: f.all,
    empty: t(f.empty),
    related: f.related,
    source: f.source,
    owner: t(f.owner),
    reviewed: t(f.reviewed),
    useful: t(f.useful),
    yes: f.yes,
    no: t(f.no),
    results: { one: f.results(1), other: "{n} perguntas" },
    pagination: t(f.pagination),
    previous: f.previous,
    next: t(f.next),
    pageOf: t(f.pageOf),
    goToPage: t(f.goToPage),
    areas: Object.fromEntries(faqAreas.map((a) => [a, faqAreaLabels[a]])),
    categories: Object.fromEntries(faqCategories.map((c) => [c, t(faqCategoryLabels[c])])),
    availability: Object.fromEntries(Object.entries(availabilityLabels).map(([k, v]) => [k, t(v)])),
  };
}

export function mediaLabels(): MediaLibraryLabels {
  const a = webPremium.academy;
  return {
    search: a.search,
    category: a.category,
    product: a.product,
    all: a.all,
    empty: t(a.empty),
    duration: t(a.duration),
    captions: t(a.captions),
    external: t(a.external),
    document: a.document,
    video: t(a.video),
    reserved: a.reserved,
    categories: Object.fromEntries(MEDIA_CATEGORIES.map((c) => [c, t(mediaCategoryLabels[c])])),
    products: { ...productLabels },
  };
}

export const mediaThumbnails = media;
