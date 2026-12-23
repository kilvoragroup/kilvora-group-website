import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { commercialHcm, wcCountryLabels, wcPeriodLabels } from "@/content/commercial-hcm";
import { portalAuth } from "@/content/portal-auth";
import { WC_COUNTRIES, WC_PERIODS, demoDefaultsFrom } from "@/domain/portal/commercial-hcm";
import { requireClient } from "@/lib/portal/dal";
import { getActiveOrganization } from "@/services/portal/active-organization";

import { ActionForm } from "../_components/action-form";
import { Loading } from "../_components/auth-shell";
import { OrganizationBar } from "../_components/organization-bar";
import { PortalShell } from "../_components/portal-shell";
import { requestDemoAction } from "../commercial-actions";
import { portalPaths } from "../_lib/paths";
import { type SearchParams, t } from "../_lib/text";

export const metadata: Metadata = { title: t(commercialHcm.demo.title) };

/**
 * Pedido de DEMO do Kilvora HCM (WC.INT-HCM). Só cliente autenticado e vinculado: o pedido é
 * criado na organização activa (resolvida no servidor) como pedido comercial G1 `acesso_demo`,
 * com referência, limites e histórico do G1, e a DEMO fica a ser gerida pela consola comercial.
 *
 * Percurso simplificado: sem sessão → entrada com regresso a este formulário; país e
 * colaboradores pré-preenchidos (organização activa ou simulador); mensagem opcional.
 */
export default function DemoRequestPage({ searchParams }: { searchParams: SearchParams }) {
  const s = commercialHcm.demo;
  return (
    <PortalShell title={t(s.title)} intro={t(s.intro)}>
      <Suspense fallback={<Loading />}>
        <DemoRequest searchParams={searchParams} />
      </Suspense>
    </PortalShell>
  );
}

async function DemoRequest({ searchParams }: { searchParams: SearchParams }) {
  if (!isPortalEnabled()) notFound();
  const defaults = demoDefaultsFrom(await searchParams);
  const query = new URLSearchParams();
  if (defaults.country) query.set("mercado", defaults.country);
  if (defaults.employees) query.set("colaboradores", defaults.employees);
  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  await requireClient(`${portalPaths.demo}${suffix}`);
  const context = await getActiveOrganization();
  if (!context.ok) return <FormMessage tone="error" message={t(context.error.message)} />;
  if (!context.value.active) return <OrganizationBar context={context.value} />;
  const s = commercialHcm.demo;
  const country = defaults.country ?? (context.value.active.country === "BR" ? "BR" : "AO");

  return (
    <div className="grid max-w-3xl gap-6">
      <OrganizationBar context={context.value} />
      <div className="border-border rounded-xl border p-6 sm:p-8">
        <ActionForm
          id="wc-demo"
          action={requestDemoAction}
          submit={t(s.submit)}
          sending={t(portalAuth.common.sending)}
          fields={[
            {
              kind: "select",
              name: "country",
              label: t(s.country),
              defaultValue: country,
              options: WC_COUNTRIES.map((code) => ({
                value: code,
                label: t(wcCountryLabels[code]),
              })),
            },
            {
              kind: "number",
              name: "employees",
              label: t(s.employees),
              hint: t(s.employeesHint),
              min: 1,
              max: 100000,
              required: true,
              defaultValue: defaults.employees ?? undefined,
            },
            {
              kind: "select",
              name: "period",
              label: t(s.period),
              defaultValue: "indiferente",
              options: WC_PERIODS.map((code) => ({ value: code, label: t(wcPeriodLabels[code]) })),
            },
            {
              kind: "date",
              name: "preferredFrom",
              label: t(s.preferredFrom),
              hint: t(s.preferredFromHint),
            },
            {
              kind: "textarea",
              name: "message",
              label: t(s.message),
              hint: t(s.messageHint),
              maxLength: 2000,
            },
          ]}
        />
      </div>
    </div>
  );
}
