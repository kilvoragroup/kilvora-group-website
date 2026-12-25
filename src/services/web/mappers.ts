/**
 * Conversão defensiva das respostas JSON das RPCs `web_*` (M10). Linhas com forma inesperada
 * são descartadas (nunca chegam à interface); sem I/O.
 */
import {
  CAMPAIGN_MARKETS,
  CAMPAIGN_POSITIONS,
  FEEDBACK_KINDS,
  FEEDBACK_PRIORITIES,
  FEEDBACK_PRODUCTS,
  FEEDBACK_STATUSES,
  MEDIA_CATEGORIES,
  MEDIA_STATUSES,
  REVIEW_STATUSES,
  WEB_PRODUCTS,
} from "@/domain/web/premium";
import type { FaqOverlay, FaqOverlayEntry } from "@/content/faq";

import type {
  AdminCampaign,
  CampaignStats,
  SdLink,
  AdminFaqEntry,
  AdminFeedbackDetail,
  AdminFeedbackSummary,
  AdminMedia,
  AdminReview,
  FaqVotes,
  FeedbackDetail,
  FeedbackEvent,
  FeedbackSummary,
  MediaItem,
  MyReview,
  PublicCampaign,
  PublicReview,
  ReviewSummary,
  WebMetrics,
} from "./types";

type R = Record<string, unknown>;

export const rec = (v: unknown): R | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as R) : null;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const s = (v: unknown): string | null => (typeof v === "string" ? v : null);
const n = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const b = (v: unknown): boolean => v === true;
const one = <T extends string>(list: readonly T[], v: unknown): T | null =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : null;

function list<T>(v: unknown, map: (r: R) => T | null): T[] {
  return arr(v)
    .map((x) => {
      const r = rec(x);
      return r ? map(r) : null;
    })
    .filter((x): x is T => x !== null);
}

export function toPublicReview(r: R): PublicReview | null {
  const id = s(r.id);
  const product = one(WEB_PRODUCTS, r.product);
  const rating = n(r.rating);
  const comment = s(r.comment);
  const displayName = s(r.display_name);
  const publishedAt = s(r.published_at);
  if (!id || !product || !rating || !comment || !displayName || !publishedAt) return null;
  return {
    id,
    product,
    rating,
    comment,
    displayName,
    company: s(r.company),
    response: s(r.response),
    publishedAt,
  };
}

export function toReviewSummary(v: unknown): ReviewSummary {
  const r = rec(v);
  if (!r) return { count: 0, average: null, items: [] };
  const average = typeof r.average === "number" ? r.average : r.average ? Number(r.average) : null;
  return {
    count: n(r.count) ?? 0,
    average: average !== null && Number.isFinite(average) ? average : null,
    items: list(r.items, toPublicReview),
  };
}

export const toCampaigns = (v: unknown): PublicCampaign[] =>
  list(v, (r) => {
    const id = s(r.id);
    const title = s(r.title);
    if (!id || !title) return null;
    return {
      id,
      title,
      body: s(r.body),
      ctaLabel: s(r.cta_label),
      linkUrl: s(r.link_url),
      mediaKey: s(r.media_key),
      sponsorKind: r.sponsor_kind === "parceiro" ? "parceiro" : "propria",
      sponsorLabel: s(r.sponsor_label),
    };
  });

export function toMediaItem(r: R): MediaItem | null {
  const id = s(r.id);
  const title = s(r.title);
  const category = one(MEDIA_CATEGORIES, r.category);
  const url = s(r.url);
  if (!id || !title || !category || !url) return null;
  return {
    id,
    title,
    description: s(r.description),
    category,
    product: one(WEB_PRODUCTS, r.product),
    kind: r.kind === "documento" ? "documento" : "video",
    sourceKind: r.source_kind === "ligacao" ? "ligacao" : "ficheiro",
    url,
    thumbnailKey: s(r.thumbnail_key),
    durationSeconds: n(r.duration_seconds),
    captionsUrl: s(r.captions_url),
    visibility: r.visibility === "clientes" ? "clientes" : "publico",
  };
}

export const toMediaList = (v: unknown): MediaItem[] => list(v, toMediaItem);

