import type { Metadata } from "next";
import Link from "next/link";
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
import { FEEDBACK_KINDS, FEEDBACK_PRODUCTS } from "@/domain/web/premium";
import { requireClient } from "@/lib/portal/dal";
import { listMyFeedback } from "@/services/web/premium";

import { ActionForm } from "../_components/action-form";
import { Loading } from "../_components/auth-shell";
import { PortalShell } from "../_components/portal-shell";
import { portalPaths, relationshipPath } from "../_lib/paths";
import { t } from "../_lib/text";
import { submitFeedbackAction } from "../web-actions";

export const metadata: Metadata = { title: webPremium.relationship.clientTitle };

/** Relacionamento no MY KILVORA: registo com protocolo único e acompanhamento (privado). */
export default function ClientRelationshipPage() {
  const r = webPremium.relationship;
  return (
    <PortalShell title={r.clientTitle} intro={t(r.clientIntro)}>
      <Suspense fallback={<Loading />}>
        <Relationship />
      </Suspense>
    </PortalShell>
  );
}

async function Relationship() {
  if (!isPortalEnabled()) notFound();
  await requireClient(portalPaths.relationship);
  const r = webPremium.relationship;
  const mine = await listMyFeedback();
  return (
    <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
      <section aria-labelledby="rl-novo" className="border-border rounded-xl border p-6">
        <h2 id="rl-novo" className="text-title mb-2 font-semibold">
          {r.newTitle}
        </h2>
        <p className="text-muted-foreground mb-4 text-sm">
          {t(r.emailNote)} {t(r.attachments)}
        </p>
        <ActionForm
          id="web-feedback"
          action={submitFeedbackAction}
          submit={r.submit}
          sending={t(portalAuth.common.sending)}
          fields={[
            {
              kind: "select",
              name: "kind",
              label: r.kind,
              options: FEEDBACK_KINDS.map((k) => ({ value: k, label: t(feedbackKindLabels[k]) })),
            },
            {
              kind: "select",
              name: "product",
              label: t(r.product),
              options: FEEDBACK_PRODUCTS.map((p) => ({
                value: p,
                label: feedbackProductLabels[p],
              })),
            },
            { kind: "text", name: "subject", label: r.subject, maxLength: 150, required: true },
            {
              kind: "textarea",
              name: "description",
              label: t(r.description),
              hint: t(r.descriptionHint),
              maxLength: 4000,
              required: true,
              rows: 6,
            },
            {
              kind: "text",
              name: "contactName",
              label: r.contactName,
              maxLength: 120,
              required: true,
              autoComplete: "name",
            },
            {
              kind: "text",
              name: "company",
              label: t(r.company),
              maxLength: 160,
              autoComplete: "organization",
            },
            { kind: "text", name: "phone", label: r.phone, maxLength: 20, autoComplete: "tel" },
            {
              kind: "checkbox",
              name: "consentPrivacy",
              label: t(r.consentPrivacy),
              required: true,
            },
            { kind: "checkbox", name: "consentContact", label: t(r.consentContact) },
          ]}
        />
      </section>
      <section aria-labelledby="rl-lista">
        <h2 id="rl-lista" className="text-title mb-4 font-semibold">
          {r.listTitle}
        </h2>
        {!mine.ok ? (
          <FormMessage tone="error" message={t(mine.error.message)} />
        ) : mine.value.length === 0 ? (
          <p className="text-muted-foreground">{t(r.empty)}</p>
        ) : (
          <ul className="grid gap-3" data-testid="my-feedback">
            {mine.value.map((f) => (
              <li key={f.id}>
                <Link
                  href={relationshipPath(f.id)}
                  className="border-border hover:border-gold focus-visible:ring-ring block rounded-xl border p-4 focus-visible:ring-2 focus-visible:outline-none"
                >
                  <span className="flex flex-wrap justify-between gap-2 text-xs">
                    <span className="font-mono">{f.protocol}</span>
                    <span className="border-border rounded-full border px-2">
                      {t(feedbackStatusLabels[f.status])}
                    </span>
                  </span>
                  <span className="mt-1 block font-semibold">{f.subject}</span>
                  <span className="text-muted-foreground text-xs">
                    {t(feedbackKindLabels[f.kind])} · {feedbackProductLabels[f.product]} ·{" "}
                    {formatDateTime(f.createdAt, site.locale)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
