import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner } from "@/content/partner";
import { partnerB05, pbRecoveryOriginLabels, pbRecoveryStatusLabels } from "@/content/partner-b05";
import { portalAuth } from "@/content/portal-auth";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { listMfaRecoveries } from "@/services/portal/partner-b05";

import { ActionForm } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import { Notice, card, when } from "../../../parceiro/_components/partner-parts";
import { ConsoleShell } from "../../_components/console-shell";
import { decideMfaRecoveryAction, revokePartnerMfaAction } from "../../partner-actions";
import { PartnerAdminNav } from "../_parts";

export const metadata: Metadata = { title: t(partnerB05.admin.mfa.title) };

/**
 * R-G3-05 (só ADMIN com aal2): decisão dos pedidos de reposição do MFA e revogação. A remoção do
 * factor TOTP é executada pela ferramenta operacional `supabase/ops/partner_mfa_reset.ts` (Auth
 * Admin, chave secreta temporária, só no servidor/operador) e concluída com
 * `pb_admin_complete_mfa_recovery` depois de confirmada a ausência de factores.
 */
export default function AdminPartnerMfaPage() {
  const m = partnerB05.admin.mfa;
  return (
    <ConsoleShell title={t(m.title)} intro={t(m.intro)}>
      <Suspense fallback={<Loading />}>
        <AdminPartnerMfa />
      </Suspense>
    </ConsoleShell>
  );
}

async function AdminPartnerMfa() {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff(["admin"]);
  const result = await listMfaRecoveries(false);
  if (!result.ok) {
    if (result.error.kind === "not_found") notFound();
    return <FormMessage tone="error" message={t(result.error.message)} />;
  }
  const m = partnerB05.admin.mfa;
  const common = partner.common;
  const sending = t(portalAuth.common.sending);
  const reasonField = {
    kind: "text" as const,
    name: "reason",
    label: t(common.reason),
    hint: t(partnerB05.common.reasonHint),
    maxLength: 500,
    required: true,
  };

  return (
    <div className="grid max-w-5xl gap-8">
      <PartnerAdminNav />
      {result.value.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t(common.none)}</p>
      ) : (
        <ul className="grid gap-4" data-testid="pb-mfa-pedidos">
          {result.value.map((r) => (
            <li key={r.id} className={card}>
              <p className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-semibold">
                  {r.partnerName} · {t(pbRecoveryOriginLabels[r.origin])}
                </span>
                <span>{t(pbRecoveryStatusLabels[r.status])}</span>
              </p>
              <p className="text-sm">{r.reason}</p>
              <p className="text-muted-foreground text-xs">
                {when(r.createdAt)}
                {r.decisionReason ? ` · ${r.decisionReason}` : ""}
                {r.executedAt ? ` · ${when(r.executedAt)}` : ""}
              </p>
              {r.status === "pedido" && (
                <ActionForm
                  id={`pb-mfa-decidir-${r.id}`}
                  action={decideMfaRecoveryAction}
                  hidden={{ id: r.id }}
                  submit={t(m.decide)}
                  sending={sending}
                  fields={[
                    {
                      kind: "select",
                      name: "decision",
                      label: t(m.decision),
                      options: [
                        { value: "aprovar", label: t(m.approve) },
                        { value: "recusar", label: t(m.refuse) },
                      ],
                    },
                    reasonField,
                  ]}
                />
              )}
              {r.status === "aprovado" && <Notice>{t(m.pendingExecution)}</Notice>}
            </li>
          ))}
        </ul>
      )}
      <section aria-labelledby="pb-mfa-revogar" className={card}>
        <h2 id="pb-mfa-revogar" className="text-lg font-semibold">
          {t(m.revokeTitle)}
        </h2>
        <ActionForm
          id="pb-mfa-revogar-form"
          action={revokePartnerMfaAction}
          submit={t(m.revoke)}
          sending={sending}
          variant="outline"
          fields={[
            {
              kind: "text",
              name: "partnerId",
              label: t(m.partnerId),
              maxLength: 36,
              required: true,
            },
            reasonField,
          ]}
        />
      </section>
    </div>
  );
}
