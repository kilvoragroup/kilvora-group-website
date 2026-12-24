import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner, ptCountryLabels } from "@/content/partner";
import { portalAuth } from "@/content/portal-auth";
import { PT_COUNTRIES } from "@/domain/portal/partner";
import { getMyPartner } from "@/services/portal/partner";

import { ActionForm } from "../cliente/_components/action-form";
import { EntryLoading, StaffAccountNotice } from "../cliente/_components/staff-account-notice";
import { t } from "../cliente/_lib/text";
import { applyPartnerAction } from "./actions";
import {
  ConflictBadge,
  Notice,
  PartnerShell,
  PartnerStatusBadge,
  card,
  when,
} from "./_components/partner-parts";
import { partnerPaths } from "./_lib/paths";
import { requirePartnerEntry } from "./_lib/partner-gate";

export const metadata: Metadata = { title: t(partner.home.title) };

/**
 * Início do Partner Portal (PP01): candidatura de uma conta individual, estado da parceria,
 * indicadores da carteira e pedidos em conflito (sem revelar o detentor). O acesso comercial só
 * existe com o parceiro ACTIVO e o papel `partner` (decidido pela base).
 */
export default function PartnerHomePage() {
  return (
    <Suspense fallback={<EntryLoading />}>
      <PartnerEntry />
    </Suspense>
  );
}

/** R2: o enquadramento do Partner Portal só é desenhado depois de o perfil ser conhecido. */
async function PartnerEntry() {
  if (!isPortalEnabled()) notFound();
  if ((await requirePartnerEntry()) === "staff_account") return <StaffAccountNotice />;
  const h = partner.home;
  return (
    <PartnerShell title={t(h.title)} intro={t(h.intro)}>
      <PartnerHome />
    </PartnerShell>
  );
}

async function PartnerHome() {
  const result = await getMyPartner();
  const h = partner.home;
  const sending = t(portalAuth.common.sending);
  if (!result.ok) return <FormMessage tone="error" message={t(result.error.message)} />;
  const me = result.value;

  const applyForm = (
    <ActionForm
      id="pt-candidatura"
      action={applyPartnerAction}
      submit={t(h.apply)}
      sending={sending}
      fields={[
        {
          kind: "text",
          name: "displayName",
          label: t(h.displayName),
          maxLength: 120,
          required: true,
        },
        {
          kind: "select",
          name: "country",
          label: t(h.country),
          options: PT_COUNTRIES.map((code) => ({ value: code, label: t(ptCountryLabels[code]) })),
        },
        { kind: "text", name: "sector", label: t(h.sector), maxLength: 80 },
        {
          kind: "textarea",
          name: "presentation",
          label: t(h.presentation),
          hint: t(h.presentationHint),
          maxLength: 1000,
        },
      ]}
    />
  );

  if (!me) {
    return (
      <div className="grid max-w-3xl gap-6">
        <section aria-labelledby="pt-candidatura-titulo" className={card}>
          <h2 id="pt-candidatura-titulo" className="text-lg font-semibold">
            {t(h.applyTitle)}
          </h2>
          <p className="text-muted-foreground text-sm">{t(h.applyIntro)}</p>
          {applyForm}
        </section>
      </div>
    );
  }

  const statusText =
    me.status === "pendente"
      ? h.pendingText
      : me.status === "recusado"
        ? h.refusedText
        : me.status === "suspenso"
          ? h.suspendedText
          : me.status === "cessado"
            ? h.ceasedText
            : null;

  return (
    <div className="grid max-w-5xl gap-8">
      <section aria-labelledby="pt-estado" className={card} data-testid="pt-estado">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="pt-estado" className="text-lg font-semibold">
            {t(h.statusTitle)}
          </h2>
          <PartnerStatusBadge status={me.status} />
        </div>
        <p className="text-sm">
          <span className="font-semibold">{me.displayName}</span> · {t(ptCountryLabels[me.country])}
          {me.sector ? ` · ${me.sector}` : ""} · {when(me.appliedAt)}
        </p>
        {statusText && <Notice>{t(statusText)}</Notice>}
        {me.statusReason && (
          <p className="text-sm">
            <span className="font-semibold">{t(partner.common.reason)}:</span> {me.statusReason}
          </p>
        )}
        {me.active && !me.ndaValid && <Notice>{t(h.ndaMissing)}</Notice>}
        {me.active && !me.contractValid && <Notice>{t(h.contractMissing)}</Notice>}
      </section>

      {me.status === "recusado" && (
        <section aria-labelledby="pt-recandidatura" className={card}>
          <h2 id="pt-recandidatura" className="text-lg font-semibold">
            {t(h.applyTitle)}
          </h2>
          {applyForm}
        </section>
      )}

      {me.active && me.counts && (
        <section aria-labelledby="pt-indicadores" className={card}>
          <h2 id="pt-indicadores" className="sr-only">
            {t(h.statusTitle)}
          </h2>
          <dl className="grid gap-4 sm:grid-cols-3" data-testid="pt-indicadores">
            {(
              [
                [h.counts.prospects, me.counts.prospects, partnerPaths.portfolio],
                [h.counts.open, me.counts.openOpportunities, partnerPaths.opportunities],
                [h.counts.negotiating, me.counts.negotiating, partnerPaths.opportunities],
                [h.counts.pending, me.counts.pendingProposals, partnerPaths.opportunities],
                [h.counts.approved, me.counts.approvedProposals, partnerPaths.opportunities],
                [h.counts.won, me.counts.won, partnerPaths.opportunities],
              ] as const
            ).map(([text, value, href]) => (
              <div key={t(text)} className="border-border rounded-lg border p-4">
                <dt className="text-muted-foreground text-sm">{t(text)}</dt>
                <dd className="text-2xl font-semibold">
                  <Link href={href} className="underline-offset-4 hover:underline">
                    {value}
                  </Link>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {me.active && me.claims.length > 0 && (
        <section aria-labelledby="pt-conflitos" className={card}>
          <h2 id="pt-conflitos" className="text-lg font-semibold">
            {t(h.claimsTitle)}
          </h2>
          <p className="text-muted-foreground text-sm">{t(h.claimsIntro)}</p>
          <ul className="divide-border divide-y text-sm" data-testid="pt-pedidos-conflito">
            {me.claims.map((claim) => (
              <li key={claim.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{claim.claimedName}</span>
                <span className="flex items-center gap-2">
                  <ConflictBadge status={claim.status} />
                  <span className="text-muted-foreground text-xs">
                    {when(claim.decidedAt ?? claim.createdAt)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
