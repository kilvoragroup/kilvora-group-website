import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { buttonClasses } from "@/components/button";
import { isPortalEnabled } from "@/config/portal";
import { myKilvora } from "@/content/my-kilvora";
import { requireClient } from "@/lib/portal/dal";

import { Loading } from "../_components/auth-shell";
import { PortalShell } from "../_components/portal-shell";
import { portalPaths } from "../_lib/paths";
import { t } from "../_lib/text";

export const metadata: Metadata = { title: t(myKilvora.support.title) };

/**
 * Suporte (CP05) — PREPARADO, não implementado no G1. O domínio de suporte é independente dos
 * pedidos comerciais (D-1) e é entregue no G2 (Service Desk). Esta página só orienta o cliente
 * para o pedido comercial; não cria tickets de suporte nem promete prazos.
 */
export default function SupportPage() {
  const s = myKilvora.support;
  return (
    <PortalShell title={t(s.title)} intro={t(s.intro)}>
      <Suspense fallback={<Loading />}>
        <Support />
      </Suspense>
    </PortalShell>
  );
}

async function Support() {
  if (!isPortalEnabled()) notFound();
  await requireClient();
  const s = myKilvora.support;
  return (
    <div className="border-border grid max-w-3xl gap-4 rounded-xl border p-6">
      <p>{t(s.body)}</p>
      <Link href={portalPaths.newTicket} className={buttonClasses("primary", "md", "w-fit")}>
        {t(s.cta)}
      </Link>
    </div>
  );
}
