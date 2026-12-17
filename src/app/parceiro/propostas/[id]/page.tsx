import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner } from "@/content/partner";
import { getProposal, listPriceList } from "@/services/portal/partner";

import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import { cancelProposalAction, setProposalLineAction, submitProposalAction } from "../../actions";
import { PartnerShell } from "../../_components/partner-parts";
import { ProposalView } from "../../_components/proposal-view";
import { opportunityPath } from "../../_lib/paths";
import { requirePartnerSession } from "../../_lib/partner-gate";

export const metadata: Metadata = { title: t(partner.proposal.title) };

/** Rota dinâmica sem parâmetros conhecidos no build. */
export const instant = false;

type Params = Promise<{ id: string }>;

/**
 * Proposta do parceiro (PP04): linhas ao preço oficial, submissão para aprovação central e
 * cancelamento com motivo. Proposta de outro parceiro ou de parceiro inactivo → 404 neutro.
 */
export default function PartnerProposalPage({ params }: { params: Params }) {
  return (
    <Suspense
      fallback={
        <PartnerShell title={t(partner.proposal.title)}>
          <Loading />
        </PartnerShell>
      }
    >
      <PartnerProposal params={params} />
    </Suspense>
  );
}

async function PartnerProposal({ params }: { params: Params }) {
  if (!isPortalEnabled()) notFound();
  await requirePartnerSession();
  const { id } = await params;
  const [result, prices] = await Promise.all([getProposal(id), listPriceList()]);
  if (!result.ok) {
    return (
      <PartnerShell title={t(partner.proposal.title)}>
        <FormMessage tone="error" message={t(result.error.message)} />
      </PartnerShell>
    );
  }
  const proposal = result.value;
  if (!proposal || !proposal.isOwner) notFound();
  return (
    <PartnerShell title={`${t(partner.proposal.title)} ${proposal.reference}`}>
      <ProposalView
        proposal={proposal}
        prices={prices.ok && prices.value ? prices.value : []}
        opportunityHref={opportunityPath(proposal.opportunity.id)}
        actions={{
          setLine: setProposalLineAction,
          submit: submitProposalAction,
          cancel: cancelProposalAction,
        }}
      />
    </PartnerShell>
  );
}
