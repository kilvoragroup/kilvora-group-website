import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner } from "@/content/partner";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { getProposal, listPriceList } from "@/services/portal/partner";

import { Loading } from "../../../../cliente/_components/auth-shell";
import { t } from "../../../../cliente/_lib/text";
import { ProposalView } from "../../../../parceiro/_components/proposal-view";
import { ConsoleShell } from "../../../_components/console-shell";
import { decideProposalAction } from "../../../partner-actions";
import { PartnerAdminNav } from "../../_parts";

export const metadata: Metadata = { title: t(partner.proposal.title) };

/** Rota dinâmica sem parâmetros conhecidos no build. */
export const instant = false;

type Params = Promise<{ id: string }>;

/**
 * Proposta na consola comercial (PP04): leitura completa e decisão central. A base recusa se
 * quem decide for quem criou a proposta (segregação) e se os preços tiverem sido substituídos.
 */
export default function AdminProposalPage({ params }: { params: Params }) {
  return (
    <Suspense
      fallback={
        <ConsoleShell title={t(partner.proposal.title)}>
          <Loading />
        </ConsoleShell>
      }
    >
      <AdminProposal params={params} />
    </Suspense>
  );
}

async function AdminProposal({ params }: { params: Params }) {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const { id } = await params;
  const [result, prices] = await Promise.all([getProposal(id), listPriceList()]);
  if (!result.ok) {
    return (
      <ConsoleShell title={t(partner.proposal.title)}>
        <FormMessage tone="error" message={t(result.error.message)} />
      </ConsoleShell>
    );
  }
  const proposal = result.value;
  // Só o pessoal comercial recebe o nome do parceiro: sem ele, a consola não mostra a proposta.
  if (!proposal || proposal.partnerName === null) notFound();
  return (
    <ConsoleShell title={`${t(partner.proposal.title)} ${proposal.reference}`}>
      <PartnerAdminNav />
      <ProposalView
        proposal={proposal}
        prices={prices.ok && prices.value ? prices.value : []}
        opportunityHref={null}
        actions={{ decide: decideProposalAction }}
      />
    </ConsoleShell>
  );
}
