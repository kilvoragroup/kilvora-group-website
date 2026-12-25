import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { Stars } from "@/components/stars";
import { isPortalEnabled } from "@/config/portal";
import { site } from "@/config/site";
import { portalAuth } from "@/content/portal-auth";
import { productLabels, reviewStatusLabels, webPremium } from "@/content/web-premium";
import { formatDateTime } from "@/domain/portal/tickets";
import { REVIEW_STATUSES, type ReviewStatus } from "@/domain/web/premium";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { adminReviews } from "@/services/web/premium";

import { ActionForm } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { firstParam, type SearchParams, t } from "../../../cliente/_lib/text";
import { ConsoleShell } from "../../_components/console-shell";
import { webAdminPaths } from "../../_lib/paths";
import { moderateReviewAction } from "../../web-actions";
import { ContentNav, card, opt } from "../_components/parts";

export const metadata: Metadata = { title: t(webPremium.admin.sections.reviews) };

/** Moderação de avaliações: publicar (só com autorização), rejeitar, arquivar ou responder. */
export default function ReviewsAdminPage({ searchParams }: { searchParams: SearchParams }) {
  const a = webPremium.admin;
  return (
    <ConsoleShell title={t(a.sections.reviews)} intro={t(a.hubIntro)}>
      <Suspense fallback={<Loading />}>
        <Reviews searchParams={searchParams} />
      </Suspense>
    </ConsoleShell>
  );
}

async function Reviews({ searchParams }: { searchParams: SearchParams }) {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const raw = firstParam((await searchParams).estado) ?? "pendente";
  const status = (REVIEW_STATUSES as readonly string[]).includes(raw)
    ? (raw as ReviewStatus)
    : null;
  const result = await adminReviews(status);
  if (!result.ok) {
    if (result.error.kind === "not_found") notFound();
    return <FormMessage tone="error" message={t(result.error.message)} />;
  }
  const a = webPremium.admin;
  return (
    <div className="grid max-w-5xl gap-6">
      <ContentNav current="reviews" />
      <nav aria-label={a.filter} className="flex flex-wrap gap-2 text-sm">
        {[...REVIEW_STATUSES, "todas"].map((s) => (
          <a
            key={s}
            href={`${webAdminPaths.reviews}?estado=${s}`}
            aria-current={(status ?? "todas") === s ? "page" : undefined}
            className="text-primary aria-[current=page]:font-semibold aria-[current=page]:underline"
          >
            {s === "todas" ? a.all : t(reviewStatusLabels[s as ReviewStatus])}
          </a>
        ))}
      </nav>
      {result.value.length === 0 ? (
        <p className="text-muted-foreground">{t(a.empty)}</p>
      ) : (
        <ul className="grid gap-4" data-testid="admin-reviews">
          {result.value.map((r) => (
            <li key={r.id} className={card}>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <Stars value={r.rating} label={`${r.rating}/5`} />
                <span className="font-semibold">{productLabels[r.product]}</span>
                <span className="text-muted-foreground">
                  {formatDateTime(r.createdAt, site.locale)} · {t(reviewStatusLabels[r.status])}
                </span>
              </div>
              <p className="text-sm whitespace-pre-line">{r.comment}</p>
              <p className="text-muted-foreground text-xs">
                {r.displayName}
                {r.company ? ` · ${r.company}` : ""}
                {!r.consent && ` · ${t(a.noConsent)}`}
                {r.duplicates > 0 && ` · ${a.duplicates(r.duplicates)}`}
              </p>
              {r.response && <p className="border-gold border-l-2 pl-3 text-sm">{r.response}</p>}
              {r.moderationReason && (
                <p className="text-muted-foreground text-xs">{r.moderationReason}</p>
              )}
              <ActionForm
                id={`mod-${r.id}`}
                action={moderateReviewAction}
                submit={t(a.moderate)}
                sending={t(portalAuth.common.sending)}
                hidden={{ id: r.id, version: String(r.version) }}
                fields={[
                  {
                    kind: "select",
                    name: "action",
                    label: t(a.moderate),
                    options: (["publicar", "rejeitar", "arquivar", "responder"] as const)
                      .filter((x) => x !== "publicar" || r.consent)
                      .map((x) => opt(x, a.actions[x])),
                  },
                  {
                    kind: "textarea",
                    name: "text",
                    label: t(a.moderationText),
                    hint: t(a.moderationHint),
                    maxLength: 1000,
                    rows: 2,
                  },
                ]}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
