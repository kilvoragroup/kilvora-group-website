import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner } from "@/content/partner";
import { partnerB05, pbCommissionStatusLabels, pbProductLabels } from "@/content/partner-b05";
import { getMyCommissionTerms, listMyCommissions } from "@/services/portal/partner-b05";

import { Loading } from "../../cliente/_components/auth-shell";
import { t } from "../../cliente/_lib/text";
import { InactiveNotice, Notice, PartnerShell, money, when } from "../_components/partner-parts";
import { requirePartnerSession } from "../_lib/partner-gate";

export const metadata: Metadata = { title: t(partnerB05.commissions.title) };

/**
 * PP05: comissões próprias, DEMONSTRATIVAS. «Por apurar» nunca mostra valor e não constitui dívida
 * reconhecida; sem pagamentos. O histórico mantém-se após a cessação (só a KILVORA o consulta).
 */
export default function PartnerCommissionsPage() {
  const c = partnerB05.commissions;
  return (
    <PartnerShell title={t(c.title)} intro={t(c.intro)}>
      <Suspense fallback={<Loading />}>
        <Commissions />
        <Terms />
      </Suspense>
    </PartnerShell>
  );
}

async function Commissions() {
  if (!isPortalEnabled()) notFound();
  await requirePartnerSession();
  const result = await listMyCommissions();
  if (!result.ok) return <FormMessage tone="error" message={t(result.error.message)} />;
  if (result.value === null) return <InactiveNotice />;
  const c = partnerB05.commissions;
  const common = partner.common;
  return (
    <div className="grid max-w-5xl gap-6">
      <div data-testid="pb-comissoes-aviso">
        <Notice>{t(c.disclaimer)}</Notice>
      </div>
      {result.value.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t(common.none)}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="pb-comissoes">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2 pr-4">{t(c.proposal)}</th>
                <th className="py-2 pr-4">{t(common.status)}</th>
                <th className="py-2 pr-4">{t(c.netEligible)}</th>
                <th className="py-2 pr-4">{t(c.amount)}</th>
                <th className="py-2">{t(common.created)}</th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {result.value.map((row) => (
                <tr key={row.id}>
                  <td className="py-2 pr-4 font-semibold">{row.proposalReference}</td>
                  <td className="py-2 pr-4" data-testid="pb-comissao-estado">
                    {t(pbCommissionStatusLabels[row.status])}
                    {row.voidReason && (
                      <span className="text-muted-foreground block text-xs">
                        {t(c.voidReason)}: {row.voidReason}
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-4">{money(row.netEligible, row.currency)}</td>
                  <td className="py-2 pr-4">{money(row.amount, row.currency)}</td>
                  <td className="py-2">{when(row.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/**
 * Condições de comissão: informação comercial reservada. Só chegam da base para o parceiro aprovado,
 * com aal2 e contrato válido (RPC `pb_my_commission_terms` + RLS); nunca em páginas públicas.
 */
async function Terms() {
  if (!isPortalEnabled()) notFound();
  await requirePartnerSession();
  const c = partnerB05.commissions;
  const result = await getMyCommissionTerms();
  if (!result.ok) {
    return result.error.reason === "contract_required" ? (
      <section className="mt-8 max-w-5xl" data-testid="pb-condicoes-bloqueadas">
        <h2 className="text-lg font-semibold">{t(c.termsTitle)}</h2>
        <p className="text-muted-foreground mt-2 text-sm">{t(c.termsContractRequired)}</p>
      </section>
    ) : (
      <FormMessage tone="error" message={t(result.error.message)} />
    );
  }
  if (result.value === null) return null;
  return (
    <section className="mt-8 grid max-w-5xl gap-4" data-testid="pb-condicoes">
      <h2 className="text-lg font-semibold">{t(c.termsTitle)}</h2>
      <Notice>{t(c.termsConfidential)}</Notice>
      {result.value.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t(c.termsNone)}</p>
      ) : (
        result.value.map((set) => (
          <div key={set.currency} className="overflow-x-auto">
            <p className="text-sm font-semibold">
              {set.currency} · {t(c.termsVersion)} {set.version}
            </p>
            <table className="mt-2 w-full text-left text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-1 pr-4">{t(c.termsScope)}</th>
                  <th className="py-1 pr-4">{t(c.termsTierMin)}</th>
                  <th className="py-1">{t(c.termsRate)}</th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {set.lines.map((line, index) => (
                  <tr key={`${set.currency}-${index}`}>
                    <td className="py-1 pr-4">
                      {line.serviceCode ??
                        (line.product ? t(pbProductLabels[line.product]) : t(c.termsGeneric))}
                    </td>
                    <td className="py-1 pr-4">{money(line.tierMin, set.currency)}</td>
                    <td className="py-1">{line.ratePct} %</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))
      )}
    </section>
  );
}