export function toFaqOverlay(v: unknown): FaqOverlay {
  const r = rec(v);
  if (!r) return { entries: [], hidden: [] };
  const entries = list(r.entries, (e): FaqOverlayEntry | null => {
    const key = s(e.key);
    const qa = s(e.question_ao);
    const aa = s(e.answer_ao);
    if (!key || !qa || !aa) return null;
    return {
      key,
      area: s(e.area) ?? "",
      category: s(e.category) ?? "",
      question_ao: qa,
      question_br: s(e.question_br),
      answer_ao: aa,
      answer_br: s(e.answer_br),
      availability: s(e.availability) ?? "",
      source: s(e.source) ?? "",
      owner: s(e.owner) ?? "",
      reviewed_at: s(e.reviewed_at) ?? "",
      sort: n(e.sort) ?? 100,
    };
  });
  return { entries, hidden: arr(r.hidden).filter((x): x is string => typeof x === "string") };
}

export function toMyReview(r: R): MyReview | null {
  const id = s(r.id);
  const product = one(WEB_PRODUCTS, r.product);
  const status = one(REVIEW_STATUSES, r.status);
  const rating = n(r.rating);
  if (!id || !product || !status || !rating) return null;
  return {
    id,
    product,
    rating,
    comment: s(r.comment) ?? "",
    displayName: s(r.display_name) ?? "",
    company: s(r.company),
    consent: b(r.consent),
    status,
    response: s(r.response),
    createdAt: s(r.created_at) ?? "",
  };
}

export const toMyReviews = (v: unknown): MyReview[] => list(v, toMyReview);

export const toAdminReviews = (v: unknown): AdminReview[] =>
  list(v, (r) => {
    const base = toMyReview(r);
    if (!base) return null;
    return {
      ...base,
      moderationReason: s(r.moderation_reason),
      duplicates: Math.max(0, n(r.duplicates) ?? 0),
      version: n(r.version) ?? 1,
    };
  });

function toFeedbackSummary(r: R): FeedbackSummary | null {
  const id = s(r.id);
  const protocol = s(r.protocol);
  const kind = one(FEEDBACK_KINDS, r.kind);
  const product = one(FEEDBACK_PRODUCTS, r.product);
  const status = one(FEEDBACK_STATUSES, r.status);
  if (!id || !protocol || !kind || !product || !status) return null;
  return {
    id,
    protocol,
    kind,
    product,
    subject: s(r.subject) ?? "",
    status,
    createdAt: s(r.created_at) ?? "",
    updatedAt: s(r.updated_at) ?? "",
  };
}

export const toFeedbackList = (v: unknown): FeedbackSummary[] => list(v, toFeedbackSummary);

const toEvents = (v: unknown): FeedbackEvent[] =>
  list(v, (e) => {
    const kind = s(e.kind);
    if (!kind) return null;
    return {
      kind,
      fromValue: s(e.from_value),
      toValue: s(e.to_value),
      note: s(e.note),
      visibility: e.visibility === "interno" ? "interno" : "publico",
      actorRole:
        e.actor_role === "suporte" ? "suporte" : e.actor_role === "sistema" ? "sistema" : "cliente",
      createdAt: s(e.created_at) ?? "",
    };
  });

export function toFeedbackDetail(v: unknown): FeedbackDetail | null {
  const r = rec(v);
  const base = r ? toFeedbackSummary(r) : null;
  if (!r || !base) return null;
  return {
    ...base,
    description: s(r.description) ?? "",
    resolution: s(r.resolution),
    events: toEvents(r.events),
  };
}

function toAdminFeedbackSummary(r: R): AdminFeedbackSummary | null {
  const base = toFeedbackSummary(r);
  const priority = one(FEEDBACK_PRIORITIES, r.priority);
  if (!base || !priority) return null;
  return {
    ...base,
    priority,
    assigned: b(r.assigned),
    mine: b(r.mine),
    sdReference: s(r.sd_reference),
  };
}

export const toAdminFeedbackList = (v: unknown): AdminFeedbackSummary[] =>
  list(v, toAdminFeedbackSummary);

export function toAdminFeedbackDetail(v: unknown): AdminFeedbackDetail | null {
  const r = rec(v);
  const base = r ? toAdminFeedbackSummary(r) : null;
  if (!r || !base) return null;
  return {
    ...base,
    description: s(r.description) ?? "",
    resolution: s(r.resolution),
    contactName: s(r.contact_name) ?? "",
    contactEmail: s(r.contact_email) ?? "",
    contactPhone: s(r.contact_phone),
    company: s(r.company),
    consentContact: b(r.consent_contact),
    version: n(r.version) ?? 1,
    events: toEvents(r.events),
  };
}

