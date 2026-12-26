/**
 * Domínio WEB-PREMIUM-02 (M10): avaliações, relacionamento, campanhas, Media & Academy e FAQ.
 * Sem I/O. Os limites reproduzem as RPCs `web_*`; a base volta a validar tudo (defesa dupla).
 *
 * Os erros de campo são chaves fechadas (`WebIssue`); os textos vivem em
 * `src/content/web-premium.ts`. Nunca se aceitam organizações, autores ou totais do navegador.
 */
import { media } from "@/config/media";
import { isAuthorisedMediaHost } from "@/config/media-providers";

import { isYoutubeHost, youtubeLink } from "./academy-links";

type Raw = Record<string, unknown>;

export const WEB_PRODUCTS = ["grupo", "hcm", "core", "pos", "websites"] as const;
export type WebProduct = (typeof WEB_PRODUCTS)[number];

export const FEEDBACK_PRODUCTS = [
  ...WEB_PRODUCTS,
  "my-kilvora",
  "service-desk",
  "parceiros",
  "outro",
] as const;
export type FeedbackProduct = (typeof FEEDBACK_PRODUCTS)[number];

export const FEEDBACK_KINDS = ["reclamacao", "sugestao", "elogio", "informacao"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const FEEDBACK_STATUSES = [
  "recebido",
  "em_analise",
  "encaminhado",
  "resolvido",
  "encerrado",
] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const FEEDBACK_PRIORITIES = ["baixa", "normal", "alta", "critica"] as const;
export type FeedbackPriority = (typeof FEEDBACK_PRIORITIES)[number];

export const REVIEW_STATUSES = ["pendente", "publicada", "rejeitada", "arquivada"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const REVIEW_ACTIONS = ["publicar", "rejeitar", "arquivar", "responder"] as const;
export type ReviewAction = (typeof REVIEW_ACTIONS)[number];

export const CAMPAIGN_POSITIONS = [
  "home-destaque",
  "home-faixa",
  "produto-faixa",
  "academia-faixa",
] as const;
export type CampaignPosition = (typeof CAMPAIGN_POSITIONS)[number];

export const CAMPAIGN_MARKETS = ["todos", "ao", "br"] as const;
export type CampaignMarket = (typeof CAMPAIGN_MARKETS)[number];

export const MEDIA_CATEGORIES = [
  "institucional",
  "comercial",
  "produto",
  "demonstracao",
  "formacao",
  "tutorial",
  "webinar",
  "novidade",
] as const;
export type MediaCategory = (typeof MEDIA_CATEGORIES)[number];

export const MEDIA_STATUSES = ["rascunho", "publicado", "arquivado"] as const;
export type MediaStatus = (typeof MEDIA_STATUSES)[number];

export const FAQ_DB_STATUSES = ["rascunho", "publicada", "arquivada"] as const;
export type FaqDbStatus = (typeof FAQ_DB_STATUSES)[number];

export type WebIssue =
  | "required"
  | "product"
  | "rating"
  | "comment"
  | "displayName"
  | "company"
  | "kind"
  | "subject"
  | "description"
  | "contactName"
  | "phone"
  | "consent"
  | "message"
  | "status"
  | "priority"
  | "sdReference"
  | "resolution"
  | "note"
  | "title"
  | "body"
  | "cta"
  | "link"
  | "mediaKey"
  | "position"
  | "market"
  | "dates"
  | "priorityRange"
  | "sponsor"
  | "category"
  | "url"
  | "duration"
  | "captions"
  | "visibility"
  | "key"
  | "area"
  | "question"
  | "answer"
  | "availability"
  | "source"
  | "owner"
  | "sort"
  | "action"
  | "response"
  | "coverTaken";

export type WebIssues = Partial<Record<string, WebIssue>>;
export type WebParsed<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly issues: WebIssues };

const str = (raw: Raw, key: string): string => {
  const value = raw[key];
  return typeof value === "string" ? value.trim() : "";
};
const checked = (raw: Raw, key: string): boolean => raw[key] === "on" || raw[key] === true;
const oneOf = <T extends string>(list: readonly T[], value: string): value is T =>
  (list as readonly string[]).includes(value);
const len = (value: string) => [...value].length;

function done<T>(issues: WebIssues, value: T): WebParsed<T> {
  return Object.keys(issues).length > 0 ? { ok: false, issues } : { ok: true, value };
}

/** Texto opcional: vazio → null; fora dos limites → problema. */
function optional(
  issues: WebIssues,
  field: string,
  value: string,
  min: number,
  max: number,
  issue: WebIssue,
): string | null {
  if (!value) return null;
  if (len(value) < min || len(value) > max) issues[field] = issue;
  return value;
}

function required(
  issues: WebIssues,
  field: string,
  value: string,
  min: number,
  max: number,
  issue: WebIssue,
): string {
  if (!value) issues[field] = "required";
  else if (len(value) < min || len(value) > max) issues[field] = issue;
  return value;
}

/** Ligação de campanha: caminho interno ou https (nunca javascript:, data: ou http:). */
export function isSafeLink(value: string): boolean {
  return (
    /^\/[a-z0-9/_#?=&-]*$/.test(value) ||
    /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s<>"]*)?$/.test(value)
  );
}

export function isMediaKey(value: string): value is keyof typeof media {
  return Object.hasOwn(media, value);
}

// ---------------------------------------------------------------------------------------------
// Avaliações
// ---------------------------------------------------------------------------------------------

export type ReviewInput = {
  product: WebProduct;
  rating: number;
  comment: string;
  displayName: string;
  company: string | null;
  consent: boolean;
};

export function parseReview(raw: Raw): WebParsed<ReviewInput> {
  const issues: WebIssues = {};
  const product = str(raw, "product");
  if (!oneOf(WEB_PRODUCTS, product)) issues.product = "product";
  const rating = Number(str(raw, "rating"));
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) issues.rating = "rating";
  const comment = required(issues, "comment", str(raw, "comment"), 20, 1500, "comment");
  const displayName = required(
    issues,
    "displayName",
    str(raw, "displayName"),
    2,
    80,
    "displayName",
  );
  const company = optional(issues, "company", str(raw, "company"), 2, 120, "company");
  return done(issues, {
    product: product as WebProduct,
    rating,
    comment,
    displayName,
    company,
    consent: checked(raw, "consent"),
  });
}

export type ModerationInput = {
  id: string;
  action: ReviewAction;
  text: string | null;
  version: number;
};

export function parseModeration(raw: Raw): WebParsed<ModerationInput> {
  const issues: WebIssues = {};
  const id = str(raw, "id");
  const action = str(raw, "action");
  if (!oneOf(REVIEW_ACTIONS, action)) issues.action = "action";
  const text = str(raw, "text");
  if (action === "rejeitar" && !text) issues.text = "required";
  if (action === "responder" && !text) issues.text = "required";
  if (text && (len(text) < 3 || len(text) > (action === "responder" ? 1000 : 500)))
    issues.text = "response";
  const version = Number(str(raw, "version"));
  if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(version)) issues.action = "action";
  return done(issues, { id, action: action as ReviewAction, text: text || null, version });
}

