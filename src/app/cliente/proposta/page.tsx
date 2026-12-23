import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isHcmPricingPublic } from "@/config/commercial";
import { isPortalEnabled } from "@/config/portal";
import { hcmCatalog } from "@/content/catalog/hcm";
import { commercialHcm } from "@/content/commercial-hcm";
import { portalAuth } from "@/content/portal-auth";
import { formatMoney } from "@/domain/hcm-pricing";
import {
  simulationFromParams,
  simulationToParams,
  snapshotOf,
} from "@/domain/portal/commercial-hcm";
import { requireClient } from "@/lib/portal/dal";
import { getActiveOrganization } from "@/services/portal/active-organization";

import { ActionForm } from "../_components/action-form";
import { Loading } from "../_components/auth-shell";
import { OrganizationBar } from "../_components/organization-bar";
import { PortalShell } from "../_components/portal-shell";
import { requestProposalAction } from "../commercial-actions";
import { portalPaths } from "../_lib/paths";
import { firstParam, type SearchParams, t } from "../_lib/text";

export const metadata: Metadata = { title: t(commercialHcm.proposal.title) };

/**
 * Pedido de proposta com a simulação do simulador público (WC.INT-HCM). O URL só transporta
 * ESCOLHAS de listas fechadas; os montantes são recalculados aqui e de novo na Server Action com
 * o catálogo central. Indisponível com o preçário oculto (Production sem autorização comercial).
 */
export default function ProposalPage({ searchParams }: { searchParams: SearchParams }) {
  const s = commercialHcm.proposal;
  return (
    <PortalShell title={t(s.title)} intro={t(s.intro)}>
      <Suspense fallback={<Loading />}>
        <Proposal searchParams={searchParams} />
      </Suspense>
    </PortalShell>
  );
}

async function Proposal({ searchParams }: { searchParams: SearchParams }) {
  if (!isPortalEnabled() || !isHcmPricingPublic()) notFound();
  const params = await searchParams;
  const flat: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) flat[key] = firstParam(value) ?? "";
  const input = simulationFromParams(flat);
  // Sem sessão: regressa a esta proposta após entrar (só parâmetros das listas fechadas).
  const query = input ? `?${new URLSearchParams(simulationToParams(input)).toString()}` : "";
  await requireClient(`${portalPaths.proposal}${query}`);
  const context = await getActiveOrganization();
  if (!context.ok) return <FormMessage tone="error" message={t(context.error.message)} />;
  if (!context.value.active) return <OrganizationBar context={context.value} />;

  const snapshot = input ? snapshotOf(hcmCatalog, input) : null;
  const s = commercialHcm.proposal;
  const tr = commercialHcm.track;

  if (!input || !snapshot) {
    return (
      <div className="grid max-w-3xl gap-6">
        <FormMessage tone="error" message={t(s.invalid)} />
        <p>
          <a
            href={`${portalPaths.newTicket}?tipo=informacoes_hcm`}
            className="text-primary text-sm underline-offset-4 hover:underline"
          >
            {t(s.generic)}
          </a>
        </p>
      </div>
    );
  }
  const money = (value: number) => formatMoney(value, snapshot.market);

  return (
    <div className="grid max-w-3xl gap-6">
      <OrganizationBar context={context.value} />
      <section
        aria-labelledby="wc-simulacao"
        className="border-border grid gap-3 rounded-xl border p-6"
        data-testid="wc-simulacao"
      >
        <h2 id="wc-simulacao" className="text-lg font-semibold">
          {t(tr.simulation)}
        </h2>
        <p className="text-muted-foreground text-sm">
          {t(tr.catalog)} v{snapshot.catalog_version} · {snapshot.employees} ·{" "}
          {snapshot.market.toUpperCase()}
        </p>
        <ul className="divide-border divide-y text-sm">
          {snapshot.lines.map((line) => (
            <li key={line.label} className="flex justify-between gap-4 py-2">
              <span>{line.label}</span>
              <span className="font-mono">{money(line.amount)}</span>
            </li>
          ))}
        </ul>
        <p className="flex justify-between gap-4 font-semibold">
          <span>{t(tr.firstYear)}</span>
          <span className="font-mono" data-testid="wc-primeiro-ano">
            {money(snapshot.first_year)}
          </span>
        </p>
        <p className="text-muted-foreground text-xs">{t(tr.indicative)}</p>
      </section>
      <div className="border-border rounded-xl border p-6 sm:p-8">
        <ActionForm
          id="wc-proposta"
          action={requestProposalAction}
          submit={t(s.submit)}
          sending={t(portalAuth.common.sending)}
          hidden={simulationToParams(input)}
          fields={[
            {
              kind: "textarea",
              name: "message",
              label: t(s.message),
              hint: t(s.messageHint),
              maxLength: 2000,
              required: true,
            },
          ]}
        />
      </div>
    </div>
  );
}
