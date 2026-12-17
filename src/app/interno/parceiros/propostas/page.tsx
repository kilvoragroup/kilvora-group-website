import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner } from "@/content/partner";
import { sdProductLabels } from "@/content/support";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { listProposals } from "@/services/portal/partner-admin";

import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import {
  ProposalBadge,
  card,
  label,
  money,
  when,
} from "../../../parceiro/_components/partner-parts";
import { adminProposalPath } from "../../../parceiro/_lib/paths";
import { ConsoleShell } from "../../_components/console-shell";
import { PartnerAdminNav } from "../_parts";

export const metadata: Metadata = { title: t(partner.admin.proposalsQueue) };

/** Fila de aprovação central de propostas (PP04). */
export default function ProposalsQueuePage() {
  return (
    <ConsoleShell title={t(partner.admin.proposalsQueue)}>
      <Suspense fallback={<Loading />}>
        <Queue />
      </Suspense>
    </ConsoleShell>
  );
}

async function Queue() {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const result = await listProposals("submetida");
  const a = partner.admin;
  const c = partner.common;
  if (!result.ok) return <FormMessage tone="error" message={t(result.error.message)} />;
  if (result.value === null) notFound();
  return (
    <div className="grid max-w-6xl gap-6">
      <PartnerAdminNav />
      <section aria-labelledby="pt-fila-propostas" className={card}>
        <h2 id="pt-fila-propostas" className="sr-only">
          {t(a.proposalsQueue)}
        </h2>
        {result.value.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(a.proposalsEmpty)}</p>
        ) : (
          <ul className="divide-border divide-y text-sm" data-testid="pt-admin-propostas">
            {result.value.map((proposal) => (
              <li
                key={proposal.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <span>
                  <Link
                    href={adminProposalPath(proposal.id)}
                    className="text-primary font-mono underline-offset-4 hover:underline"
                  >
                    {proposal.reference}
                  </Link>{" "}
                  · {proposal.partnerName} · {proposal.companyName ?? "—"} · {proposal.title} ·{" "}
                  {label(sdProductLabels, proposal.product)}
                </span>
                <span className="flex items-center gap-2">
                  {money(proposal.total, proposal.currency)}
                  <ProposalBadge status={proposal.status} />
                  <span className="text-muted-foreground text-xs">
                    {t(c.updated)} {when(proposal.submittedAt)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
