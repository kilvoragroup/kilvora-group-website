import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { buttonClasses } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner, ptCountryLabels, ptPartnerStatusLabels } from "@/content/partner";
import { PT_PARTNER_STATUSES } from "@/domain/portal/partner";
import { isOneOf } from "@/domain/portal/support";
import { cx } from "@/lib/cx";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { listPartners } from "@/services/portal/partner-admin";

import { Loading } from "../../cliente/_components/auth-shell";
import { controlClasses } from "../../cliente/_lib/control-classes";
import { type SearchParams, firstParam, t } from "../../cliente/_lib/text";
import { PartnerStatusBadge, card, label, when } from "../../parceiro/_components/partner-parts";
import { adminPartnerPath, partnerAdminPaths } from "../../parceiro/_lib/paths";
import { ConsoleShell } from "../_components/console-shell";
import { PartnerAdminNav } from "./_parts";

export const metadata: Metadata = { title: t(partner.admin.title) };

/**
 * Gestão comercial de parceiros (KG-G3): lista por estado. Staff com `aal2` na DAL; o papel
 * comercial (`admin` ou `commercial_admin`) é decidido pela base — sem ele, 404 neutro.
 */
export default function PartnersAdminPage({ searchParams }: { searchParams: SearchParams }) {
  const a = partner.admin;
  return (
    <ConsoleShell title={t(a.title)} intro={t(a.intro)}>
      <Suspense fallback={<Loading />}>
        <Partners searchParams={searchParams} />
      </Suspense>
    </ConsoleShell>
  );
}

async function Partners({ searchParams }: { searchParams: SearchParams }) {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const raw = firstParam((await searchParams).estado);
  const status = isOneOf(PT_PARTNER_STATUSES, raw) ? raw : null;
  const result = await listPartners(status);
  const a = partner.admin;
  const c = partner.common;
  if (!result.ok) return <FormMessage tone="error" message={t(result.error.message)} />;
  if (result.value === null) notFound();

  return (
    <div className="grid max-w-6xl gap-6">
      <PartnerAdminNav />
      <form className="flex flex-wrap items-end gap-3" action={partnerAdminPaths.home}>
        <label className="grid gap-1 text-sm font-medium" htmlFor="pt-filtro-estado">
          {t(a.filter)}
          <select
            id="pt-filtro-estado"
            name="estado"
            defaultValue={status ?? ""}
            className={cx(controlClasses(), "h-11")}
          >
            <option value="">{t(a.all)}</option>
            {PT_PARTNER_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(ptPartnerStatusLabels[value])}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={buttonClasses("outline", "sm")}>
          {t(a.apply)}
        </button>
      </form>
      <section aria-labelledby="pt-admin-lista" className={card}>
        <h2 id="pt-admin-lista" className="sr-only">
          {t(a.title)}
        </h2>
        {result.value.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(a.empty)}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" data-testid="pt-admin-parceiros">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(a.partner)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.status)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(a.nda)} / {t(a.contract)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(partner.nav.portfolio)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(a.pendingProposals)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(a.openConflicts)}
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    {t(a.applied)}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {result.value.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2 pr-4">
                      <Link
                        href={adminPartnerPath(row.id)}
                        className="text-primary font-semibold underline-offset-4 hover:underline"
                      >
                        {row.displayName}
                      </Link>
                      <span className="text-muted-foreground block text-xs">
                        {label(ptCountryLabels, row.country)}
                        {row.sector ? ` · ${row.sector}` : ""}
                      </span>
                    </td>
                    <td className="py-2 pr-4">
                      <PartnerStatusBadge status={row.status} />
                    </td>
                    <td className="py-2 pr-4">
                      {t(row.ndaValid ? c.inForce : c.notInForce)} /{" "}
                      {t(row.contractValid ? c.inForce : c.notInForce)}
                    </td>
                    <td className="py-2 pr-4">
                      {row.prospects} · {row.openOpportunities}
                    </td>
                    <td className="py-2 pr-4">{row.pendingProposals}</td>
                    <td className="py-2 pr-4">{row.openConflicts}</td>
                    <td className="text-muted-foreground py-2">{when(row.appliedAt)}</td>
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