/** Média de classificações (só avaliações publicadas são passadas aqui). */
export function averageRating(ratings: readonly number[]): number | null {
  if (ratings.length === 0) return null;
  return Math.round((ratings.reduce((sum, r) => sum + r, 0) / ratings.length) * 10) / 10;
}

// ---------------------------------------------------------------------------------------------
// Relacionamento (reclamações, sugestões, elogios, informação)
// ---------------------------------------------------------------------------------------------

export type FeedbackInput = {
  kind: FeedbackKind;
  product: FeedbackProduct;
  subject: string;
  description: string;
  contactName: string;
  company: string | null;
  phone: string | null;
  consentPrivacy: true;
  consentContact: boolean;
};

export function parseFeedback(raw: Raw): WebParsed<FeedbackInput> {
  const issues: WebIssues = {};
  const kind = str(raw, "kind");
  if (!oneOf(FEEDBACK_KINDS, kind)) issues.kind = "kind";
  const product = str(raw, "product");
  if (!oneOf(FEEDBACK_PRODUCTS, product)) issues.product = "product";
  const subject = required(issues, "subject", str(raw, "subject"), 5, 150, "subject");
  const description = required(
    issues,
    "description",
    str(raw, "description"),
    20,
    4000,
    "description",
  );
  const contactName = required(
    issues,
    "contactName",
    str(raw, "contactName"),
    2,
    120,
    "contactName",
  );
  const company = optional(issues, "company", str(raw, "company"), 2, 160, "company");
  const phone = str(raw, "phone") || null;
  if (phone && !/^\+?[0-9 ]{7,20}$/.test(phone)) issues.phone = "phone";
  if (!checked(raw, "consentPrivacy")) issues.consentPrivacy = "consent";
  return done(issues, {
    kind: kind as FeedbackKind,
    product: product as FeedbackProduct,
    subject,
    description,
    contactName,
    company,
    phone,
    consentPrivacy: true,
    consentContact: checked(raw, "consentContact"),
  });
}

