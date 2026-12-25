import "server-only";

import type {
  CampaignData,
  FaqData,
  FeedbackInput,
  FeedbackUpdate,
  MediaData,
  ModerationInput,
  ReviewInput,
  ReviewStatus,
  FeedbackStatus,
  WebProduct,
} from "@/domain/web/premium";
import type { Json } from "@/lib/supabase/database.types";
import type { Outcome } from "@/services/portal/client-portal";
import { UNAVAILABLE, fail, nullableArg, ok, openClient } from "@/services/portal/outcome";

import {
  rec,
  toAdminCampaigns,
  toCampaignStats,
  toSdLink,
  toAdminFaq,
  toAdminFeedbackDetail,
  toAdminFeedbackList,
  toAdminMedia,
  toAdminReviews,
  toCampaigns,
  toFeedbackDetail,
  toFeedbackList,
  toMediaList,
  toMetrics,
  toMyReviews,
  toReviewSummary,
} from "./mappers";
import type {
  AdminCampaign,
  AdminFaqEntry,
  AdminFeedbackDetail,
  AdminFeedbackSummary,
  AdminMedia,
  AdminReview,
  CampaignStats,
  SdLink,
  FaqVotes,
  FeedbackDetail,
  FeedbackSummary,
  MediaItem,
  MyReview,
  PublicCampaign,
  ReviewSummary,
  WebMetrics,
} from "./types";

/**
 * Casos de uso autenticados WEB-PREMIUM-02 (M10). Sessão do utilizador (chave publishable);
 * a autorização é sempre da base: cliente (`require_client`), comercial (admin/commercial_admin
 * aal2) ou suporte (agentes sd ou admin, aal2). Sem papel → PT404 neutro. Devolvem `Outcome`; nunca lançam
 * por erros esperados. Sucesso só depois da resposta da base.
 */

type Rpc = (
  fn: string,
  args?: Record<string, unknown>,
) => Promise<{ data: unknown; error: unknown }>;

async function rpc<T>(
  fn: string,
  args: Record<string, unknown>,
  map: (data: unknown) => T | null,
): Promise<Outcome<T>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await (client.rpc as unknown as Rpc)(fn, args);
  if (error) return fail(error);
  const value = map(data);
  return value === null ? fail(null) : ok(value);
}

const always =
  <T>(f: (d: unknown) => T) =>
  (d: unknown): T =>
    f(d);
const saved = (d: unknown): { id: string; version: number } | null => {
  const r = rec(d);
  return r && typeof r.id === "string" ? { id: r.id, version: Number(r.version ?? 1) } : null;
};

// ---------------------------------------------------------------------------------------------
// Cliente (MY KILVORA)
// ---------------------------------------------------------------------------------------------

export const submitReview = (input: ReviewInput) =>
  rpc(
    "web_submit_review",
    {
      p_product: input.product,
      p_rating: input.rating,
      p_comment: input.comment,
      p_display_name: input.displayName,
      p_company: nullableArg(input.company),
      p_consent: input.consent,
    },
    saved,
  );

export const listMyReviews = (): Promise<Outcome<MyReview[]>> =>
  rpc("web_my_reviews", {}, always(toMyReviews));

export const submitFeedback = (input: FeedbackInput, accountId: string | null) =>
  rpc(
    "web_submit_feedback",
    {
      p_kind: input.kind,
      p_product: input.product,
      p_subject: input.subject,
      p_description: input.description,
      p_contact_name: input.contactName,
      p_company: nullableArg(input.company),
      p_phone: nullableArg(input.phone),
      p_account_id: nullableArg(accountId),
      p_consent_privacy: input.consentPrivacy,
      p_consent_contact: input.consentContact,
    },
    (d) => {
      const r = rec(d);
      return r && typeof r.id === "string" && typeof r.protocol === "string"
        ? { id: r.id, protocol: r.protocol }
        : null;
    },
  );

export const listMyFeedback = (): Promise<Outcome<FeedbackSummary[]>> =>
  rpc("web_my_feedback", {}, always(toFeedbackList));

export const getMyFeedback = (id: string): Promise<Outcome<FeedbackDetail>> =>
  rpc("web_my_feedback_detail", { p_id: id }, toFeedbackDetail);

export const replyFeedback = (id: string, message: string) =>
  rpc("web_feedback_reply", { p_id: id, p_message: message }, (d) => (rec(d) ? true : null));

export const listClientMedia = (product: WebProduct | null): Promise<Outcome<MediaItem[]>> =>
  rpc("web_client_media", { p_product: nullableArg(product) }, always(toMediaList));

