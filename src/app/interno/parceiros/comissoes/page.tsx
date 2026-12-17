import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner } from "@/content/partner";
import {
  partnerB05,
  pbCommissionStatusLabels,
  pbProductLabels,
  pbRuleSetStatusLabels,
} from "@/content/partner-b05";
import { portalAuth } from "@/content/portal-auth";
import { PB_CURRENCIES, PB_PRODUCTS } from "@/domain/portal/partner-b05";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { listCommissions, listRuleSets } from "@/services/portal/partner-b05";

import { ActionForm } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import { Notice, card, label, money, when } from "../../../parceiro/_components/partner-parts";
import { ConsoleShell } from "../../_components/console-shell";
import {
  addRuleLineAction,
  approveCommissionAction,
  approveRuleSetAction,
  calculateCommissionAction,
  createRuleSetAction,
  removeRuleLineAction,
  voidCommissionAction,
} from "../../partner-actions";
import { PartnerAdminNav } from "../_parts";

export const metadata: Metadata = { title: t(partnerB05.admin.commissions.title) };

/**
 * PP05 (consola comercial): regras versionadas por moeda (AOA/BRL independentes) e comissões
 * DEMONSTRATIVAS. Quem prepara (rascunho ou apuramento) não aprova; a base volta a impor a
 * segregação. Sem pagamentos, sem reconhecimento de dívida, sem valores reais.
 */
export default function AdminCommissionsPage() {
  const c = partnerB05.admin.commissions;
  return (
    <ConsoleShell title={t(c.title)} intro={t(c.intro)}>
      <Suspense fallback={<Loading />}>
        <AdminCommissions />
      </Suspense>
    </ConsoleShell>
  );
}