export function parseReply(raw: Raw): WebParsed<{ id: string; message: string }> {
  const issues: WebIssues = {};
  const id = str(raw, "id");
  const message = required(issues, "message", str(raw, "message"), 3, 2000, "message");
  if (!/^[0-9a-f-]{36}$/i.test(id)) issues.message = "required";
  return done(issues, { id, message });
}

export type FeedbackUpdate = {
  id: string;
  status: FeedbackStatus | null;
  priority: FeedbackPriority | null;
  assignSelf: boolean;
  sdReference: string | null;
  note: string | null;
  notePublic: boolean;
  resolution: string | null;
  version: number;
};

export function parseFeedbackUpdate(raw: Raw): WebParsed<FeedbackUpdate> {
  const issues: WebIssues = {};
  const id = str(raw, "id");
  const status = str(raw, "status");
  if (status && !oneOf(FEEDBACK_STATUSES, status)) issues.status = "status";
  const priority = str(raw, "priority");
  if (priority && !oneOf(FEEDBACK_PRIORITIES, priority)) issues.priority = "priority";
  const sdReference = str(raw, "sdReference").toUpperCase() || null;
  if (sdReference && !/^SD-\d{4}-\d{6}$/.test(sdReference)) issues.sdReference = "sdReference";
  const note = optional(issues, "note", str(raw, "note"), 3, 2000, "note");
  const resolution = optional(issues, "resolution", str(raw, "resolution"), 3, 2000, "resolution");
  if (status === "encaminhado" && !sdReference && !str(raw, "currentSd"))
    issues.sdReference = "sdReference";
  if (
    (status === "resolvido" || status === "encerrado") &&
    !resolution &&
    !str(raw, "hasResolution")
  )
    issues.resolution = "resolution";
  const version = Number(str(raw, "version"));
  if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(version)) issues.status = "status";
  return done(issues, {
    id,
    status: (status || null) as FeedbackStatus | null,
    priority: (priority || null) as FeedbackPriority | null,
    assignSelf: checked(raw, "assignSelf"),
    sdReference,
    note,
    notePublic: checked(raw, "notePublic"),
    resolution,
    version,
  });
}

// ---------------------------------------------------------------------------------------------
// Campanhas
// ---------------------------------------------------------------------------------------------

export type CampaignData = {
  title: string;
  body: string | null;
  cta_label: string | null;
  link_url: string | null;
  media_key: string | null;
  position: CampaignPosition;
  product: WebProduct | null;
  market: CampaignMarket;
  starts_at: string;
  ends_at: string;
  priority: number;
  active: boolean;
  sponsor_kind: "propria" | "parceiro";
  sponsor_label: string | null;
};

/** `AAAA-MM-DDTHH:MM` (hora de Luanda, UTC+1 sem horário de Verão) → ISO UTC. */
export function luandaLocalToUtc(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [y, mo, d, h, mi] = match.slice(1).map(Number);
  const utc = Date.UTC(y, mo - 1, d, h - 1, mi);
  const check = new Date(utc + 3_600_000);
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return new Date(utc).toISOString();
}

