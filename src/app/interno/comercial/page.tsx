import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { commercialHcm, wcCountryLabels, wcDemoStatusLabels } from "@/content/commercial-hcm";
import { WC_DEMO_STATUSES, type WcDemoStatus } from "@/domain/portal/commercial-hcm";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { hcmDemoIntegrationStatus } from "@/lib/integrations/hcm-demo/config";
import { getFeedbackSummary, listCommercialDemos } from "@/services/portal/commercial-hcm";

import { Loading } from "../../cliente/_components/auth-shell";
import { demoWhen } from "../../cliente/_components/commercial-panel";
import { firstParam, type SearchParams, t } from "../../cliente/_lib/text";
import { ConsoleShell } from "../_components/console-shell";
import { commercialDetailPath, commercialPaths } from "../_lib/paths";

export const metadata: Metadata = { title: t(commercialHcm.console.title) };

const card = "border-border grid gap-4 rounded-xl border p-6";

/**
 * Consola comercial HCM (WC.INT-HCM): pedidos de DEMO com estado e agendamento, resumo das
 * avaliações e estado da integração com o ambiente DEMO (bloqueada: O-6, RS-2, RI-8). O papel
 * comercial (admin ou commercial_admin, aal2) é decidido pela base — sem ele, 404 neutro.
 */
export default function CommercialConsolePage({ searchParams }: { searchParams: SearchParams }) {
  const c = commercialHcm.console;
  return (
    <ConsoleShell title={t(c.title)} intro={t(c.intro)}>
      <Suspense fallback={<Loading />}>
        <CommercialConsole searchParams={searchParams} />
      </Suspense>
    </ConsoleShell>
  );
}

async function CommercialConsole({ searchParams }: { searchParams: SearchParams }) {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const raw = firstParam((await searchParams).estado) ?? "";
  const status = (WC_DEMO_STATUSES as readonly string[]).includes(raw)
    ? (raw as WcDemoStatus)
    : null;
  const [demos, summary] = await Promise.all([listCommercialDemos(status), getFeedbackSummary()]);
  if (!demos.ok) {
    if (demos.error.kind === "not_found") notFound();
    return <FormMessage tone="error" message={t(demos.error.message)} />;
  }
  const c = commercialHcm.console;
  const integration = hcmDemoIntegrationStatus();
  const avg = (value: number | null) => (value === null ? "—" : value.toFixed(2));

  return (
    <div className="grid max-w-6xl gap-8">
      <section aria-labelledby="wc-integracao" className={card} data-testid="wc-integracao">
        <h2 id="wc-integracao" className="text-lg font-semibold">
          {t(c.integration)}
        </h2>
        <p className="text-sm">{t(c.integrationBlocked)}</p>
        <p className="text-muted-foreground text-xs break-all">
          {t(c.contract)}: {integration.contract} · {integration.baseUrl} ·{" "}
          {integration.blockers.join(", ")}
        </p>
      </section>

      {summary.ok && (
        <section aria-labelledby="wc-avaliacoes" className={card} data-testid="wc-avaliacoes">
          <h2 id="wc-avaliacoes" className="text-lg font-semibold">
            {t(c.summary)}
          </h2>
          <p className="text-sm">
            {summary.value.count} {t(c.summaryCount)} · {t(commercialHcm.feedback.product)}{" "}
            {avg(summary.value.productAvg)} · {t(commercialHcm.feedback.demo)}{" "}
            {avg(summary.value.demoAvg)} · {t(commercialHcm.feedback.service)}{" "}
            {avg(summary.value.serviceAvg)}
          </p>
        </section>
      )}

      <section aria-labelledby="wc-demos" className={card}>
        <h2 id="wc-demos" className="text-lg font-semibold">
          {t(commercialHcm.track.demo)}
        </h2>
        <nav aria-label={t(c.filter)} className="flex flex-wrap gap-3 text-sm">
          <Link
            href={commercialPaths.home}
            aria-current={status === null ? "page" : undefined}
            className="text-primary underline-offset-4 hover:underline aria-[current=page]:font-semibold"
          >
            {t(c.all)}
          </Link>
          {WC_DEMO_STATUSES.map((code) => (
            <Link
              key={code}
              href={`${commercialPaths.home}?estado=${code}`}
              aria-current={status === code ? "page" : undefined}
              className="text-primary underline-offset-4 hover:underline aria-[current=page]:font-semibold"
            >
              {t(wcDemoStatusLabels[code])}
            </Link>
          ))}
        </nav>
        {demos.value.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(c.none)}</p>
        ) : (
          <ul className="divide-border divide-y text-sm" data-testid="wc-demos-lista">
            {demos.value.map((demo) => (
              <li
                key={demo.ticketId}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <span>
                  <span className="font-mono font-semibold">{demo.reference}</span> ·{" "}
                  {demo.organization} ·{" "}
                  {t(wcCountryLabels[demo.country as "AO" | "BR"] ?? wcCountryLabels.AO)} ·{" "}
                  {demo.employees}
                </span>
                <span className="text-muted-foreground">
                  {t(wcDemoStatusLabels[demo.status])}
                  {demo.scheduledAt ? ` · ${demoWhen(demo.scheduledAt, demo.country)}` : ""}
                </span>
                <Link
                  href={commercialDetailPath(demo.ticketId)}
                  className="text-primary font-semibold underline-offset-4 hover:underline"
                >
                  {t(c.open)}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
