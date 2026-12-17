import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner } from "@/content/partner";
import { listPriceList } from "@/services/portal/partner";

import { Loading } from "../../cliente/_components/auth-shell";
import { t } from "../../cliente/_lib/text";
import { InactiveNotice, PartnerShell } from "../_components/partner-parts";
import { PriceTable } from "../_components/price-table";
import { requirePartnerSession } from "../_lib/partner-gate";

export const metadata: Metadata = { title: t(partner.prices.title) };

/** Preçário oficial em vigor (PP04): só leitura, para parceiros activos. */
export default function PricesPage() {
  const p = partner.prices;
  return (
    <PartnerShell title={t(p.title)} intro={t(p.intro)}>
      <Suspense fallback={<Loading />}>
        <Prices />
      </Suspense>
    </PartnerShell>
  );
}

async function Prices() {
  if (!isPortalEnabled()) notFound();
  await requirePartnerSession();
  const result = await listPriceList();
  if (!result.ok) return <FormMessage tone="error" message={t(result.error.message)} />;
  if (result.value === null) return <InactiveNotice />;
  return <PriceTable prices={result.value} />;
}
