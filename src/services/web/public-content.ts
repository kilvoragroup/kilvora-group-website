import "server-only";

import { cacheLife } from "next/cache";

import { isWebDynamicContentEnabled } from "@/config/web-content";
import { EMPTY_OVERLAY, type FaqOverlay } from "@/content/faq";
import type { CampaignMarket, CampaignPosition, WebProduct } from "@/domain/web/premium";
import { createSupabasePublicClient } from "@/lib/supabase/public";

import { toCampaigns, toFaqOverlay, toMediaList, toReviewSummary } from "./mappers";
import type { MediaItem, PublicCampaign, ReviewSummary } from "./types";

/**
 * Leituras públicas de conteúdo publicado (WEB-PREMIUM-02), em cache partilhada (minutos).
 * Sem sessão e sem cookies (papel `anon`, excepção C9-R da M11). Com o interruptor desligado
 * devolvem vazio sem contactar a base. Qualquer erro devolve vazio: as secções
 * sem conteúdo ficam ocultas, nunca com erro visível nem espaço reservado vazio.
 */

const EMPTY_REVIEWS: ReviewSummary = { count: 0, average: null, items: [] };

async function call(fn: string, args: Record<string, unknown>): Promise<unknown> {
  try {
    const client = createSupabasePublicClient();
    // As RPCs públicas aceitam só os argumentos declarados; a base valida-os.
    const { data, error } = await (
      client.rpc as unknown as (
        f: string,
        a: Record<string, unknown>,
      ) => Promise<{ data: unknown; error: unknown }>
    )(fn, args);
    return error ? null : data;
  } catch {
    return null;
  }
}

/** Contagem anónima C9-W (sem cache). Erros ignorados: a contagem nunca afecta a página. */
export async function trackCampaign(id: string, kind: "impressao" | "clique"): Promise<void> {
  if (!isWebDynamicContentEnabled()) return;
  await call("web_track_campaign", { p_id: id, p_kind: kind });
}

export async function getPublicReviews(product: WebProduct | "todos"): Promise<ReviewSummary> {
  "use cache";
  cacheLife("minutes");
  if (!isWebDynamicContentEnabled()) return EMPTY_REVIEWS;
  const data = await call("web_public_reviews", { p_product: product });
  return data ? toReviewSummary(data) : EMPTY_REVIEWS;
}

export async function getPublicCampaigns(
  position: CampaignPosition,
  product: WebProduct | null,
  market: CampaignMarket = "todos",
): Promise<PublicCampaign[]> {
  "use cache";
  cacheLife("minutes");
  if (!isWebDynamicContentEnabled()) return [];
  const data = await call("web_public_campaigns", {
    p_position: position,
    p_product: product,
    p_market: market,
  });
  return toCampaigns(data);
}

export async function getPublicMedia(product: WebProduct | null): Promise<MediaItem[]> {
  "use cache";
  cacheLife("minutes");
  if (!isWebDynamicContentEnabled()) return [];
  const data = await call("web_public_media", { p_product: product });
  return toMediaList(data);
}

/**
 * WEB-PREMIUM-04.R1 — Leitura SEM cache para autorizar a entrega de um vídeo próprio: só um
 * registo publicado e público (estado actual, não o da cache) é servido a visitantes.
 */
export async function isPublishedPublicMedia(url: string): Promise<boolean> {
  if (!isWebDynamicContentEnabled()) return false;
  const data = await call("web_public_media", { p_product: null });
  return data ? toMediaList(data).some((item) => item.url === url) : false;
}

export async function getFaqOverlay(): Promise<FaqOverlay> {
  "use cache";
  cacheLife("minutes");
  if (!isWebDynamicContentEnabled()) return EMPTY_OVERLAY;
  const data = await call("web_public_faq", {});
  return data ? toFaqOverlay(data) : EMPTY_OVERLAY;
}
