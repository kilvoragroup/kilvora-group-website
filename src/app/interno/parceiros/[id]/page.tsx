import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import {
  partner,
  ptAgreementKindLabels,
  ptCountryLabels,
  ptProspectStatusLabels,
} from "@/content/partner";
import { portalAuth } from "@/content/portal-auth";
import { sdProductLabels } from "@/content/support";
import { PT_AGREEMENT_KINDS, type PtStatusTarget } from "@/domain/portal/partner";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { getPartner } from "@/services/portal/partner-admin";

import { ActionForm } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import {
  AgreementBadge,
  DocumentsAsMetadata,
  EventList,
  Notice,
  PartnerStatusBadge,
  ProposalBadge,
  StageBadge,
  card,
  label,
  money,
  when,
} from "../../../parceiro/_components/partner-parts";
import { adminProposalPath } from "../../../parceiro/_lib/paths";
import { ConsoleShell } from "../../_components/console-shell";
import {
  decideAgreementAction,
  decidePartnerAction,
  registerAgreementAction,
  revokeAgreementAction,
  setPartnerStatusAction,
} from "../../partner-actions";
import { PartnerAdminNav } from "../_parts";

export const metadata: Metadata = { title: t(partner.admin.detailTitle) };

/** Rota dinâmica sem parâmetros conhecidos no build. */
export const instant = false;

type Params = Promise<{ id: string }>;

/**
 * Ficha do parceiro (PP01, PP02, PP08): decisão da candidatura, documentos (metadados, com
 * segregação e assinatura explícita), suspensão/reactivação/cessação e histórico completo.
 */
export default function PartnerAdminDetailPage({ params }: { params: Params }) {
  return (
    <Suspense
      fallback={
        <ConsoleShell title={t(partner.admin.detailTitle)}>
          <Loading />
        </ConsoleShell>
      }
    >
      <PartnerDetail params={params} />
    </Suspense>
  );
}

const STATUS_TARGETS: Readonly<Record<string, readonly PtStatusTarget[]>> = {
  activo: ["suspenso", "cessado"],
  suspenso: ["activo", "cessado"],
  pendente: ["cessado"],
};

