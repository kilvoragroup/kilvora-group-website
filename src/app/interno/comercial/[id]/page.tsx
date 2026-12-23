import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import {
  commercialHcm,
  wcDemoStatusLabels,
  wcEventLabels,
  wcPeriodLabels,
  wcTargetLabels,
} from "@/content/commercial-hcm";
import { portalAuth } from "@/content/portal-auth";
import { formatMoney } from "@/domain/hcm-pricing";
import { allowedDemoTransitions } from "@/domain/portal/commercial-hcm";
import { uuidSchema } from "@/domain/portal/schemas";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { getCommercialDetail } from "@/services/portal/commercial-hcm";

import { ActionForm } from "../../../cliente/_components/action-form";
import { demoWhen } from "../../../cliente/_components/commercial-panel";
import { Loading } from "../../../cliente/_components/auth-shell";
import { when } from "../../../cliente/_components/support-parts";
import { t } from "../../../cliente/_lib/text";
import { ConsoleShell } from "../../_components/console-shell";
import { setCommercialDemoAction } from "../../commercial-actions";
import { commercialPaths } from "../../_lib/paths";

export const metadata: Metadata = { title: t(commercialHcm.console.title) };

/** Rota dinâmica sem `generateStaticParams` (ver `instant.md`). */
export const instant = false;

type Params = Promise<{ id: string }>;

const card = "border-border grid gap-4 rounded-xl border p-6";

/**
 * Detalhe comercial HCM (WC.INT-HCM): DEMO (aprovar, agendar, reagendar, realizar, recusar,
 * cancelar — só as transições permitidas), simulação enviada, avaliação e histórico auditado.
 */
export default function CommercialDetailPage({ params }: { params: Params }) {
  return (
    <ConsoleShell title={t(commercialHcm.console.title)}>
      <Suspense fallback={<Loading />}>
        <CommercialDetail params={params} />
      </Suspense>
    </ConsoleShell>
  );
}

async function CommercialDetail({ params }: { params: Params }) {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const result = await getCommercialDetail(id);
  if (!result.ok) {
    if (result.error.kind === "not_found") notFound();
    return <FormMessage tone="error" message={t(result.error.message)} />;
  }
  const { demo, simulation, feedback, events } = result.value;
  const c = commercialHcm.console;
  const tr = commercialHcm.track;
  const f = commercialHcm.feedback;
  const targets = demo ? allowedDemoTransitions(demo.status) : [];
  const money = (value: number) => (simulation ? formatMoney(value, simulation.market) : "");

  return (
    <div className="grid max-w-4xl gap-8">
      {demo && (
        <section aria-labelledby="wc-demo" className={card} data-testid="wc-demo-detalhe">
          <h2 id="wc-demo" className="text-lg font-semibold">
            {t(tr.demo)} · <span className="font-mono">{demo.reference}</span>
          </h2>
          <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{t(c.organization)}</dt>
              <dd>{demo.organization}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(tr.status)}</dt>
              <dd data-testid="wc-consola-estado">{t(wcDemoStatusLabels[demo.status])}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(commercialHcm.demo.employees)}</dt>
              <dd>
                {demo.country} · {demo.employees} ·{" "}
                {Object.hasOwn(wcPeriodLabels, demo.preferredPeriod)
                  ? t(wcPeriodLabels[demo.preferredPeriod as keyof typeof wcPeriodLabels])
                  : demo.preferredPeriod}
                {demo.preferredFrom ? ` · ${demo.preferredFrom}` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(tr.scheduledAt)}</dt>
              <dd data-testid="wc-consola-data">{demoWhen(demo.scheduledAt, demo.country)}</dd>
            </div>
          </dl>
          {targets.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t(c.terminal)}</p>
          ) : (
            <ActionForm
              id="wc-consola-demo"
              action={setCommercialDemoAction}
              submit={t(c.apply)}
              sending={t(portalAuth.common.sending)}
              hidden={{ ticketId: id, from: demo.status, country: demo.country }}
              fields={[
                {
                  kind: "select",
                  name: "to",
                  label: t(c.target),
                  options: targets.map((code) => ({
                    value: code,
                    label: t(wcTargetLabels[code as keyof typeof wcTargetLabels]),
                  })),
                },
                { kind: "datetime-local", name: "scheduledAt", label: t(c.scheduledAt) },
                { kind: "text", name: "note", label: t(c.note), maxLength: 500 },
                {
                  kind: "text",
                  name: "reason",
                  label: t(tr.reason),
                  hint: t(c.reasonHint),
                  maxLength: 500,
                },
              ]}
            />
          )}
        </section>
      )}

      {simulation && (
        <section aria-labelledby="wc-sim" className={card}>
          <h2 id="wc-sim" className="text-lg font-semibold">
            {t(tr.simulation)}
          </h2>
          <p className="text-muted-foreground text-sm">
            {t(tr.catalog)} v{simulation.catalogVersion} · {simulation.market.toUpperCase()} ·{" "}
            {simulation.employees} · {simulation.tierId} · {simulation.cycle}
          </p>
          <ul className="divide-border divide-y text-sm">
            {simulation.lines.map((line) => (
              <li key={line.label} className="flex justify-between gap-4 py-1.5">
                <span>{line.label}</span>
                <span className="font-mono">{money(line.amount)}</span>
              </li>
            ))}
          </ul>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{t(tr.monthly)}</dt>
              <dd className="font-mono">{money(simulation.monthlyRecurring)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(tr.oneOff)}</dt>
              <dd className="font-mono">{money(simulation.oneOff)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(tr.firstYear)}</dt>
              <dd className="font-mono" data-testid="wc-consola-primeiro-ano">
                {money(simulation.firstYear)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(tr.renewal)}</dt>
              <dd className="font-mono">{money(simulation.renewal)}</dd>
            </div>
          </dl>
        </section>
      )}

      {feedback && (
        <section aria-labelledby="wc-fb" className={card}>
          <h2 id="wc-fb" className="text-lg font-semibold">
            {t(f.title)}
          </h2>
          <p className="text-sm">
            {t(f.product)} {feedback.product}/5
            {feedback.demo !== null ? ` · ${t(f.demo)} ${feedback.demo}/5` : ""} · {t(f.service)}{" "}
            {feedback.service}/5
          </p>
          {feedback.comment && (
            <p className="text-muted-foreground text-sm whitespace-pre-wrap">
              {t(c.comment)}: {feedback.comment}
            </p>
          )}
        </section>
      )}

      <section aria-labelledby="wc-hist" className={card}>
        <h2 id="wc-hist" className="text-lg font-semibold">
          {t(tr.history)}
        </h2>
        <ol
          className="border-border grid gap-2 border-l pl-4 text-sm"
          data-testid="wc-consola-historico"
        >
          {events.map((event, index) => (
            <li key={`${event.createdAt}-${index}`}>
              <p>
                {Object.hasOwn(wcEventLabels, event.kind)
                  ? t(wcEventLabels[event.kind as keyof typeof wcEventLabels])
                  : event.kind}
                {event.fromStatus && event.toStatus
                  ? `: ${event.fromStatus} → ${event.toStatus}`
                  : ""}
                {event.actorRole ? ` · ${event.actorRole}` : ""}
              </p>
              <p className="text-muted-foreground text-xs">{when(event.createdAt)}</p>
              {event.reason && <p className="text-muted-foreground">{event.reason}</p>}
            </li>
          ))}
        </ol>
      </section>

      <p>
        <Link
          href={commercialPaths.home}
          className="text-primary text-sm underline-offset-4 hover:underline"
        >
          {t(c.back)}
        </Link>
      </p>
    </div>
  );
}