export function parseCampaign(
  raw: Raw,
): WebParsed<{ id: string | null; version: number | null; data: CampaignData }> {
  const issues: WebIssues = {};
  const title = required(issues, "title", str(raw, "title"), 3, 120, "title");
  const body = optional(issues, "body", str(raw, "body"), 3, 300, "body");
  const cta = optional(issues, "cta_label", str(raw, "cta_label"), 2, 40, "cta");
  const link = str(raw, "link_url") || null;
  if (link && !isSafeLink(link)) issues.link_url = "link";
  if (Boolean(cta) !== Boolean(link)) issues.cta_label = "cta";
  const mediaKey = str(raw, "media_key") || null;
  if (mediaKey && !isMediaKey(mediaKey)) issues.media_key = "mediaKey";
  const position = str(raw, "position");
  if (!oneOf(CAMPAIGN_POSITIONS, position)) issues.position = "position";
  const product = str(raw, "product") || null;
  if (product && !oneOf(WEB_PRODUCTS, product)) issues.product = "product";
  const market = str(raw, "market") || "todos";
  if (!oneOf(CAMPAIGN_MARKETS, market)) issues.market = "market";
  const starts = luandaLocalToUtc(str(raw, "starts_at"));
  const ends = luandaLocalToUtc(str(raw, "ends_at"));
  if (
    !starts ||
    !ends ||
    Date.parse(ends) <= Date.parse(starts) ||
    Date.parse(ends) - Date.parse(starts) > 366 * 86_400_000
  )
    issues.starts_at = "dates";
  const priority = Number(str(raw, "priority") || "50");
  if (!Number.isInteger(priority) || priority < 0 || priority > 100)
    issues.priority = "priorityRange";
  const sponsorKind = str(raw, "sponsor_kind") === "parceiro" ? "parceiro" : "propria";
  const sponsorLabel = optional(
    issues,
    "sponsor_label",
    str(raw, "sponsor_label"),
    2,
    80,
    "sponsor",
  );
  if ((sponsorKind === "parceiro") !== Boolean(sponsorLabel)) issues.sponsor_label = "sponsor";
  const id = str(raw, "id") || null;
  const version = str(raw, "version") ? Number(str(raw, "version")) : null;
  return done(issues, {
    id,
    version,
    data: {
      title,
      body,
      cta_label: cta,
      link_url: link,
      media_key: mediaKey,
      position: position as CampaignPosition,
      product: product as WebProduct | null,
      market: market as CampaignMarket,
      starts_at: starts ?? "",
      ends_at: ends ?? "",
      priority,
      active: checked(raw, "active"),
      sponsor_kind: sponsorKind,
      sponsor_label: sponsorLabel,
    },
  });
}

/** Campanha visível agora (mesma regra da base). */
export function isCampaignLive(
  c: { active: boolean; starts_at: string; ends_at: string },
  now = Date.now(),
): boolean {
  return c.active && now >= Date.parse(c.starts_at) && now < Date.parse(c.ends_at);
}

// ---------------------------------------------------------------------------------------------
// Media & Academy
// ---------------------------------------------------------------------------------------------

export type MediaData = {
  title: string;
  description: string | null;
  category: MediaCategory;
  product: WebProduct | null;
  kind: "video" | "documento";
  source_kind: "ficheiro" | "ligacao";
  url: string;
  thumbnail_key: string | null;
  duration_seconds: number | null;
  captions_url: string | null;
  visibility: "publico" | "clientes";
  status: MediaStatus;
  sort: number;
};

export function isSafeMediaUrl(sourceKind: string, url: string): boolean {
  if (url.includes("..") || url.includes("//", sourceKind === "ficheiro" ? 0 : 8)) return false;
  if (sourceKind === "ficheiro") return /^\/media\/[a-z0-9/_.-]+\.(mp4|webm|pdf)$/.test(url);
  if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s<>"]*)?$/.test(url)) return false;
  // Ligações externas só para fornecedores admitidos (DP-WEB-22).
  try {
    return isAuthorisedMediaHost(new URL(url).hostname);
  } catch {
    return false;
  }
}

