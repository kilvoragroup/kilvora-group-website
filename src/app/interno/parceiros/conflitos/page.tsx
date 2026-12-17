import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner, ptCountryLabels } from "@/content/partner";
import { portalAuth } from "@/content/portal-auth";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { listConflicts, listPartners, listProspects } from "@/services/portal/partner-admin";

import { ActionForm } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { type SearchParams, firstParam, t } from "../../../cliente/_lib/text";
import { ConflictBadge, card, label, when } from "../../../parceiro/_components/partner-parts";
import { adminPartnerPath, partnerAdminPaths } from "../../../parceiro/_lib/paths";
import { ConsoleShell } from "../../_components/console-shell";
import { assignProspectAction, resolveConflictAction } from "../../partner-actions";
import { PartnerAdminNav } from "../_parts";

export const metadata: Metadata = { title: t(partner.admin.conflictsTitle) };

/**
 * Conflitos de carteira (PP03): o pessoal comercial vê requerente e detentor e decide manter ou
 * transferir (com motivo). Prospectos libertados (cessação) podem ser atribuídos a um parceiro
 * activo. O parceiro nunca vê o detentor.
 */
export default function ConflictsPage({ searchParams }: { searchParams: SearchParams }) {
  const a = partner.admin;
  return (
    <ConsoleShell title={t(a.conflictsTitle)} intro={t(a.conflictsIntro)}>
      <Suspense fallback={<Loading />}>
        <Conflicts searchParams={searchParams} />
      </Suspense>
    </ConsoleShell>
  );
}

async function Conflicts({ searchParams }: { searchParams: SearchParams }) {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const showAll = firstParam((await searchParams).todos) === "1";
  const [conflicts, released, partners] = await Promise.all([
    listConflicts(!showAll),
    listProspects("libertado"),
    listPartners("activo"),
  ]);
  const a = partner.admin;
  const c = partner.common;
  for (const result of [conflicts, released, partners]) {
    if (!result.ok) return <FormMessage tone="error" message={t(result.error.message)} />;
  }
  if (!conflicts.ok || !released.ok || !partners.ok) return null;
  if (conflicts.value === null || released.value === null || partners.value === null) notFound();
  const sending = t(portalAuth.common.sending);
  const activePartners = partners.value.map((p) => ({ value: p.id, label: p.displayName }));

  return (
    <div className="grid max-w-6xl gap-8">
      <PartnerAdminNav />
      <section aria-labelledby="pt-conflitos-lista" className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="pt-conflitos-lista" className="text-lg font-semibold">
            {t(a.conflictsTitle)}
          </h2>
          <Link
            href={showAll ? partnerAdminPaths.conflicts : `${partnerAdminPaths.conflicts}?todos=1`}
            className="text-primary text-sm font-semibold underline-offset-4 hover:underline"
          >
            {t(showAll ? a.showOpen : a.showAll)}
          </Link>
        </div>
        {conflicts.value.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(c.none)}</p>
        ) : (
          <ul className="divide-border divide-y text-sm" data-testid="pt-admin-conflitos">
            {conflicts.value.map((conflict) => (
              <li key={conflict.id} className="grid gap-2 py-3">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{conflict.claimedName}</span>
                  <span className="text-muted-foreground">
                    {label(ptCountryLabels, conflict.country)}
                    {conflict.claimedTaxId ? ` · ${conflict.claimedTaxId}` : ""}
                  </span>
                  <ConflictBadge status={conflict.status} />
                </p>
                <p className="text-xs">
                  {t(a.claimant)}:{" "}
                  <Link
                    href={adminPartnerPath(conflict.claimantPartnerId)}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {conflict.claimantName}
                  </Link>{" "}
                  · {t(a.holder)}:{" "}
                  {conflict.holderPartnerId && conflict.holderName ? (
                    <Link
                      href={adminPartnerPath(conflict.holderPartnerId)}
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      {conflict.holderName}
                    </Link>
                  ) : (
                    t(a.noHolder)
                  )}
                  {conflict.companyName ? ` (${conflict.companyName})` : ""} ·{" "}
                  {conflict.holderOpenOpportunities} {t(partner.home.counts.open)} ·{" "}
                  {when(conflict.decidedAt ?? conflict.createdAt)}
                </p>
                {conflict.decisionReason && <p className="text-xs">{conflict.decisionReason}</p>}
                {conflict.status === "aberto" && (
                  <ActionForm
                    id={`pt-conflito-${conflict.id}`}
                    action={resolveConflictAction}
                    hidden={{ conflictId: conflict.id }}
                    submit={t(a.resolve)}
                    sending={sending}
                    fields={[
                      {
                        kind: "select",
                        name: "decision",
                        label: t(c.decision),
                        options: [
                          { value: "mantido", label: t(a.keep) },
                          { value: "transferido", label: t(a.transfer) },
                        ],
                      },
                      {
                        kind: "textarea",
                        name: "reason",
                        label: t(c.reason),
                        hint: t(c.reasonHint),
                        maxLength: 1000,
                        required: true,
                        rows: 2,
                      },
                    ]}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="pt-libertados" className={card}>
        <h2 id="pt-libertados" className="text-lg font-semibold">
          {t(a.releasedTitle)}
        </h2>
        {released.value.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(c.none)}</p>
        ) : (
          <ul className="divide-border divide-y text-sm">
            {released.value.map((prospect) => (
              <li key={prospect.id} className="grid gap-2 py-3">
                <p>
                  <span className="font-semibold">{prospect.companyName}</span> ·{" "}
                  {label(ptCountryLabels, prospect.country)}
                  {prospect.taxId ? ` · ${prospect.taxId}` : ""} · {prospect.partnerName} ·{" "}
                  {when(prospect.releasedAt)}
                </p>
                {activePartners.length > 0 && (
                  <ActionForm
                    id={`pt-atribuir-${prospect.id}`}
                    action={assignProspectAction}
                    hidden={{ prospectId: prospect.id }}
                    submit={t(a.assign)}
                    sending={sending}
                    fields={[
                      {
                        kind: "select",
                        name: "partnerId",
                        label: t(a.partner),
                        options: activePartners,
                      },
                      {
                        kind: "text",
                        name: "reason",
                        label: t(c.reason),
                        maxLength: 1000,
                        required: true,
                      },
                    ]}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
