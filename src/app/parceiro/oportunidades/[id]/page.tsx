import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner, ptCountryLabels, ptStageLabels } from "@/content/partner";
import { portalAuth } from "@/content/portal-auth";
import { sdProductLabels } from "@/content/support";
import { getOpportunity } from "@/services/portal/partner";

import { ActionForm } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import { createProposalAction, setStageAction } from "../../actions";
import {
  EventList,
  PartnerShell,
  ProposalBadge,
  StageBadge,
  card,
  label,
  money,
  when,
} from "../../_components/partner-parts";
import { partnerPaths, proposalPath } from "../../_lib/paths";
import { requirePartnerSession } from "../../_lib/partner-gate";

export const metadata: Metadata = { title: t(partner.opportunities.detailTitle) };

/** Rota dinâmica sem parâmetros conhecidos no build. */
export const instant = false;

type Params = Promise<{ id: string }>;

/**
 * Detalhe de uma oportunidade (PP03/PP04): fases, propostas e histórico. Oportunidade de outro
 * parceiro, de parceiro inactivo ou inexistente → o mesmo «não encontrado» neutro. As acções
 * dependem das flags devolvidas pela base (`can_*`), que volta a decidir em cada RPC.
 */
export default function OpportunityPage({ params }: { params: Params }) {
  return (
    <Suspense
      fallback={
        <PartnerShell title={t(partner.opportunities.detailTitle)}>
          <Loading />
        </PartnerShell>
      }
    >
      <Opportunity params={params} />
    </Suspense>
  );
}

async function Opportunity({ params }: { params: Params }) {
  if (!isPortalEnabled()) notFound();
  await requirePartnerSession();
  const { id } = await params;
  const result = await getOpportunity(id);
  const o = partner.opportunities;
  const c = partner.common;
  if (!result.ok) {
    return (
      <PartnerShell title={t(o.detailTitle)}>
        <FormMessage tone="error" message={t(result.error.message)} />
      </PartnerShell>
    );
  }
  const opp = result.value;
  if (!opp || !opp.isOwner) notFound();
  const sending = t(portalAuth.common.sending);
  const version = String(opp.version);

  return (
    <PartnerShell title={`${opp.reference} — ${opp.title}`}>
      <div className="grid max-w-5xl gap-8">
        <section aria-labelledby="pt-op-resumo" className={card} data-testid="pt-oportunidade">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="pt-op-resumo" className="text-lg font-semibold">
              {t(o.detailTitle)}
            </h2>
            <StageBadge stage={opp.stage} />
          </div>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{t(c.company)}</dt>
              <dd>
                {opp.prospect
                  ? `${opp.prospect.companyName} · ${label(ptCountryLabels, opp.prospect.country)}`
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(c.product)}</dt>
              <dd>{label(sdProductLabels, opp.product)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(c.value)}</dt>
              <dd>{money(opp.estimatedValue, opp.currency)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(c.updated)}</dt>
              <dd>{when(opp.updatedAt)}</dd>
            </div>
          </dl>
          {opp.closeReason && (
            <p className="text-sm">
              <span className="font-semibold">{t(o.closeReason)}:</span> {opp.closeReason}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            {opp.canAdvance && opp.nextStage && (
              <ActionForm
                id="pt-avancar"
                inline
                action={setStageAction}
                hidden={{ opportunityId: opp.id, to: opp.nextStage, version }}
                submit={`${t(o.advance)} ${t(ptStageLabels[opp.nextStage])}`}
                sending={sending}
              />
            )}
            {opp.canWin && (
              <ActionForm
                id="pt-ganhar"
                inline
                action={setStageAction}
                hidden={{ opportunityId: opp.id, to: "ganha", version }}
                submit={t(o.win)}
                sending={sending}
              />
            )}
          </div>
          {opp.canClose && (
            <details className="border-border rounded-lg border p-4">
              <summary className="cursor-pointer text-sm font-semibold">{t(o.closeTitle)}</summary>
              <div className="mt-4">
                <ActionForm
                  id="pt-encerrar"
                  action={setStageAction}
                  variant="outline"
                  hidden={{ opportunityId: opp.id, version }}
                  submit={t(o.close)}
                  sending={sending}
                  fields={[
                    {
                      kind: "select",
                      name: "to",
                      label: t(o.closeAs),
                      options: (["perdida", "cancelada"] as const).map((stage) => ({
                        value: stage,
                        label: t(ptStageLabels[stage]),
                      })),
                    },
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

        <section aria-labelledby="pt-op-propostas" className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="pt-op-propostas" className="text-lg font-semibold">
              {t(o.proposalsTitle)}
            </h2>
            {opp.canPropose && (
              <ActionForm
                id="pt-nova-proposta"
                inline
                action={createProposalAction}
                hidden={{ opportunityId: opp.id }}
                submit={t(o.newProposal)}
                sending={sending}
              />
            )}
          </div>
          <p className="text-muted-foreground text-sm">{t(c.officialPrices)}</p>
          {opp.proposals.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t(c.none)}</p>
          ) : (
            <ul className="divide-border divide-y text-sm" data-testid="pt-op-propostas-lista">
              {opp.proposals.map((proposal) => (
                <li
                  key={proposal.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <Link
                    href={proposalPath(proposal.id)}
                    className="text-primary font-mono underline-offset-4 hover:underline"
                  >
                    {proposal.reference}
                  </Link>
                  <span className="flex items-center gap-3">
                    {money(proposal.total, proposal.currency)}
                    <ProposalBadge status={proposal.status} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="pt-op-historico" className={card}>
          <h2 id="pt-op-historico" className="text-lg font-semibold">
            {t(c.history)}
          </h2>
          <EventList events={opp.events} stageLabels={ptStageLabels} />
        </section>

        <Link
          href={partnerPaths.opportunities}
          className="text-primary text-sm font-semibold underline-offset-4 hover:underline"
        >
          {t(partner.nav.opportunities)}
        </Link>
      </div>
    </PartnerShell>
  );
}
