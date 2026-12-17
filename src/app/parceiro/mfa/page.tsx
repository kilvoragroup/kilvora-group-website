import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partnerB05, pbRecoveryOriginLabels, pbRecoveryStatusLabels } from "@/content/partner-b05";
import { portalAuth } from "@/content/portal-auth";
import { requireClient } from "@/lib/portal/dal";
import { getVerifiedTotpFactor } from "@/services/portal/mfa";
import { getPartnerMfaStatus } from "@/services/portal/partner-b05";

import { ActionForm } from "../../cliente/_components/action-form";
import { Loading } from "../../cliente/_components/auth-shell";
import { t } from "../../cliente/_lib/text";
import { MfaPanel } from "../../interno/_components/console-forms";
import {
  requestMfaRecoveryAction,
  startPartnerEnrollmentAction,
  verifyPartnerTotpAction,
} from "../actions";
import { Notice, PartnerShell, card, when } from "../_components/partner-parts";

export const metadata: Metadata = { title: t(partnerB05.mfa.title) };

/**
 * R-G3-05: verificação TOTP obrigatória do parceiro activo. Inscrição na primeira vez, código nas
 * seguintes; pedido de reposição controlada (dispositivo perdido) com decisão central da KILVORA.
 * Esta é a única página do parceiro acessível com `aal1` (além do início e da candidatura).
 */
export default function PartnerMfaPage() {
  const m = partnerB05.mfa;
  return (
    <PartnerShell title={t(m.title)} intro={t(m.intro)}>
      <Suspense fallback={<Loading />}>
        <PartnerMfa />
      </Suspense>
    </PartnerShell>
  );
}

async function PartnerMfa() {
  if (!isPortalEnabled()) notFound();
  await requireClient();
  const m = partnerB05.mfa;
  const status = await getPartnerMfaStatus();
  if (!status.ok) return <FormMessage tone="error" message={t(status.error.message)} />;
  if (!status.value.entitled) return <Notice tone="info">{t(m.notEntitled)}</Notice>;
  if (status.value.aal2) {
    return (
      <div data-testid="pb-mfa-verificado">
        <Notice tone="info">{t(m.verified)}</Notice>
      </div>
    );
  }
  const factor = await getVerifiedTotpFactor();
  if (!factor.ok) return <FormMessage tone="error" message={t(m.unavailable)} />;
  const recovery = status.value.recovery;

  return (
    <div className="grid max-w-xl gap-8">
      <div className="border-border rounded-xl border p-6 sm:p-8" data-testid="pb-mfa">
        <MfaPanel
          verifiedFactorId={factor.value?.factorId ?? null}
          actions={{ start: startPartnerEnrollmentAction, verify: verifyPartnerTotpAction }}
          text={{
            enrollTitle: t(m.enrollTitle),
            enrollIntro: t(m.enrollIntro),
            start: t(m.start),
            secret: t(m.secret),
            qrAlt: t(m.qrAlt),
            verifyTitle: t(m.verifyTitle),
            code: t(m.code),
            verify: t(m.verify),
            sending: t(portalAuth.common.sending),
          }}
        />
      </div>
      {factor.value && (
        <section aria-labelledby="pb-mfa-reposicao" className={card}>
          <h2 id="pb-mfa-reposicao" className="text-lg font-semibold">
            {t(m.recoveryTitle)}
          </h2>
          {recovery ? (
            <p className="text-sm" data-testid="pb-mfa-reposicao-estado">
              {t(m.recoveryOpen)}: {t(pbRecoveryStatusLabels[recovery.status])} ·{" "}
              {t(pbRecoveryOriginLabels[recovery.origin])} · {when(recovery.createdAt)}
            </p>
          ) : (
            <>
              <p className="text-muted-foreground text-sm">{t(m.recoveryIntro)}</p>
              <ActionForm
                id="pb-mfa-pedido"
                action={requestMfaRecoveryAction}
                submit={t(m.recoverySubmit)}
                sending={t(portalAuth.common.sending)}
                variant="outline"
                fields={[
                  {
                    kind: "textarea",
                    name: "reason",
                    label: t(m.recoveryReason),
                    hint: t(partnerB05.common.reasonHint),
                    maxLength: 500,
                    required: true,
                  },
                ]}
              />
            </>
          )}
        </section>
      )}
    </div>
  );
}
