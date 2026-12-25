/** Formas devolvidas pelas RPCs `web_*` (M10), já validadas pelos serviços. */
import type {
  CampaignMarket,
  CampaignPosition,
  FeedbackKind,
  FeedbackPriority,
  FeedbackProduct,
  FeedbackStatus,
  MediaCategory,
  MediaStatus,
  ReviewStatus,
  WebProduct,
} from "@/domain/web/premium";

export type PublicReview = {
  id: string;
  product: WebProduct;
  rating: number;
  comment: string;
  displayName: string;
  company: string | null;
  response: string | null;
  publishedAt: string;
};

export type ReviewSummary = { count: number; average: number | null; items: PublicReview[] };

export type PublicCampaign = {
  id: string;
  title: string;
  body: string | null;
  ctaLabel: string | null;
  linkUrl: string | null;
  mediaKey: string | null;
  sponsorKind: "propria" | "parceiro";
  sponsorLabel: string | null;
};

export type MediaItem = {
  id: string;
  title: string;
  description: string | null;
  category: MediaCategory;
  product: WebProduct | null;
  kind: "video" | "documento";
  sourceKind: "ficheiro" | "ligacao";
  url: string;
  thumbnailKey: string | null;
  durationSeconds: number | null;
  captionsUrl: string | null;
  visibility: "publico" | "clientes";
};

export type MyReview = {
  id: string;
  product: WebProduct;
  rating: number;
  comment: string;
  displayName: string;
  company: string | null;
  consent: boolean;
  status: ReviewStatus;
  response: string | null;
  createdAt: string;
};

export type AdminReview = MyReview & {
  moderationReason: string | null;
  duplicates: number;
  version: number;
};

export type FeedbackSummary = {
  id: string;
  protocol: string;
  kind: FeedbackKind;
  product: FeedbackProduct;
  subject: string;
  status: FeedbackStatus;
  createdAt: string;
  updatedAt: string;
};

export type FeedbackEvent = {
  kind: string;
  fromValue: string | null;
  toValue: string | null;
  note: string | null;
  visibility: "interno" | "publico";
  actorRole: "cliente" | "suporte" | "sistema";
  createdAt: string;
};

export type FeedbackDetail = FeedbackSummary & {
  description: string;
  resolution: string | null;
  events: FeedbackEvent[];
};

export type AdminFeedbackSummary = FeedbackSummary & {
  priority: FeedbackPriority;
  assigned: boolean;
  mine: boolean;
  sdReference: string | null;
};

export type AdminFeedbackDetail = AdminFeedbackSummary & {
  description: string;
  resolution: string | null;
  contactName: string;
  contactEmail: string;
  contactPhone: string | null;
  company: string | null;
  consentContact: boolean;
  version: number;
  events: FeedbackEvent[];
};

export type AdminCampaign = {
  id: string;
  title: string;
  body: string | null;
  ctaLabel: string | null;
  linkUrl: string | null;
  mediaKey: string | null;
  position: CampaignPosition;
  product: WebProduct | null;
  market: CampaignMarket;
  startsAt: string;
  endsAt: string;
  priority: number;
  active: boolean;
  sponsorKind: "propria" | "parceiro";
  sponsorLabel: string | null;
  live: boolean;
  version: number;
};

export type AdminMedia = MediaItem & { status: MediaStatus; sort: number; version: number };

export type AdminFaqEntry = {
  id: string;
  key: string;
  area: string;
  category: string;
  questionAo: string;
  questionBr: string | null;
  answerAo: string | null;
  answerBr: string | null;
  availability: string;
  status: "rascunho" | "publicada" | "arquivada";
  source: string;
  owner: string;
  reviewedAt: string;
  sort: number;
  version: number;
};

export type FaqVotes = { key: string; useful: number; notUseful: number };

export type WebMetrics = {
  reviews: { pending: number; published: number; rejected: number; average: number | null };
  feedback: {
    open: number;
    resolved: number;
    complaints: number;
    suggestions: number;
    praise: number;
    information: number;
  };
  campaigns: { live: number; total: number };
  media: { published: number; restricted: number; total: number };
  faq: { entries: number; published: number; useful: number; notUseful: number };
};

/** Indicadores anónimos agregados por campanha (C9-W). */
export type CampaignStats = { id: string; title: string; impressions: number; clicks: number };

/** Estado do pedido do Service Desk associado (leitura, segundo a visibilidade do SD). */
export type SdLink = { reference: string | null; visible: boolean; status: string | null };
