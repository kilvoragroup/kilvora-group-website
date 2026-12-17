import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner } from "@/content/partner";
import { portalAuth } from "@/content/portal-auth";
import { PT_CURRENCIES } from "@/domain/portal/partner";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { listPriceList } from "@/services/portal/partner";
import { listCatalogServices } from "@/services/portal/partner-admin";

import { ActionForm } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import { card } from "../../../parceiro/_components/partner-parts";
import { PriceTable } from "../../../parceiro/_components/price-table";
import { ConsoleShell } from "../../_components/console-shell";
import { publishPriceAction } from "../../partner-actions";
import { PartnerAdminNav } from "../_parts";

export const metadata: Metadata = { title: t(partner.admin.pricesTitle) };

/**
 * Preçário oficial (PP04): versões imutáveis publicadas pelo pessoal comercial. Uma nova versão
 * substitui a anterior; propostas com preços antigos têm de ser actualizadas antes de submeter
 * ou aprovar (a base recusa com `price_outdated`).
 */
export default function AdminPricesPage() {
  const a = partner.admin;
  return (
    <ConsoleShell title={t(a.pricesTitle)} intro={t(a.pricesIntro)}>
      <Suspense fallback={<Loading />}>
        <AdminPrices />
      </Suspense>
    </ConsoleShell>
  );
}

async function AdminPrices() {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const [prices, services] = await Promise.all([listPriceList(), listCatalogServices()]);
  const a = partner.admin;
  const c = partner.common;
  if (!prices.ok) return <FormMessage tone="error" message={t(prices.error.message)} />;
  if (prices.value === null) notFound();
  return (
    <div className="grid max-w-6xl gap-8">
      <PartnerAdminNav />
      <PriceTable prices={prices.value} />
      {services.ok && services.value.length > 0 && (
        <section aria-labelledby="pt-publicar-preco" className={card}>
          <h2 id="pt-publicar-preco" className="text-lg font-semibold">
            {t(a.publish)}
          </h2>
          <ActionForm
            id="pt-publicar"
            action={publishPriceAction}
            submit={t(a.publish)}
            sending={t(portalAuth.common.sending)}
            fields={[
              {
                kind: "select",
                name: "serviceCode",
                label: t(c.service),
                options: services.value.map((service) => ({
                  value: service.code,
                  label: `${service.name} (${service.code})`,
                })),
              },
              {
                kind: "select",
                name: "currency",
                label: t(c.currency),
                options: PT_CURRENCIES.map((currency) => ({ value: currency, label: currency })),
              },
              {
                kind: "text",
                name: "unitPrice",
                label: t(c.unitPrice),
                maxLength: 20,
                required: true,
              },
            ]}
          />
        </section>
      )}
    </div>
  );
}