export function parseMedia(
  raw: Raw,
): WebParsed<{ id: string | null; version: number | null; data: MediaData }> {
  const issues: WebIssues = {};
  const title = required(issues, "title", str(raw, "title"), 3, 140, "title");
  const description = optional(
    issues,
    "description",
    str(raw, "description"),
    3,
    600,
    "description",
  );
  const category = str(raw, "category");
  if (!oneOf(MEDIA_CATEGORIES, category)) issues.category = "category";
  const product = str(raw, "product") || null;
  if (product && !oneOf(WEB_PRODUCTS, product)) issues.product = "product";
  const kind = str(raw, "kind") === "documento" ? "documento" : "video";
  const sourceKind = str(raw, "source_kind") === "ligacao" ? "ligacao" : "ficheiro";
  let url = str(raw, "url");
  if (!url) issues.url = "required";
  else if (!isSafeMediaUrl(sourceKind, url)) issues.url = "url";
  // WEB-PREMIUM-04.R1: vídeo próprio só MP4/WebM; YouTube só um vídeo concreto, normalizado.
  else if (kind === "video" && sourceKind === "ficheiro" && !/\.(mp4|webm)$/.test(url))
    issues.url = "url";
  else if (sourceKind === "ligacao" && isYoutubeHost(new URL(url).hostname)) {
    const canonical = kind === "video" ? youtubeLink(url) : null;
    if (canonical) url = canonical;
    else issues.url = "url";
  }
  const thumb = str(raw, "thumbnail_key") || null;
  if (thumb && !isMediaKey(thumb)) issues.thumbnail_key = "mediaKey";
  const durationRaw = str(raw, "duration_seconds");
  const duration = durationRaw ? Number(durationRaw) : null;
  if (duration !== null && (!Number.isInteger(duration) || duration < 1 || duration > 36000))
    issues.duration_seconds = "duration";
  const captions = str(raw, "captions_url") || null;
  if (captions && (captions.includes("..") || !/^\/media\/[a-z0-9/_.-]+\.vtt$/.test(captions)))
    issues.captions_url = "captions";
  const visibility = str(raw, "visibility") === "clientes" ? "clientes" : "publico";
  const status = str(raw, "status") || "rascunho";
  if (!oneOf(MEDIA_STATUSES, status)) issues.status = "status";
  const sort = Number(str(raw, "sort") || "100");
  if (!Number.isInteger(sort) || sort < 0 || sort > 1000) issues.sort = "sort";
  const id = str(raw, "id") || null;
  const version = str(raw, "version") ? Number(str(raw, "version")) : null;
  return done(issues, {
    id,
    version,
    data: {
      title,
      description,
      category: category as MediaCategory,
      product: product as WebProduct | null,
      kind,
      source_kind: sourceKind,
      url,
      thumbnail_key: thumb,
      duration_seconds: duration,
      captions_url: captions,
      visibility,
      status: status as MediaStatus,
      sort,
    },
  });
}

/** Duração legível (mm:ss ou h:mm:ss). */
export function formatDuration(seconds: number | null): string | null {
  if (!seconds || seconds < 1) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

// ---------------------------------------------------------------------------------------------
// FAQ administrável
// ---------------------------------------------------------------------------------------------

export type FaqData = {
  key: string;
  area: string;
  category: string;
  question_ao: string;
  question_br: string | null;
  answer_ao: string | null;
  answer_br: string | null;
  availability: string;
  status: FaqDbStatus;
  source: string;
  owner: string;
  sort: number;
};

export function parseFaq(
  raw: Raw,
  lists: { areas: readonly string[]; categories: readonly string[] },
): WebParsed<{ id: string | null; version: number | null; data: FaqData }> {
  const issues: WebIssues = {};
  const key = str(raw, "key");
  if (!/^[a-z0-9][a-z0-9-]{2,79}$/.test(key)) issues.key = "key";
  const area = str(raw, "area");
  if (!lists.areas.includes(area)) issues.area = "area";
  const category = str(raw, "category");
  if (!lists.categories.includes(category)) issues.category = "category";
  const questionAo = required(issues, "question_ao", str(raw, "question_ao"), 8, 200, "question");
  const questionBr = optional(issues, "question_br", str(raw, "question_br"), 8, 200, "question");
  const answerAo = optional(issues, "answer_ao", str(raw, "answer_ao"), 10, 2000, "answer");
  const answerBr = optional(issues, "answer_br", str(raw, "answer_br"), 10, 2000, "answer");
  const availability = str(raw, "availability");
  if (!["disponivel", "homologacao", "planeado", "nao-aplicavel"].includes(availability))
    issues.availability = "availability";
  const status = str(raw, "status") || "rascunho";
  if (!oneOf(FAQ_DB_STATUSES, status)) issues.status = "status";
  if (status === "publicada" && !answerAo) issues.answer_ao = "answer";
  const source = required(issues, "source", str(raw, "source"), 3, 200, "source");
  const owner = required(issues, "owner", str(raw, "owner"), 3, 80, "owner");
  const sort = Number(str(raw, "sort") || "100");
  if (!Number.isInteger(sort) || sort < 0 || sort > 1000) issues.sort = "sort";
  const id = str(raw, "id") || null;
  const version = str(raw, "version") ? Number(str(raw, "version")) : null;
  return done(issues, {
    id,
    version,
    data: {
      key,
      area,
      category,
      question_ao: questionAo,
      question_br: questionBr,
      answer_ao: answerAo,
      answer_br: answerBr,
      availability,
      status: status as FaqDbStatus,
      source,
      owner,
      sort,
    },
  });
}
