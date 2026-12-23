import {
  commercialHcm,
  wcCountryLabels,
  wcDemoStatusLabels,
  wcEventLabels,
  wcPeriodLabels,
  wcZoneLabels,
} from "@/content/commercial-hcm";
import { site } from "@/config/site";
import { portalAuth } from "@/content/portal-auth";
import { formatMoney } from "@/domain/hcm-pricing";
import { formatDemoDateTime, isWcCountry } from "@/domain/portal/commercial-hcm";
import type { ClientCommercialView } from "@/services/portal/commercial-hcm";

import { submitCommercialFeedbackAction } from "../commercial-actions";
import { t } from "../_lib/text";
import { ActionForm } from "./action-form";
import { when } from "./support-parts";

const label = (labels: Record<string, Parameters<typeof t>[0]>, key: string | null) =>
  key && Object.hasOwn(labels, key) ? t(labels[key]) : (key ?? "—");

/** Agendamento no fuso do país da DEMO (Luanda ou Brasília); a base guarda UTC. */
export function demoWhen(iso: string | null, country: string): string {
  if (!iso) return when(iso);
  if (!isWcCountry(country)) return when(iso);
  return `${formatDemoDateTime(iso, country, site.locale)} (${t(wcZoneLabels[country])})`;
}

const RATINGS = ["5", "4", "3", "2", "1"].map((value) => ({ value, label: value }));

/**
 * Acompanhamento comercial HCM no detalhe do pedido (WC.INT-HCM): estado e agendamento da DEMO,
 * simulação enviada (instantâneo do catálogo), histórico comercial e avaliação (padrão CSAT).
 * Dados lidos por `wc_my_commercial`, que aplica a mesma visibilidade dos pedidos G1.
 */
export function CommercialPanel({
  ticketId,
  view,
}: {
  ticketId: string;
  view: ClientCommercialView;
}) {
  const s = commercialHcm.track;
  const f = commercialHcm.feedback;
  const { demo, simulation } = view;
  const money = (value: number) => (simulation ? formatMoney(value, simulation.market) : "");

  return (
    <section
      aria-labelledby="wc-acompanhamento"
      className="border-border grid gap-6 rounded-xl border p-6"
      data-testid="wc-acompanhamento"
    >
      <h2 id="wc-acompanhamento" className="text-lg font-semibold">
        {t(s.title)}
      </h2>

      {demo && (
        <div className="grid gap-2 text-sm">
          <h3 className="font-semibold">{t(s.demo)}</h3>
          <dl className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{t(s.status)}</dt>
              <dd data-testid="wc-demo-estado">{t(wcDemoStatusLabels[demo.status])}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(commercialHcm.demo.country)}</dt>
              <dd>
                {label(wcCountryLabels, demo.country)} · {demo.employees} ·{" "}
                {label(wcPeriodLabels, demo.preferredPeriod)}
              </dd>
            </div>
            {demo.scheduledAt && (
              <div>
                <dt className="text-muted-foreground">{t(s.scheduledAt)}</dt>
                <dd data-testid="wc-demo-data">{demoWhen(demo.scheduledAt, demo.country)}</dd>
              </div>
            )}
            {demo.scheduleNote && (
              <div>
                <dt className="text-muted-foreground">{t(s.note)}</dt>
                <dd className="whitespace-pre-wrap">{demo.scheduleNote}</dd>
              </div>
            )}
            {demo.statusReason && (
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">{t(s.reason)}</dt>
                <dd className="whitespace-pre-wrap">{demo.statusReason}</dd>
              </div>
            )}
          </dl>
          <p className="text-muted-foreground text-xs">{t(s.environment)}</p>
        </div>
      )}

      {simulation && (
        <div className="grid gap-2 text-sm" data-testid="wc-simulacao-enviada">
          <h3 className="font-semibold">{t(s.simulation)}</h3>
          <p className="text-muted-foreground">
            {t(s.catalog)} v{simulation.catalogVersion} · {simulation.employees}
          </p>
          <ul className="divide-border divide-y">
            {simulation.lines.map((line) => (
              <li key={line.label} className="flex justify-between gap-4 py-1.5">
                <span>{line.label}</span>
                <span className="font-mono">{money(line.amount)}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between gap-4 font-semibold">
            <span>{t(s.firstYear)}</span>
            <span className="font-mono">{money(simulation.firstYear)}</span>
          </p>
          <p className="text-muted-foreground text-xs">{t(s.indicative)}</p>
        </div>
      )}

      {view.events.length > 0 && (
        <div className="grid gap-2 text-sm">
          <h3 className="font-semibold">{t(s.history)}</h3>
          <ol className="border-border grid gap-2 border-l pl-4">
            {view.events.map((event, index) => (
              <li key={`${event.createdAt}-${index}`}>
                <p>
                  {label(wcEventLabels, event.kind)}
                  {event.toStatus ? ` → ${label(wcDemoStatusLabels, event.toStatus)}` : ""}
                </p>
                <p className="text-muted-foreground text-xs">{when(event.createdAt)}</p>
                {event.reason && (
                  <p className="text-muted-foreground whitespace-pre-wrap">{event.reason}</p>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}

      {view.feedback ? (
        <p className="text-sm" data-testid="wc-avaliacao-enviada">
          {t(f.done)}: {t(f.product)} {view.feedback.product}/5
          {view.feedback.demo !== null ? ` · ${t(f.demo)} ${view.feedback.demo}/5` : ""} ·{" "}
          {t(f.service)} {view.feedback.service}/5
        </p>
      ) : (
        view.canRate && (
          <div className="grid gap-3">
            <h3 className="font-semibold">{t(f.title)}</h3>
            <p className="text-muted-foreground text-sm">{t(f.intro)}</p>
            <ActionForm
              id="wc-avaliacao"
              action={submitCommercialFeedbackAction}
              submit={t(f.submit)}
              sending={t(portalAuth.common.sending)}
              hidden={{ ticketId, kind: demo ? "demo" : "proposta" }}
              fields={[
                { kind: "select", name: "product", label: t(f.product), options: RATINGS },
                ...(demo
                  ? [{ kind: "select" as const, name: "demo", label: t(f.demo), options: RATINGS }]
                  : []),
                { kind: "select", name: "service", label: t(f.service), options: RATINGS },
                { kind: "textarea", name: "comment", label: t(f.comment), maxLength: 1000 },
              ]}
            />
          </div>
        )
      )}
    </section>
  );
}
