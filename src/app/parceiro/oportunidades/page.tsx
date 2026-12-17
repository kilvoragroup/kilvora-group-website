import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { sdProductLabels } from "@/content/support";
import { partner } from "@/content/partner";
import { portalAuth } from "@/content/portal-auth";
import { PT_PRODUCTS } from "@/domain/portal/partner";
import { listMyOpportunities, listMyProspects } from "@/services/portal/partner";

import { ActionForm } from "../../cliente/_components/action-form";
import { Loading } from "../../cliente/_components/auth-shell";
import { t } from "../../cliente/_lib/text";
import { createOpportunityAction } from "../actions";
import {
  InactiveNotice,
  PartnerShell,
  StageBadge,
  card,
  label,
  money,
  when,
} from "../_components/partner-parts";
import { opportunityPath } from "../_lib/paths";
import { requirePartnerSession } from "../_lib/partner-gate";

export const metadata: Metadata = { title: t(partner.opportunities.title) };

/**
 * Oportunidades (PP03): só na carteira própria e com NDA vigente (a base decide). Uma oportunidade
 * aberta por prospecto e produto; moeda derivada do país do prospecto.
 */
export default function OpportunitiesPage() {
  const o = partner.opportunities;
  return (
    <PartnerShell title={t(o.title)} intro={t(o.intro)}>
      <Suspense fallback={<Loading />}>
        <Opportunities />
      </Suspense>
    </PartnerShell>
  );
}

async function Opportunities() {
  if (!isPortalEnabled()) notFound();
  await requirePartnerSession();
  const [opportunities, prospects] = await Promise.all([listMyOpportunities(), listMyProspects()]);
  const o = partner.opportunities;
  const c = partner.common;
  if (!opportunities.ok)
    return <FormMessage tone="error" message={t(opportunities.error.message)} />;
  if (!prospects.ok) return <FormMessage tone="error" message={t(prospects.error.message)} />;
  if (opportunities.value === null || prospects.value === null) return <InactiveNotice />;

  return (
    <div className="grid max-w-5xl gap-8">
      <section aria-labelledby="pt-criar-oportunidade" className={card}>
        <h2 id="pt-criar-oportunidade" className="text-lg font-semibold">
          {t(o.createTitle)}
        </h2>
        {prospects.value.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(o.noProspects)}</p>
        ) : (
          <ActionForm
            id="pt-oportunidade"
            action={createOpportunityAction}
            submit={t(o.create)}
            sending={t(portalAuth.common.sending)}
            fields={[
              {
                kind: "select",
                name: "prospectId",
                label: t(o.prospect),
                options: prospects.value.map((p) => ({ value: p.id, label: p.companyName })),
              },
              {
                kind: "select",
                name: "product",
                label: t(c.product),
                options: PT_PRODUCTS.map((p) => ({ value: p, label: t(sdProductLabels[p]) })),
              },
              {
                kind: "text",
                name: "title",
                label: t(o.titleLabel),
                maxLength: 160,
                required: true,
              },
              {
                kind: "text",
                name: "estimatedValue",
                label: t(o.valueLabel),
                hint: t(o.valueHint),
                maxLength: 20,
              },
            ]}
          />
        )}
      </section>

      <section aria-labelledby="pt-lista-oportunidades" className={card}>
        <h2 id="pt-lista-oportunidades" className="text-lg font-semibold">
          {t(o.title)}
        </h2>
        {opportunities.value.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(o.empty)}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" data-testid="pt-oportunidades-lista">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.reference)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.title)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.product)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.value)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.stage)}
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    {t(c.updated)}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {opportunities.value.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 pr-4">
                      <Link
                        href={opportunityPath(item.id)}
                        className="text-primary font-mono underline-offset-4 hover:underline"
                      >
                        {item.reference}
                      </Link>
                    </td>
                    <td className="py-2 pr-4">
                      {item.title}
                      <span className="text-muted-foreground block text-xs">
                        {item.companyName ?? "—"}
                      </span>
                    </td>
                    <td className="py-2 pr-4">{label(sdProductLabels, item.product)}</td>
                    <td className="py-2 pr-4">{money(item.estimatedValue, item.currency)}</td>
                    <td className="py-2 pr-4">
                      <StageBadge stage={item.stage} />
                    </td>
                    <td className="text-muted-foreground py-2">{when(item.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
