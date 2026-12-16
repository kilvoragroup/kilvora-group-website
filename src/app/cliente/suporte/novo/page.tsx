import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { portalAuth } from "@/content/portal-auth";
import {
  sdCategoryLabels,
  sdImpactLabels,
  sdKindLabels,
  sdUrgencyLabels,
  support,
} from "@/content/support";
import { SD_CATEGORIES, SD_IMPACTS, SD_KINDS, SD_URGENCIES } from "@/domain/portal/support";
import { requireClient } from "@/lib/portal/dal";
import { getActiveOrganization } from "@/services/portal/active-organization";
import { listSupportServices } from "@/services/portal/support";

import { ActionForm } from "../../_components/action-form";
import { Loading } from "../../_components/auth-shell";
import { OrganizationBar } from "../../_components/organization-bar";
import { PortalShell } from "../../_components/portal-shell";
import { AttachmentsBlocked } from "../../_components/support-parts";
import { portalPaths } from "../../_lib/paths";
import { t } from "../../_lib/text";
import { createSupportTicketAction } from "../../support-actions";

export const metadata: Metadata = { title: t(support.client.newTitle) };

/**
 * Abertura de pedido de suporte (KG-G2, RF03): serviço do catálogo, incidente/solicitação,
 * impacto × urgência (a base calcula a prioridade e o prazo SLA). Chave de idempotência gerada no
 * servidor por apresentação do formulário: um duplo envio devolve o mesmo pedido.
 */
export default function NewSupportTicketPage() {
  const c = support.client;
  return (
    <PortalShell title={t(c.newTitle)} intro={t(c.newIntro)}>
      <Suspense fallback={<Loading />}>
        <NewSupportTicket />
      </Suspense>
    </PortalShell>
  );
}

const options = (
  list: readonly string[],
  labels: Readonly<Record<string, Parameters<typeof t>[0]>>,
) => list.map((value) => ({ value, label: t(labels[value] ?? value) }));

async function NewSupportTicket() {
  if (!isPortalEnabled()) notFound();
  await requireClient();
  const context = await getActiveOrganization();
  if (!context.ok) return <FormMessage tone="error" message={t(context.error.message)} />;
  if (!context.value.active) return <OrganizationBar context={context.value} />;
  const services = await listSupportServices();
  if (!services.ok) return <FormMessage tone="error" message={t(services.error.message)} />;
  const c = support.client;
  const common = support.common;

  return (
    <div className="grid max-w-3xl gap-6">
      <OrganizationBar context={context.value} />
      <AttachmentsBlocked />
      <p className="text-muted-foreground text-sm">{t(common.slaNotice)}</p>
      <p className="text-sm" data-testid="sd-encaminhamento-comercial">
        {t(c.commercialHint)}{" "}
        <Link href={portalPaths.newTicket} className="text-primary font-semibold underline">
          {t(c.commercialLink)}
        </Link>
      </p>
      <ActionForm
        id="sd-novo-pedido"
        action={createSupportTicketAction}
        hidden={{ idempotencyKey: crypto.randomUUID() }}
        submit={t(c.submit)}
        sending={t(portalAuth.common.sending)}
        fields={[
          {
            kind: "select",
            name: "serviceCode",
            label: t(common.service),
            options: services.value.map((service) => ({
              value: service.code,
              label: service.name,
            })),
          },
          {
            kind: "select",
            name: "kind",
            label: t(common.kind),
            options: options(SD_KINDS, sdKindLabels),
          },
          {
            kind: "select",
            name: "category",
            label: t(common.category),
            hint: t(c.categoryHint),
            options: [
              { value: "", label: t(c.noCategory) },
              ...options(SD_CATEGORIES, sdCategoryLabels),
            ],
          },
          {
            kind: "text",
            name: "subject",
            label: t(common.subject),
            maxLength: 160,
            required: true,
          },
          {
            kind: "textarea",
            name: "description",
            label: t(common.description),
            maxLength: 5000,
            rows: 6,
            required: true,
          },
          {
            kind: "select",
            name: "impact",
            label: t(common.impact),
            defaultValue: "medio",
            options: options(SD_IMPACTS, sdImpactLabels),
          },
          {
            kind: "select",
            name: "urgency",
            label: t(common.urgency),
            defaultValue: "media",
            options: options(SD_URGENCIES, sdUrgencyLabels),
          },
        ]}
      />
      <Link
        href={portalPaths.support}
        className="text-primary text-sm font-semibold underline-offset-4 hover:underline"
      >
        {t(common.back)}
      </Link>
    </div>
  );
}
