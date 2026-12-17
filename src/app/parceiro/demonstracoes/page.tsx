import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner } from "@/content/partner";
import { partnerB05, pbDemoStatusLabels, pbProductLabels } from "@/content/partner-b05";
import { portalAuth } from "@/content/portal-auth";
import { PT_OPEN_STAGES } from "@/domain/portal/partner";
import { PB_PRODUCTS } from "@/domain/portal/partner-b05";
import { listMyOpportunities } from "@/services/portal/partner";
import { listMyDemos } from "@/services/portal/partner-b05";

import { ActionForm } from "../../cliente/_components/action-form";
import { Loading } from "../../cliente/_components/auth-shell";
import { t } from "../../cliente/_lib/text";
import { cancelDemoAction, requestDemoAction } from "../actions";
import { InactiveNotice, PartnerShell, card, label, when } from "../_components/partner-parts";
import { requirePartnerSession } from "../_lib/partner-gate";

export const metadata: Metadata = { title: t(partnerB05.demos.title) };

/**
 * PP07: pedidos de demonstração próprios; a KILVORA agenda-os só em ambientes SINTÉTICOS
 * autorizados (a ligação do ambiente aparece apenas com a demonstração agendada).
 */
export default function PartnerDemosPage() {
  const d = partnerB05.demos;
  return (
    <PartnerShell title={t(d.title)} intro={t(d.intro)}>
      <Suspense fallback={<Loading />}>
        <Demos />
      </Suspense>
    </PartnerShell>
  );
}

async function Demos() {
  if (!isPortalEnabled()) notFound();
  await requirePartnerSession();
  const [demos, opportunities] = await Promise.all([listMyDemos(), listMyOpportunities()]);
  if (!demos.ok) return <FormMessage tone="error" message={t(demos.error.message)} />;
  if (demos.value === null) return <InactiveNotice />;
  const d = partnerB05.demos;
  const sending = t(portalAuth.common.sending);
  const open = (opportunities.ok ? (opportunities.value ?? []) : []).filter((o) =>
    (PT_OPEN_STAGES as readonly string[]).includes(o.stage),
  );

  return (
    <div className="grid max-w-5xl gap-8">
      <section aria-labelledby="pb-demo-novo" className={card}>
        <h2 id="pb-demo-novo" className="text-lg font-semibold">
          {t(d.newTitle)}
        </h2>
        <ActionForm
          id="pb-demo-pedido"
          action={requestDemoAction}
          submit={t(d.submit)}
          sending={sending}
          fields={[
            {
              kind: "select",
              name: "product",
              label: t(d.product),
              options: PB_PRODUCTS.map((code) => ({
                value: code,
                label: t(pbProductLabels[code]),
              })),
            },
            {
              kind: "select",
              name: "opportunityId",
              label: t(d.opportunity),
              options: [
                { value: "", label: t(d.noOpportunity) },
                ...open.map((o) => ({ value: o.id, label: `${o.reference} · ${o.title}` })),
              ],
            },
            {
              kind: "datetime-local",
              name: "preferredAt",
              label: t(d.preferredAt),
              required: true,
            },
            { kind: "textarea", name: "notes", label: t(d.notes), maxLength: 500 },
          ]}
        />
      </section>

      {demos.value.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t(partner.common.none)}</p>
      ) : (
        <ul className="grid gap-4" data-testid="pb-demos">
          {demos.value.map((demo) => (
            <li key={demo.id} className={card}>
              <p className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{label(pbProductLabels, demo.product)}</span>
                <span className="text-sm" data-testid="pb-demo-estado">
                  {t(pbDemoStatusLabels[demo.status])}
                </span>
              </p>
              <p className="text-muted-foreground text-sm">
                {when(demo.preferredAt)}
                {demo.opportunityReference ? ` · ${demo.opportunityReference}` : ""}
                {demo.reason ? ` · ${demo.reason}` : ""}
              </p>
              {demo.scheduledAt && (
                <p className="text-sm">
                  {t(d.scheduledAt)}: {when(demo.scheduledAt)}
                </p>
              )}
              {demo.environment && (
                <p className="text-sm" data-testid="pb-demo-ambiente">
                  {t(d.environment)}:{" "}
                  <a
                    href={demo.environment.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="text-primary font-semibold underline-offset-4 hover:underline"
                  >
                    {demo.environment.name}
                  </a>
                </p>
              )}
              {(demo.status === "pedido" || demo.status === "agendado") && (
                <ActionForm
                  id={`pb-demo-cancelar-${demo.id}`}
                  action={cancelDemoAction}
                  hidden={{ id: demo.id, version: String(demo.version) }}
                  submit={t(d.cancel)}
                  sending={sending}
                  variant="outline"
                  fields={[
                    {
                      kind: "text",
                      name: "reason",
                      label: t(partner.common.reason),
                      hint: t(partnerB05.common.reasonHint),
                      maxLength: 500,
                      required: true,
                    },
                  ]}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
