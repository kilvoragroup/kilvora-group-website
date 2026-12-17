import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner, ptCountryLabels } from "@/content/partner";
import { portalAuth } from "@/content/portal-auth";
import { PT_COUNTRIES } from "@/domain/portal/partner";
import { listMyProspects } from "@/services/portal/partner";

import { ActionForm } from "../../cliente/_components/action-form";
import { Loading } from "../../cliente/_components/auth-shell";
import { t } from "../../cliente/_lib/text";
import { registerProspectAction } from "../actions";
import { InactiveNotice, PartnerShell, card, label, when } from "../_components/partner-parts";
import { partnerPaths } from "../_lib/paths";
import { requirePartnerSession } from "../_lib/partner-gate";

export const metadata: Metadata = { title: t(partner.portfolio.title) };

/**
 * Carteira (PP03): prospectos do próprio parceiro activo. O registo é deduplicado na base por
 * país + nome normalizado ou NIF/CNPJ; um duplicado de outra carteira gera conflito sem revelar o
 * detentor. Parceiro inactivo → aviso neutro (a base responde PT404).
 */
export default function PortfolioPage() {
  const p = partner.portfolio;
  return (
    <PartnerShell title={t(p.title)} intro={t(p.intro)}>
      <Suspense fallback={<Loading />}>
        <Portfolio />
      </Suspense>
    </PartnerShell>
  );
}

async function Portfolio() {
  if (!isPortalEnabled()) notFound();
  await requirePartnerSession();
  const result = await listMyProspects();
  const p = partner.portfolio;
  const c = partner.common;
  if (!result.ok) return <FormMessage tone="error" message={t(result.error.message)} />;
  if (result.value === null) return <InactiveNotice />;
  const prospects = result.value;
  return (
    <div className="grid max-w-5xl gap-8">
      <section aria-labelledby="pt-registar" className={card}>
        <h2 id="pt-registar" className="text-lg font-semibold">
          {t(p.registerTitle)}
        </h2>
        <ActionForm
          id="pt-prospecto"
          action={registerProspectAction}
          submit={t(p.register)}
          sending={t(portalAuth.common.sending)}
          fields={[
            {
              kind: "text",
              name: "companyName",
              label: t(p.companyName),
              maxLength: 160,
              required: true,
            },
            {
              kind: "select",
              name: "country",
              label: t(c.country),
              options: PT_COUNTRIES.map((code) => ({
                value: code,
                label: t(ptCountryLabels[code]),
              })),
            },
            { kind: "text", name: "taxId", label: t(p.taxId), maxLength: 30 },
          ]}
        />
      </section>

      <section aria-labelledby="pt-carteira" className={card}>
        <h2 id="pt-carteira" className="text-lg font-semibold">
          {t(p.title)}
        </h2>
        {prospects.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(p.empty)}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" data-testid="pt-carteira-lista">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.company)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.country)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.taxId)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(p.openOpportunities)}
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    {t(c.created)}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {prospects.map((prospect) => (
                  <tr key={prospect.id}>
                    <td className="py-2 pr-4 font-semibold">{prospect.companyName}</td>
                    <td className="py-2 pr-4">{label(ptCountryLabels, prospect.country)}</td>
                    <td className="py-2 pr-4 font-mono">{prospect.taxId ?? "—"}</td>
                    <td className="py-2 pr-4">{prospect.openOpportunities}</td>
                    <td className="text-muted-foreground py-2">{when(prospect.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {prospects.length > 0 && (
          <Link
            href={partnerPaths.opportunities}
            className="text-primary text-sm font-semibold underline-offset-4 hover:underline"
          >
            {t(p.newOpportunity)}
          </Link>
        )}
      </section>
    </div>
  );
}