export const toAdminCampaigns = (v: unknown): AdminCampaign[] =>
  list(v, (r) => {
    const id = s(r.id);
    const title = s(r.title);
    const position = one(CAMPAIGN_POSITIONS, r.position);
    const market = one(CAMPAIGN_MARKETS, r.market);
    const startsAt = s(r.starts_at);
    const endsAt = s(r.ends_at);
    if (!id || !title || !position || !market || !startsAt || !endsAt) return null;
    return {
      id,
      title,
      body: s(r.body),
      ctaLabel: s(r.cta_label),
      linkUrl: s(r.link_url),
      mediaKey: s(r.media_key),
      position,
      product: one(WEB_PRODUCTS, r.product),
      market,
      startsAt,
      endsAt,
      priority: n(r.priority) ?? 50,
      active: b(r.active),
      sponsorKind: r.sponsor_kind === "parceiro" ? "parceiro" : "propria",
      sponsorLabel: s(r.sponsor_label),
      live: b(r.live),
      version: n(r.version) ?? 1,
    };
  });

export const toAdminMedia = (v: unknown): AdminMedia[] =>
  list(v, (r) => {
    const base = toMediaItem(r);
    const status = one(MEDIA_STATUSES, r.status);
    if (!base || !status) return null;
    return { ...base, status, sort: n(r.sort) ?? 100, version: n(r.version) ?? 1 };
  });

export function toAdminFaq(v: unknown): { entries: AdminFaqEntry[]; votes: FaqVotes[] } {
  const r = rec(v);
  if (!r) return { entries: [], votes: [] };
  const entries = list(r.entries, (e): AdminFaqEntry | null => {
    const id = s(e.id);
    const key = s(e.key);
    const status = e.status === "publicada" || e.status === "arquivada" ? e.status : "rascunho";
    if (!id || !key) return null;
    return {
      id,
      key,
      area: s(e.area) ?? "",
      category: s(e.category) ?? "",
      questionAo: s(e.question_ao) ?? "",
      questionBr: s(e.question_br),
      answerAo: s(e.answer_ao),
      answerBr: s(e.answer_br),
      availability: s(e.availability) ?? "",
      status,
      source: s(e.source) ?? "",
      owner: s(e.owner) ?? "",
      reviewedAt: s(e.reviewed_at) ?? "",
      sort: n(e.sort) ?? 100,
      version: n(e.version) ?? 1,
    };
  });
  const votes = list(r.votes, (x): FaqVotes | null => {
    const key = s(x.key);
    return key ? { key, useful: n(x.useful) ?? 0, notUseful: n(x.not_useful) ?? 0 } : null;
  });
  return { entries, votes };
}

export function toMetrics(v: unknown): WebMetrics | null {
  const r = rec(v);
  if (!r) return null;
  const g = (k: string) => rec(r[k]) ?? {};
  const rv = g("reviews");
  const fb = g("feedback");
  const cp = g("campaigns");
  const md = g("media");
  const fq = g("faq");
  const avg = rv.average === null || rv.average === undefined ? null : Number(rv.average);
  return {
    reviews: {
      pending: n(rv.pending) ?? 0,
      published: n(rv.published) ?? 0,
      rejected: n(rv.rejected) ?? 0,
      average: avg !== null && Number.isFinite(avg) ? avg : null,
    },
    feedback: {
      open: n(fb.open) ?? 0,
      resolved: n(fb.resolved) ?? 0,
      complaints: n(fb.complaints) ?? 0,
      suggestions: n(fb.suggestions) ?? 0,
      praise: n(fb.praise) ?? 0,
      information: n(fb.information) ?? 0,
    },
    campaigns: { live: n(cp.live) ?? 0, total: n(cp.total) ?? 0 },
    media: {
      published: n(md.published) ?? 0,
      restricted: n(md.restricted) ?? 0,
      total: n(md.total) ?? 0,
    },
    faq: {
      entries: n(fq.entries) ?? 0,
      published: n(fq.published) ?? 0,
      useful: n(fq.useful) ?? 0,
      notUseful: n(fq.not_useful) ?? 0,
    },
  };
}

export function toCampaignStats(v: unknown): CampaignStats[] {
  return list(v, (r) => {
    const id = s(r.id);
    const title = s(r.title);
    if (!id || !title) return null;
    return { id, title, impressions: n(r.impressions) ?? 0, clicks: n(r.clicks) ?? 0 };
  });
}

export function toSdLink(v: unknown): SdLink | null {
  const r = rec(v);
  if (!r) return null;
  return { reference: s(r.reference), visible: b(r.visible), status: s(r.status) };
}
