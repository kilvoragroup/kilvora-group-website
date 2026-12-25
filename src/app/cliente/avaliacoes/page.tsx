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
import { WEB_PRODUCTS } from "@/domain/web/premium";
import { requireClient } from "@/lib/portal/dal";
import { listMyReviews } from "@/services/web/premium";

import { ActionForm } from "../_components/action-form";
import { Loading } from "../_components/auth-shell";
import { PortalShell } from "../_components/portal-shell";
import { portalPaths } from "../_lib/paths";
import { t } from "../_lib/text";
import { submitReviewAction } from "../web-actions";

export const metadata: Metadata = { title: t(webPremium.clientReviews.title) };

/** Avaliações do cliente (DP-WEB): envio com consentimento explícito; publicação só após moderação. */
export default function ClientReviewsPage() {
  const s = webPremium.clientReviews;
  return (
    <PortalShell title={t(s.title)} intro={t(s.intro)}>
      <Suspense fallback={<Loading />}>
        <Reviews />
      </Suspense>
    </PortalShell>
  );
}

async function Reviews() {
  if (!isPortalEnabled()) notFound();
  await requireClient(portalPaths.reviews);
  const s = webPremium.clientReviews;
  const mine = await listMyReviews();
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section aria-labelledby="av-nova" className="border-border rounded-xl border p-6">
        <h2 id="av-nova" className="text-title mb-4 font-semibold">
          {t(s.newTitle)}
        </h2>
        <ActionForm
          id="web-review"
          action={submitReviewAction}
          submit={s.submit}
          sending={t(portalAuth.common.sending)}
          fields={[
            {
              kind: "select",
              name: "product",
              label: t(s.product),
              options: WEB_PRODUCTS.map((p) => ({ value: p, label: productLabels[p] })),
            },
            {
              kind: "select",
              name: "rating",
              label: t(s.rating),
              defaultValue: "5",
              options: [5, 4, 3, 2, 1].map((n) => ({
                value: String(n),
                label: "★".repeat(n) + ` (${n}/5)`,
              })),
            },
            {
              kind: "textarea",
              name: "comment",
              label: t(s.comment),
              hint: s.commentHint,
              maxLength: 1500,
              required: true,
            },
            {
              kind: "text",
              name: "displayName",
              label: s.displayName,
              hint: t(s.displayNameHint),
              maxLength: 80,
              required: true,
            },
            { kind: "text", name: "company", label: t(s.company), maxLength: 120 },
            { kind: "checkbox", name: "consent", label: t(s.consent), hint: t(s.consentHint) },
          ]}
        />
      </section>
      <section aria-labelledby="av-lista">
        <h2 id="av-lista" className="text-title mb-4 font-semibold">
          {t(s.listTitle)}
        </h2>
        {!mine.ok ? (
          <FormMessage tone="error" message={t(mine.error.message)} />
        ) : mine.value.length === 0 ? (
          <p className="text-muted-foreground">{t(s.empty)}</p>
        ) : (
          <ul className="grid gap-4" data-testid="my-reviews">
            {mine.value.map((r) => (
              <li key={r.id} className="border-border rounded-xl border p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{productLabels[r.product]}</span>
                  <span className="border-border rounded-full border px-2 text-xs">
                    {t(reviewStatusLabels[r.status])}
                  </span>
                </div>
                <Stars
                  value={r.rating}
                  label={webPremium.reviews.stars(r.rating)}
                  className="mt-2"
                />
                <p className="mt-2 text-sm">{r.comment}</p>
                <p className="text-muted-foreground mt-2 text-xs">
                  {formatDateTime(r.createdAt, site.locale)} ·{" "}
                  {t(r.consent ? s.consentGiven : s.consentNotGiven)}
                </p>
                {r.response && (
                  <p className="border-gold mt-3 border-l-2 pl-3 text-sm">
                    <span className="font-semibold">{webPremium.reviews.response}: </span>
                    {r.response}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
