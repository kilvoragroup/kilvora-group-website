import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner, ptAgreementKindLabels } from "@/content/partner";
import { listMyAgreements } from "@/services/portal/partner";

import { Loading } from "../../cliente/_components/auth-shell";
import { t } from "../../cliente/_lib/text";
import {
  AgreementBadge,
  DocumentsAsMetadata,
  InactiveNotice,
  PartnerShell,
  card,
  when,
} from "../_components/partner-parts";
import { requirePartnerSession } from "../_lib/partner-gate";

export const metadata: Metadata = { title: t(partner.agreements.title) };

/**
 * NDA e contrato (PP02): só METADADOS registados pela equipa comercial (versão, referência,
 * vigência, assinatura confirmada). Nenhum ficheiro: anexos bloqueados.
 */
export default function AgreementsPage() {
  const a = partner.agreements;
  return (
    <PartnerShell title={t(a.title)} intro={t(a.intro)}>
      <Suspense fallback={<Loading />}>
        <Agreements />
      </Suspense>
    </PartnerShell>
  );
}

async function Agreements() {
  if (!isPortalEnabled()) notFound();
  await requirePartnerSession();
  const result = await listMyAgreements();
  const a = partner.agreements;
  const c = partner.common;
  if (!result.ok) return <FormMessage tone="error" message={t(result.error.message)} />;
  if (result.value === null) return <InactiveNotice />;
  return (
    <div className="grid max-w-5xl gap-6">
      <DocumentsAsMetadata />
      <section aria-labelledby="pt-documentos" className={card}>
        <h2 id="pt-documentos" className="sr-only">
          {t(a.title)}
        </h2>
        {result.value.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(a.empty)}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" data-testid="pt-documentos-lista">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(a.kind)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.version)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.reference)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.validity)}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    {t(c.signature)}
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    {t(c.status)}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {result.value.map((doc) => (
                  <tr key={doc.id}>
                    <td className="py-2 pr-4">{t(ptAgreementKindLabels[doc.kind])}</td>
                    <td className="py-2 pr-4 font-mono">{doc.versionLabel}</td>
                    <td className="py-2 pr-4 font-mono">{doc.reference}</td>
                    <td className="py-2 pr-4">
                      {doc.validFrom} → {doc.validUntil ?? t(c.openEnded)}
                      <span className="text-muted-foreground block text-xs">
                        {t(doc.inForce ? c.inForce : c.notInForce)}
                      </span>
                    </td>
                    <td className="py-2 pr-4">{t(doc.signatureConfirmed ? c.yes : c.no)}</td>
                    <td className="py-2">
                      <AgreementBadge status={doc.status} />
                      <span className="text-muted-foreground block text-xs">
                        {when(doc.decidedAt)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
