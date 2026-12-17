import Link from "next/link";

import { partner } from "@/content/partner";
import { portalAuth } from "@/content/portal-auth";
import { sdProductLabels } from "@/content/support";
import type { PriceEntry, ProposalDetail } from "@/services/portal/partner";

import { ActionForm } from "../../cliente/_components/action-form";
import type { PortalFormState } from "../../cliente/_lib/portal-form-state";
import { t } from "../../cliente/_lib/text";
import { Notice, ProposalBadge, card, label, money, when } from "./partner-parts";

type ServerAction = (previous: PortalFormState, formData: FormData) => Promise<PortalFormState>;

/**
 * Vista de uma proposta (PP04), partilhada pelo parceiro e pela consola comercial. As linhas usam
 * SEMPRE o preço oficial (o formulário só envia serviço e quantidade). As acções aparecem segundo
 * as flags da base (`can_edit`, `can_submit`, `can_cancel`, `can_decide`), que a RPC volta a
 * verificar, incluindo a segregação «quem criou não decide».
 */
export function ProposalView({
  proposal,
  prices,
  opportunityHref,
  actions,
}: {
  proposal: ProposalDetail;
  prices: readonly PriceEntry[];
  opportunityHref: string | null;
  actions: {
    setLine?: ServerAction;
    submit?: ServerAction;
    cancel?: ServerAction;
    decide?: ServerAction;
  };
}) {
  const p = partner.proposal;
  const c = partner.common;
  const sending = t(portalAuth.common.sending);
  const version = String(proposal.version);
  const services = prices.filter(
    (price) =>
      price.product === proposal.opportunity.product && price.currency === proposal.currency,
  );

  return (
    <div className="grid max-w-5xl gap-8">
      <section aria-labelledby="pp-resumo" className={card} data-testid="pt-proposta">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="pp-resumo" className="text-lg font-semibold">
            {proposal.reference}
          </h2>
          <ProposalBadge status={proposal.status} />
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">{t(partner.opportunities.detailTitle)}</dt>
            <dd>
              {opportunityHref ? (
                <Link
                  href={opportunityHref}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {proposal.opportunity.reference} — {proposal.opportunity.title}
                </Link>
              ) : (
                `${proposal.opportunity.reference} — ${proposal.opportunity.title}`
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t(c.company)}</dt>
            <dd>{proposal.companyName ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t(c.product)}</dt>
            <dd>{label(sdProductLabels, proposal.opportunity.product)}</dd>
          </div>
          {proposal.partnerName && (
            <div>
              <dt className="text-muted-foreground">{t(partner.admin.partner)}</dt>
              <dd>{proposal.partnerName}</dd>
            </div>
          )}
          <div>
            <dt className="text-muted-foreground">{t(c.total)}</dt>
            <dd className="font-semibold" data-testid="pt-proposta-total">
              {money(proposal.total, proposal.currency)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t(c.updated)}</dt>
            <dd>{when(proposal.decidedAt ?? proposal.submittedAt ?? proposal.createdAt)}</dd>
          </div>
        </dl>
        {proposal.decisionReason && (
          <p className="text-sm">
            <span className="font-semibold">{t(p.decisionReason)}:</span> {proposal.decisionReason}
          </p>
        )}
        {proposal.cancelReason && (
          <p className="text-sm">
            <span className="font-semibold">{t(p.cancelReason)}:</span> {proposal.cancelReason}
          </p>
        )}
        {!proposal.pricesCurrent && proposal.lines.length > 0 && (
          <Notice>{t(c.priceOutdated)}</Notice>
        )}
      </section>

      <section aria-labelledby="pp-linhas" className={card}>
        <h2 id="pp-linhas" className="text-lg font-semibold">
          {t(p.linesTitle)}
        </h2>
        <p className="text-muted-foreground text-sm">{t(c.officialPrices)}</p>
        {proposal.lines.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(c.none)}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" data-testid="pt-proposta-linhas">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.service)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.quantity)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.unitPrice)}
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    {t(c.lineTotal)}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {proposal.lines.map((line) => (
                  <tr key={line.serviceCode}>
                    <td className="py-2 pr-4">
                      {line.serviceName}
                      <span className="text-muted-foreground block text-xs">{line.unit}</span>
                    </td>
                    <td className="py-2 pr-4">{line.quantity}</td>
                    <td className="py-2 pr-4">
                      {money(line.unitPrice, proposal.currency)}
                      {!line.priceCurrent && (
                        <span className="text-danger block text-xs">{t(p.pricesOutdated)}</span>
                      )}
                    </td>
                    <td className="py-2">{money(line.lineTotal, proposal.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {proposal.canEdit && actions.setLine && (
          <>
            <h3 className="font-semibold">{t(p.addLine)}</h3>
            {services.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t(p.noServices)}</p>
            ) : (
              <ActionForm
                id="pt-linha"
                action={actions.setLine}
                hidden={{ proposalId: proposal.id, version }}
                submit={t(p.addLine)}
                sending={sending}
                fields={[
                  {
                    kind: "select",
                    name: "serviceCode",
                    label: t(c.service),
                    options: services.map((price) => ({
                      value: price.serviceCode,
                      label: `${price.serviceName} — ${money(price.unitPrice, price.currency)}`,
                    })),
                  },
                  {
                    kind: "number",
                    name: "quantity",
                    label: t(c.quantity),
                    hint: t(p.lineHint),
                    min: 0,
                    max: 100000,
                    required: true,
                  },
                ]}
              />
            )}
          </>
        )}

        <div className="flex flex-wrap gap-3">
          {proposal.canSubmit && actions.submit && (
            <ActionForm
              id="pt-submeter"
              inline
              action={actions.submit}
              hidden={{ proposalId: proposal.id, version }}
              submit={t(p.submit)}
              sending={sending}
            />
          )}
        </div>
        {proposal.canCancel && actions.cancel && (
          <details className="border-border rounded-lg border p-4">
            <summary className="cursor-pointer text-sm font-semibold">{t(p.cancel)}</summary>
            <div className="mt-4">
              <ActionForm
                id="pt-cancelar-proposta"
                action={actions.cancel}
                variant="outline"
                hidden={{ proposalId: proposal.id, version }}
                submit={t(p.cancel)}
                sending={sending}
                fields={[
                  {
                    kind: "textarea",
                    name: "reason",
                    label: t(c.reason),
                    hint: t(c.reasonHint),
                    maxLength: 1000,
                    required: true,
                    rows: 3,
                  },
                ]}
              />
            </div>
          </details>
        )}
      </section>

      {actions.decide && proposal.status === "submetida" && (
        <section aria-labelledby="pp-decisao" className={card}>
          <h2 id="pp-decisao" className="text-lg font-semibold">
            {t(partner.admin.decideProposal)}
          </h2>
          {proposal.canDecide ? (
            <ActionForm
              id="pt-decidir-proposta"
              action={actions.decide}
              hidden={{ proposalId: proposal.id, version }}
              submit={t(partner.admin.decide)}
              sending={sending}
              fields={[
                {
                  kind: "select",
                  name: "decision",
                  label: t(c.decision),
                  options: [
                    { value: "aprovar", label: t(c.approve) },
                    { value: "recusar", label: t(c.refuse) },
                  ],
                },
                {
                  kind: "textarea",
                  name: "reason",
                  label: t(c.reasonOptional),
                  hint: t(c.reasonHint),
                  maxLength: 1000,
                  rows: 3,
                },
              ]}
            />
          ) : (
            <Notice>{t(partner.admin.selfDecision)}</Notice>
          )}
        </section>
      )}
    </div>
  );
}
