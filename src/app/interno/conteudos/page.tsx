import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { webPremium } from "@/content/web-premium";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { campaignStats, webMetrics } from "@/services/web/premium";

import { Loading } from "../../cliente/_components/auth-shell";
import { t } from "../../cliente/_lib/text";
import { ConsoleShell } from "../_components/console-shell";
import { ContentNav, card } from "./_components/parts";

export const metadata: Metadata = { title: t(webPremium.admin.hubTitle) };

/**
 * Administração central de conteúdos (WEB-PREMIUM-02): indicadores agregados e acesso à gestão
 * de avaliações, campanhas, Media & Academy e FAQ. O papel (comercial ou gestor de suporte, aal2)
 * é decidido pela base — sem ele, 404 neutro.
 */
export default function ContentHubPage() {
  const a = webPremium.admin;
  return (
    <ConsoleShell title={t(a.hubTitle)} intro={t(a.hubIntro)}>
      <Suspense fallback={<Loading />}>
        <Hub />
      </Suspense>
    </ConsoleShell>
  );
}

async function Hub() {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const [result, statsResult] = await Promise.all([webMetrics(), campaignStats(30)]);
  if (!result.ok) {
    if (result.error.kind === "not_found") notFound();
    return <FormMessage tone="error" message={t(result.error.message)} />;
  }
  const m = result.value;
  const stats = statsResult.ok ? statsResult.value : [];
  const impressions = stats.reduce((sum, s) => sum + s.impressions, 0);
  const clicks = stats.reduce((sum, s) => sum + s.clicks, 0);
  const a = webPremium.admin;
  const tiles: [string, string][] = [
    [t(a.m.reviewsPending), String(m.reviews.pending)],
    [t(a.m.reviewsPublished), String(m.reviews.published)],
    [t(a.m.reviewsAverage), m.reviews.average === null ? "—" : m.reviews.average.toFixed(2)],
    [a.m.feedbackOpen, String(m.feedback.open)],
    [a.m.feedbackResolved, String(m.feedback.resolved)],
    [t(a.m.complaints), String(m.feedback.complaints)],
    [t(a.m.campaignsLive), `${m.campaigns.live} / ${m.campaigns.total}`],
    [t(a.m.campaignImpressions), String(impressions)],
    [t(a.m.campaignClicks), String(clicks)],
    [t(a.m.mediaPublished), `${m.media.published} / ${m.media.total}`],
    [t(a.m.faqUseful), String(m.faq.useful)],
    [t(a.m.faqNotUseful), String(m.faq.notUseful)],
  ];
  return (
    <div className="grid max-w-6xl gap-8">
      <ContentNav current="home" />
      <section aria-labelledby="web-indicadores" className={card} data-testid="web-metrics">
        <h2 id="web-indicadores" className="text-lg font-semibold">
          {a.metrics}
        </h2>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {tiles.map(([label, value]) => (
            <div key={label} className="bg-muted rounded-lg p-4">
              <dt className="text-muted-foreground text-xs">{label}</dt>
              <dd className="text-title mt-1 font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-muted-foreground text-sm">{t(a.m.impressions)}</p>
      </section>
      <section className={card}>
        <h2 className="text-lg font-semibold">{t(a.sections.products)}</h2>
        <p className="text-sm">{t(a.productsNote)}</p>
        <p className="text-muted-foreground text-sm">{t(a.publicReadNote)}</p>
        <p className="text-muted-foreground text-sm">{t(a.segregation)}</p>
      </section>
    </div>
  );
}
