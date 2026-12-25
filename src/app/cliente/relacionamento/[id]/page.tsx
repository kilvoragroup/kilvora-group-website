import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { site } from "@/config/site";
import { portalAuth } from "@/content/portal-auth";
import {
  feedbackKindLabels,
  feedbackProductLabels,
  feedbackStatusLabels,
  webPremium,
} from "@/content/web-premium";
import { formatDateTime } from "@/domain/portal/tickets";
import { FEEDBACK_STATUSES, type FeedbackStatus } from "@/domain/web/premium";
import { requireClient } from "@/lib/portal/dal";
import { sdStatusLabels } from "@/content/support";
import { feedbackSdLink, getMyFeedback } from "@/services/web/premium";

import { ActionForm } from "../../_components/action-form";
import { Loading } from "../../_components/auth-shell";
import { PortalShell } from "../../_components/portal-shell";
import { relationshipPath } from "../../_lib/paths";
import { type SearchParams, firstParam, t } from "../../_lib/text";
import { replyFeedbackAction } from "../../web-actions";

export const metadata: Metadata = { title: webPremium.relationship.clientTitle };

/** Rota dinâmica sem `generateStaticParams` (ver `instant.md`). */
export const instant = false;

type Params = Promise<{ id: string }>;

/** Detalhe de um registo próprio: estado, histórico público, resolução e mensagens. */
export default function FeedbackDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <PortalShell title={webPremium.relationship.clientTitle}>
      <Suspense fallback={<Loading />}>
        <Detail params={params} searchParams={searchParams} />
      </Suspense>
    </PortalShell>
  );
}

async function Detail({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  if (!isPortalEnabled()) notFound();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  await requireClient(relationshipPath(id));
  const [result, link] = await Promise.all([getMyFeedback(id), feedbackSdLink(id)]);
  if (!result.ok) {
    if (result.error.kind === "not_found") notFound();
    return <FormMessage tone="error" message={t(result.error.message)} />;
  }
  const f = result.value;
  const r = webPremium.relationship;
  const created = firstParam((await searchParams).protocolo);
  const statusLabel = (v: string | null) =>
    v && (FEEDBACK_STATUSES as readonly string[]).includes(v)
      ? t(feedbackStatusLabels[v as FeedbackStatus])
      : null;

  return (
    <div className="grid max-w-3xl gap-6">
      {created === f.protocol && <FormMessage tone="success" message={r.created(f.protocol)} />}
      <section className="border-border rounded-xl border p-6" data-testid="feedback-detail">
        <p className="text-muted-foreground text-xs">
          {r.protocol}: <span className="text-foreground font-mono">{f.protocol}</span> ·{" "}
          {t(feedbackKindLabels[f.kind])} · {feedbackProductLabels[f.product]}
        </p>
        <h2 className="text-title mt-2 font-semibold">{f.subject}</h2>
        <p className="mt-1 text-sm">
          {r.status}:{" "}
          <strong data-testid="feedback-status">{t(feedbackStatusLabels[f.status])}</strong>
        </p>
        {link.ok && link.value.reference && link.value.visible && link.value.status && (
          <p className="mt-1 text-sm" data-testid="feedback-sd">
            {t(webPremium.admin.sdStatus)} ({link.value.reference}):{" "}
            <strong>
              {t(
                sdStatusLabels[link.value.status as keyof typeof sdStatusLabels] ??
                  link.value.status,
              )}
            </strong>
          </p>
        )}
        <p className="mt-4 text-sm whitespace-pre-line">{f.description}</p>
        {f.resolution && (
          <div className="border-gold mt-4 border-l-2 pl-3 text-sm">
            <p className="font-semibold">{t(r.resolution)}</p>
            <p>{f.resolution}</p>
          </div>
        )}
      </section>
      <section aria-labelledby="rl-historico">
        <h2 id="rl-historico" className="text-title mb-3 font-semibold">
          {t(r.history)}
        </h2>
        <ol className="border-border grid gap-3 border-l pl-4">
          {f.events.map((e, i) => (
            <li key={i} className="text-sm">
              <p className="text-muted-foreground text-xs">
                {formatDateTime(e.createdAt, site.locale)} ·{" "}
                {e.actorRole === "cliente" ? t(r.you) : r.team}
              </p>
              <p className="font-semibold">
                {t(r.eventLabels[e.kind] ?? e.kind)}
                {statusLabel(e.toValue) && `: ${statusLabel(e.toValue)}`}
              </p>
              {e.note && <p className="whitespace-pre-line">{e.note}</p>}
            </li>
          ))}
        </ol>
      </section>
      {f.status !== "encerrado" && (
        <section className="border-border rounded-xl border p-6">
          <ActionForm
            id="web-feedback-reply"
            action={replyFeedbackAction}
            hidden={{ id: f.id }}
            submit={r.replySubmit}
            sending={t(portalAuth.common.sending)}
            fields={[
              {
                kind: "textarea",
                name: "message",
                label: t(r.reply),
                maxLength: 2000,
                required: true,
              },
            ]}
          />
        </section>
      )}
    </div>
  );
}