export const voteFaq = (key: string, useful: boolean) =>
  rpc("web_faq_vote", { p_key: key, p_useful: useful }, (d) => (rec(d) ? true : null));

// ---------------------------------------------------------------------------------------------
// Consola — conteúdos comerciais
// ---------------------------------------------------------------------------------------------

export const adminReviews = (status: ReviewStatus | null): Promise<Outcome<AdminReview[]>> =>
  rpc("web_admin_reviews", status ? { p_status: status } : {}, always(toAdminReviews));

export const moderateReview = (input: ModerationInput) =>
  rpc(
    "web_admin_moderate_review",
    {
      p_id: input.id,
      p_action: input.action,
      p_text: nullableArg(input.text),
      p_expected_version: input.version,
    },
    (d) => (rec(d) ? true : null),
  );

export const adminCampaigns = (): Promise<Outcome<AdminCampaign[]>> =>
  rpc("web_admin_campaigns", {}, always(toAdminCampaigns));

export const saveCampaign = (id: string | null, data: CampaignData, version: number | null) =>
  rpc(
    "web_admin_save_campaign",
    {
      p_id: nullableArg(id),
      p_data: data as unknown as Json,
      p_expected_version: nullableArg(version),
    },
    saved,
  );

export const adminMedia = (): Promise<Outcome<AdminMedia[]>> =>
  rpc("web_admin_media", {}, always(toAdminMedia));

export const saveMedia = (id: string | null, data: MediaData, version: number | null) =>
  rpc(
    "web_admin_save_media",
    {
      p_id: nullableArg(id),
      p_data: data as unknown as Json,
      p_expected_version: nullableArg(version),
    },
    saved,
  );

export const adminFaq = (): Promise<Outcome<{ entries: AdminFaqEntry[]; votes: FaqVotes[] }>> =>
  rpc("web_admin_faq", {}, always(toAdminFaq));

export const saveFaq = (id: string | null, data: FaqData, version: number | null) =>
  rpc(
    "web_admin_save_faq",
    {
      p_id: nullableArg(id),
      p_data: data as unknown as Json,
      p_expected_version: nullableArg(version),
    },
    saved,
  );

/** Indicadores anónimos agregados por campanha (C9-W), últimos `days` dias. */
export const campaignStats = (days: number): Promise<Outcome<CampaignStats[]>> =>
  rpc("web_admin_campaign_stats", { p_days: days }, always(toCampaignStats));

/** Estado do pedido SD associado (autor ou suporte; visibilidade decidida pelo SD). */
export const feedbackSdLink = (id: string): Promise<Outcome<SdLink>> =>
  rpc("web_feedback_sd_link", { p_id: id }, toSdLink);

export const webMetrics = (): Promise<Outcome<WebMetrics>> =>
  rpc("web_admin_metrics", {}, toMetrics);

/** Pré-visualização: o que está efectivamente publicado/em exibição (leituras `web_public_*`). */
export const previewReviews = (): Promise<Outcome<ReviewSummary>> =>
  rpc("web_public_reviews", { p_product: "todos" }, always(toReviewSummary));

export const previewCampaigns = (
  position: string,
  product: string | null,
): Promise<Outcome<PublicCampaign[]>> =>
  rpc(
    "web_public_campaigns",
    { p_position: position, p_product: nullableArg(product), p_market: "todos" },
    always(toCampaigns),
  );

// ---------------------------------------------------------------------------------------------
// Consola — relacionamento (suporte)
// ---------------------------------------------------------------------------------------------

export const adminFeedback = (
  status: FeedbackStatus | null,
): Promise<Outcome<AdminFeedbackSummary[]>> =>
  rpc("web_admin_feedback", status ? { p_status: status } : {}, always(toAdminFeedbackList));

export const adminFeedbackDetail = (id: string): Promise<Outcome<AdminFeedbackDetail>> =>
  rpc("web_admin_feedback_detail", { p_id: id }, toAdminFeedbackDetail);

export const updateFeedback = (input: FeedbackUpdate) =>
  rpc(
    "web_admin_update_feedback",
    {
      p_id: input.id,
      p_status: nullableArg(input.status),
      p_priority: nullableArg(input.priority),
      p_assign_self: input.assignSelf,
      p_sd_reference: nullableArg(input.sdReference),
      p_note: nullableArg(input.note),
      p_note_public: input.notePublic,
      p_resolution: nullableArg(input.resolution),
      p_expected_version: input.version,
    },
    (d) => (rec(d) ? true : null),
  );
