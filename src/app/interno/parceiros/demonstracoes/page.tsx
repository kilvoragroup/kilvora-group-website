import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner } from "@/content/partner";
import { partnerB05, pbDemoStatusLabels, pbProductLabels } from "@/content/partner-b05";
import { portalAuth } from "@/content/portal-auth";
import { PB_PRODUCTS } from "@/domain/portal/partner-b05";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { listAdminDemos, listDemoEnvs } from "@/services/portal/partner-b05";

import { ActionForm } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import { card, label, when } from "../../../parceiro/_components/partner-parts";
import { ConsoleShell } from "../../_components/console-shell";
import {
  completeDemoAction,
  refuseDemoAction,
  scheduleDemoAction,
  upsertDemoEnvAction,
} from "../../partner-actions";
import { PartnerAdminNav } from "../_parts";

export const metadata: Metadata = { title: t(partnerB05.admin.demos.title) };

/**
 * PP07 (consola comercial): agendamento controlado de demonstrações. Os ambientes são SINTÉTICOS
 * (a base recusa outros) e só a administração com MFA os autoriza; a base valida o produto e o
 * estado activo do ambiente em cada agendamento.
 */
export default function AdminDemosPage() {
  const d = partnerB05.admin.demos;
  return (
    <ConsoleShell title={t(d.title)} intro={t(d.intro)}>
      <Suspense fallback={<Loading />}>
        <AdminDemos />
      </Suspense>
    </ConsoleShell>
  );
}

async function AdminDemos() {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const [envs, demos] = await Promise.all([listDemoEnvs(), listAdminDemos(null)]);
  if (!demos.ok) {
    if (demos.error.kind === "not_found") notFound();
    return <FormMessage tone="error" message={t(demos.error.message)} />;
  }
  const d = partnerB05.admin.demos;
  const b5 = partnerB05.common;
  const common = partner.common;
  const sending = t(portalAuth.common.sending);
  const environments = envs.ok ? envs.value : [];
  const reasonField = {
    kind: "text" as const,
    name: "reason",
    label: t(common.reason),
    hint: t(b5.reasonHint),
    maxLength: 500,
    required: true,
  };

  return (
    <div className="grid max-w-6xl gap-8">
      <PartnerAdminNav />
      <section aria-labelledby="pb-ambientes" className={card}>
        <h2 id="pb-ambientes" className="text-lg font-semibold">
          {t(d.envs)}
        </h2>
        <p className="text-muted-foreground text-sm">{t(d.adminOnly)}</p>
        <ul className="divide-border divide-y text-sm" data-testid="pb-ambientes">
          {environments.map((env) => (
            <li key={env.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span className="font-semibold">
                {env.code} · {env.name} · {label(pbProductLabels, env.product)}
              </span>
              <span className="text-muted-foreground break-all">
                {env.url} · {env.synthetic ? t(b5.synthetic) : "—"} ·{" "}
                {env.active ? t(b5.active) : t(b5.inactive)}
              </span>
            </li>
          ))}
        </ul>
        <ActionForm
          id="pb-ambiente"
          action={upsertDemoEnvAction}
          submit={t(d.saveEnv)}
          sending={sending}
          variant="outline"
          fields={[
            { kind: "text", name: "code", label: t(d.envCode), maxLength: 40, required: true },
            { kind: "text", name: "name", label: t(d.envName), maxLength: 120, required: true },
            {
              kind: "select",
              name: "product",
              label: t(partnerB05.demos.product),
              options: PB_PRODUCTS.map((code) => ({
                value: code,
                label: t(pbProductLabels[code]),
              })),
            },
            { kind: "text", name: "url", label: t(d.envUrl), maxLength: 500, required: true },
            {
              kind: "select",
              name: "active",
              label: t(d.envActive),
              options: [
                { value: "sim", label: t(b5.yes) },
                { value: "nao", label: t(b5.no) },
              ],
            },
          ]}
        />
      </section>

      <section aria-labelledby="pb-pedidos-demo" className={card}>
        <h2 id="pb-pedidos-demo" className="text-lg font-semibold">
          {t(d.requests)}
        </h2>
        {demos.value.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(common.none)}</p>
        ) : (
          <ul className="grid gap-4" data-testid="pb-demos-admin">
            {demos.value.map((demo) => {
              const eligible = environments.filter((e) => e.active && e.product === demo.product);
              return (
                <li
                  key={demo.id}
                  className="border-border grid gap-2 rounded-lg border p-4 text-sm"
                >
                  <p className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      {demo.partnerName} · {label(pbProductLabels, demo.product)}
                    </span>
                    <span>{t(pbDemoStatusLabels[demo.status])}</span>
                  </p>
                  <p className="text-muted-foreground">
                    {when(demo.preferredAt)}
                    {demo.notes ? ` · ${demo.notes}` : ""}
                    {demo.scheduledAt ? ` · ${when(demo.scheduledAt)}` : ""}
                    {demo.environment ? ` · ${demo.environment}` : ""}
                  </p>
                  <div className="flex flex-wrap gap-4">
                    {demo.status === "pedido" && eligible.length > 0 && (
                      <ActionForm
                        id={`pb-demo-agendar-${demo.id}`}
                        action={scheduleDemoAction}
                        hidden={{ id: demo.id, version: String(demo.version) }}
                        submit={t(d.schedule)}
                        sending={sending}
                        fields={[
                          {
                            kind: "select",
                            name: "envId",
                            label: t(d.environment),
                            options: eligible.map((e) => ({ value: e.id, label: e.name })),
                          },
                          {
                            kind: "datetime-local",
                            name: "scheduledAt",
                            label: t(d.scheduledAt),
                            required: true,
                          },
                        ]}
                      />
                    )}
                    {demo.status === "pedido" && (
                      <ActionForm
                        id={`pb-demo-recusar-${demo.id}`}
                        action={refuseDemoAction}
                        hidden={{ id: demo.id, version: String(demo.version) }}
                        submit={t(d.refuse)}
                        sending={sending}
                        variant="outline"
                        fields={[reasonField]}
                      />
                    )}
                    {demo.status === "agendado" && (
                      <ActionForm
                        id={`pb-demo-realizada-${demo.id}`}
                        action={completeDemoAction}
                        hidden={{ id: demo.id, version: String(demo.version) }}
                        submit={t(d.complete)}
                        sending={sending}
                        variant="outline"
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