async function AdminCommissions() {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const [sets, commissions] = await Promise.all([listRuleSets(), listCommissions(null)]);
  if (!sets.ok) {
    if (sets.error.kind === "not_found") notFound();
    return <FormMessage tone="error" message={t(sets.error.message)} />;
  }
  const c = partnerB05.admin.commissions;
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
    <div className="grid max-w-6xl gap-8">
      <PartnerAdminNav />
      <Notice>{t(c.noRealValues)}</Notice>

      <section aria-labelledby="pb-regras" className={card}>
        <h2 id="pb-regras" className="text-lg font-semibold">
          {t(c.ruleSets)}
        </h2>
        <ActionForm
          id="pb-regras-novo"
          action={createRuleSetAction}
          submit={t(c.create)}
          sending={sending}
          variant="outline"
          inline
          fields={[
            {
              kind: "select",
              name: "currency",
              label: t(common.currency),
              options: PB_CURRENCIES.map((code) => ({ value: code, label: code })),
            },
            { kind: "text", name: "notes", label: t(c.notes), maxLength: 500 },
          ]}
        />
        <ul className="grid gap-4" data-testid="pb-conjuntos">
          {sets.value.map((set) => (
            <li key={set.id} className="border-border grid gap-3 rounded-lg border p-4">
              <p className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-semibold">
                  {set.currency} · {t(c.ruleVersion)}
                  {set.version}
                </span>
                <span>{t(pbRuleSetStatusLabels[set.status])}</span>
              </p>
              {set.notes && <p className="text-muted-foreground text-sm">{set.notes}</p>}
              <table className="w-full text-left text-sm">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-1 pr-4">{t(c.scope)}</th>
                    <th className="py-1 pr-4">{t(c.tierMin)}</th>
                    <th className="py-1 pr-4">{t(c.ratePct)}</th>
                    <th className="py-1" />
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {set.lines.map((line) => (
                    <tr key={line.id}>
                      <td className="py-1 pr-4">
                        {line.serviceCode ??
                          (line.product ? label(pbProductLabels, line.product) : t(c.generic))}
                      </td>
                      <td className="py-1 pr-4">{money(line.tierMin, set.currency)}</td>
                      <td className="py-1 pr-4">{line.ratePct} %</td>
                      <td className="py-1">
                        {set.status === "rascunho" && (
                          <ActionForm
                            id={`pb-regra-remover-${line.id}`}
                            action={removeRuleLineAction}
                            hidden={{ id: line.id }}
                            submit={t(c.removeLine)}
                            sending={sending}
                            variant="outline"
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {set.status === "rascunho" && (
                <>
                  <ActionForm
                    id={`pb-regra-nova-${set.id}`}
                    action={addRuleLineAction}
                    hidden={{ id: set.id }}
                    submit={t(c.addLine)}
                    sending={sending}
                    variant="outline"
                    fields={[
                      {
                        kind: "select",
                        name: "product",
                        label: t(c.productOptional),
                        options: [
                          { value: "", label: "—" },
                          ...PB_PRODUCTS.map((code) => ({
                            value: code,
                            label: t(pbProductLabels[code]),
                          })),
                        ],
                      },
                      { kind: "text", name: "serviceCode", label: t(c.serviceCode), maxLength: 40 },
                      { kind: "text", name: "tierMin", label: t(c.tierMin), maxLength: 16 },
                      {
                        kind: "text",
                        name: "ratePct",
                        label: t(c.ratePct),
                        maxLength: 6,
                        required: true,
                      },
                    ]}
                  />
                  {set.preparedBySelf ? (
                    <p className="text-muted-foreground text-sm">{t(c.preparedBySelf)}</p>
                  ) : (
                    <ActionForm
                      id={`pb-regras-aprovar-${set.id}`}
                      action={approveRuleSetAction}
                      hidden={{ id: set.id }}
                      submit={t(c.approve)}
                      sending={sending}
                      fields={[reasonField]}
                    />
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="pb-comissoes-admin" className={card}>
        <h2 id="pb-comissoes-admin" className="text-lg font-semibold">
          {t(c.commissions)}
        </h2>
        {!commissions.ok ? (
          <FormMessage tone="error" message={t(commissions.error.message)} />
        ) : commissions.value.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(common.none)}</p>
        ) : (
          <ul className="grid gap-4" data-testid="pb-comissoes-admin">
            {commissions.value.map((row) => (
              <li key={row.id} className="border-border grid gap-2 rounded-lg border p-4 text-sm">
                <p className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    {row.proposalReference} · {row.partnerName}
                  </span>
                  <span>{t(pbCommissionStatusLabels[row.status])}</span>
                </p>
                <p className="text-muted-foreground">
                  {t(partnerB05.commissions.netEligible)}: {money(row.netEligible, row.currency)} ·{" "}
                  {t(partnerB05.commissions.amount)}: {money(row.amount, row.currency)}
                  {row.ruleSetVersion != null
                    ? ` · ${t(c.ruleVersion)}${row.ruleSetVersion}`
                    : ""}{" "}
                  · {when(row.createdAt)}
                </p>
                <div className="flex flex-wrap gap-4">
                  {row.status === "por_apurar" && (
                    <ActionForm
                      id={`pb-comissao-apurar-${row.id}`}
                      action={calculateCommissionAction}
                      hidden={{ id: row.id, version: String(row.version) }}
                      submit={t(c.calculate)}
                      sending={sending}
                      variant="outline"
                    />
                  )}
                  {row.status === "apurada" && !row.preparedBySelf && (
                    <ActionForm
                      id={`pb-comissao-aprovar-${row.id}`}
                      action={approveCommissionAction}
                      hidden={{ id: row.id, version: String(row.version) }}
                      submit={t(c.approveCommission)}
                      sending={sending}
                      fields={[reasonField]}
                    />
                  )}
                  {row.status !== "anulada" && (
                    <ActionForm
                      id={`pb-comissao-anular-${row.id}`}
                      action={voidCommissionAction}
                      hidden={{ id: row.id, version: String(row.version) }}
                      submit={t(c.void)}
                      sending={sending}
                      variant="outline"
                      fields={[reasonField]}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