async function PartnerDetail({ params }: { params: Params }) {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const { id } = await params;
  const result = await getPartner(id);
  const a = partner.admin;
  const c = partner.common;
  if (!result.ok) {
    return (
      <ConsoleShell title={t(a.detailTitle)}>
        <FormMessage tone="error" message={t(result.error.message)} />
      </ConsoleShell>
    );
  }
  const p = result.value;
  if (!p) notFound();
  const sending = t(portalAuth.common.sending);
  const version = String(p.version);
  const targets = STATUS_TARGETS[p.status] ?? [];
  const reasonField = (required: boolean) =>
    ({
      kind: "textarea",
      name: "reason",
      label: t(required ? c.reason : c.reasonOptional),
      hint: t(c.reasonHint),
      maxLength: 1000,
      required,
      rows: 3,
    }) as const;

  return (
    <ConsoleShell title={p.displayName}>
      <div className="grid max-w-6xl gap-8">
        <PartnerAdminNav />

        <section aria-labelledby="pt-ficha" className={card} data-testid="pt-admin-ficha">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="pt-ficha" className="text-lg font-semibold">
              {t(a.detailTitle)}
            </h2>
            <PartnerStatusBadge status={p.status} />
          </div>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{t(a.contact)}</dt>
              <dd>{p.contactName ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(c.country)}</dt>
              <dd>
                {label(ptCountryLabels, p.country)}
                {p.sector ? ` · ${p.sector}` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(a.applied)}</dt>
              <dd>{when(p.appliedAt)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(a.roleActive)}</dt>
              <dd>{t(p.partnerRoleActive ? c.yes : c.no)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(a.nda)}</dt>
              <dd>{t(p.ndaValid ? c.inForce : c.notInForce)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(a.contract)}</dt>
              <dd>{t(p.contractValid ? c.inForce : c.notInForce)}</dd>
            </div>
          </dl>
          {p.presentation && (
            <p className="text-sm">
              <span className="font-semibold">{t(a.presentation)}:</span> {p.presentation}
            </p>
          )}
          {p.statusReason && (
            <p className="text-sm">
              <span className="font-semibold">{t(c.reason)}:</span> {p.statusReason}
            </p>
          )}
        </section>

        {p.status === "pendente" && (
          <section aria-labelledby="pt-decidir" className={card}>
            <h2 id="pt-decidir" className="text-lg font-semibold">
              {t(a.decideTitle)}
            </h2>
            <p className="text-muted-foreground text-sm">{t(a.decideHint)}</p>
            <ActionForm
              id="pt-decidir-parceiro"
              action={decidePartnerAction}
              hidden={{ partnerId: p.id, version }}
              submit={t(a.decide)}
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
                reasonField(false),
              ]}
            />
          </section>
        )}

        <section aria-labelledby="pt-documentos-admin" className={card}>
          <h2 id="pt-documentos-admin" className="text-lg font-semibold">
            {t(a.agreementsTitle)}
          </h2>
          <DocumentsAsMetadata />
          <p className="text-muted-foreground text-sm">{t(a.segregation)}</p>
          {p.agreements.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t(c.none)}</p>
          ) : (
            <ul className="divide-border divide-y text-sm" data-testid="pt-admin-documentos">
              {p.agreements.map((doc) => (
                <li key={doc.id} className="grid gap-2 py-3">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{t(ptAgreementKindLabels[doc.kind])}</span>
                    <span className="font-mono">
                      {doc.versionLabel} · {doc.reference}
                    </span>
                    <AgreementBadge status={doc.status} />
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {t(c.validity)}: {doc.validFrom} → {doc.validUntil ?? t(c.openEnded)} ·{" "}
                    {t(c.signature)}: {t(doc.signatureConfirmed ? c.yes : c.no)}
                    {doc.decisionReason ? ` · ${doc.decisionReason}` : ""}
                    {doc.revokeReason ? ` · ${doc.revokeReason}` : ""}
                  </p>
                  {doc.status === "registado" &&
                    (doc.registeredBySelf ? (
                      <Notice tone="info">{t(a.segregation)}</Notice>
                    ) : (
                      <ActionForm
                        id={`pt-decidir-documento-${doc.id}`}
                        action={decideAgreementAction}
                        hidden={{ agreementId: doc.id }}
                        submit={t(a.decideAgreement)}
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
                            kind: "select",
                            name: "signatureConfirmed",
                            label: t(a.signatureConfirm),
                            options: [
                              { value: "", label: t(c.no) },
                              { value: "sim", label: t(c.yes) },
                            ],
                          },
                          reasonField(false),
                        ]}
                      />
                    ))}
                  {doc.status === "aprovado" && (
                    <details className="border-border rounded-lg border p-3">
                      <summary className="cursor-pointer text-sm font-semibold">
                        {t(a.revoke)}
                      </summary>
                      <div className="mt-3">
                        <ActionForm
                          id={`pt-revogar-documento-${doc.id}`}
                          action={revokeAgreementAction}
                          variant="outline"
                          hidden={{ agreementId: doc.id }}
                          submit={t(a.revoke)}
                          sending={sending}
                          fields={[reasonField(true)]}
                        />
                      </div>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          )}
          {p.status !== "cessado" && p.status !== "recusado" && (
            <>
              <h3 className="font-semibold">{t(a.registerAgreement)}</h3>
              <ActionForm
                id="pt-registar-documento"
                action={registerAgreementAction}
                hidden={{ partnerId: p.id }}
                submit={t(a.registerAgreement)}
                sending={sending}
                fields={[
                  {
                    kind: "select",
                    name: "kind",
                    label: t(a.agreementKind),
                    options: PT_AGREEMENT_KINDS.map((kind) => ({
                      value: kind,
                      label: t(ptAgreementKindLabels[kind]),
                    })),
                  },
                  {
                    kind: "text",
                    name: "versionLabel",
                    label: t(a.versionLabel),
                    maxLength: 20,
                    required: true,
                  },
                  {
                    kind: "text",
                    name: "reference",
                    label: t(a.agreementReference),
                    maxLength: 80,
                    required: true,
                  },
                  { kind: "date", name: "validFrom", label: t(a.validFrom), required: true },
                  { kind: "date", name: "validUntil", label: t(a.validUntil) },
                ]}
              />
            </>
          )}
        </section>

        {targets.length > 0 && (
          <section aria-labelledby="pt-estado-admin" className={card}>
            <h2 id="pt-estado-admin" className="text-lg font-semibold">
              {t(a.statusTitle)}
            </h2>
            <p className="text-muted-foreground text-sm">{t(a.statusHint)}</p>
            <ActionForm
              id="pt-estado-parceiro"
              action={setPartnerStatusAction}
              variant="outline"
              hidden={{ partnerId: p.id, version }}
              submit={t(a.statusTitle)}
              sending={sending}
              fields={[
                {
                  kind: "select",
                  name: "to",
                  label: t(a.statusTo),
                  options: targets.map((target) => ({
                    value: target,
                    label: t(a.statusTargets[target]),
                  })),
                },
                reasonField(true),
              ]}
            />
          </section>
        )}

        <section aria-labelledby="pt-carteira-admin" className={card}>
          <h2 id="pt-carteira-admin" className="text-lg font-semibold">
            {t(a.prospectsTitle)}
          </h2>
          {p.prospects.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t(c.none)}</p>
          ) : (
            <ul className="divide-border divide-y text-sm">
              {p.prospects.map((prospect) => (
                <li key={prospect.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>
                    <span className="font-semibold">{prospect.companyName}</span> ·{" "}
                    {label(ptCountryLabels, prospect.country)}
                    {prospect.taxId ? ` · ${prospect.taxId}` : ""}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {t(ptProspectStatusLabels[prospect.status])} ·{" "}
                    {when(prospect.releasedAt ?? prospect.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="pt-oportunidades-admin" className={card}>
          <h2 id="pt-oportunidades-admin" className="text-lg font-semibold">
            {t(a.opportunitiesTitle)}
          </h2>
          {p.opportunities.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t(c.none)}</p>
          ) : (
            <ul className="divide-border divide-y text-sm">
              {p.opportunities.map((opp) => (
                <li key={opp.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <span className="font-mono">{opp.reference}</span> · {opp.title} ·{" "}
                    {label(sdProductLabels, opp.product)}
                  </span>
                  <span className="flex items-center gap-2">
                    {money(opp.estimatedValue, opp.currency)}
                    <StageBadge stage={opp.stage} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="pt-propostas-admin" className={card}>
          <h2 id="pt-propostas-admin" className="text-lg font-semibold">
            {t(a.proposalsTitle)}
          </h2>
          {p.proposals.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t(c.none)}</p>
          ) : (
            <ul className="divide-border divide-y text-sm">
              {p.proposals.map((proposal) => (
                <li
                  key={proposal.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <Link
                    href={adminProposalPath(proposal.id)}
                    className="text-primary font-mono underline-offset-4 hover:underline"
                  >
                    {proposal.reference}
                  </Link>
                  <span className="flex items-center gap-2">
                    {money(proposal.total, proposal.currency)}
                    <ProposalBadge status={proposal.status} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="pt-historico-admin" className={card}>
          <h2 id="pt-historico-admin" className="text-lg font-semibold">
            {t(a.historyTitle)}
          </h2>
          <EventList events={p.events} showReason />
        </section>
      </div>
    </ConsoleShell>
  );
}
