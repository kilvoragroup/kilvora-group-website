import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { partner } from "@/content/partner";
import { partnerB05 } from "@/content/partner-b05";
import { portalAuth } from "@/content/portal-auth";
import {
  sdCategoryLabels,
  sdImpactLabels,
  sdKindLabels,
  sdStatusLabels,
  sdUrgencyLabels,
  support,
} from "@/content/support";
import { SD_CATEGORIES, SD_IMPACTS, SD_KINDS, SD_URGENCIES } from "@/domain/portal/support";
import { listMySupport } from "@/services/portal/partner-b05";
import { listSupportServices } from "@/services/portal/support";

import { ActionForm } from "../../cliente/_components/action-form";
import { Loading } from "../../cliente/_components/auth-shell";
import { AttachmentsBlocked } from "../../cliente/_components/support-parts";
import { supportTicketPath } from "../../cliente/_lib/paths";
import { t } from "../../cliente/_lib/text";
import { openPartnerSupportAction } from "../actions";
import { InactiveNotice, PartnerShell, card, label, when } from "../_components/partner-parts";
import { requirePartnerSession } from "../_lib/partner-gate";

export const metadata: Metadata = { title: t(partnerB05.support.title) };

const options = (
  list: readonly string[],
  labels: Readonly<Record<string, Parameters<typeof t>[0]>>,
) => list.map((value) => ({ value, label: t(labels[value] ?? value) }));

/**
 * PP07: suporte do parceiro integrado no KILVORA SERVICE DESK (G2). O pedido é aberto na
 * organização de que o parceiro é titular (nunca escolhida no formulário); cada parceiro vê só os
 * seus pedidos. Anexos bloqueados; a conversa segue na área de cliente.
 */
export default function PartnerSupportPage() {
  const s = partnerB05.support;
  return (
    <PartnerShell title={t(s.title)} intro={t(s.intro)}>
      <Suspense fallback={<Loading />}>
        <PartnerSupport />
      </Suspense>
    </PartnerShell>
  );
}

async function PartnerSupport() {
  if (!isPortalEnabled()) notFound();
  await requirePartnerSession();
  const [tickets, services] = await Promise.all([listMySupport(), listSupportServices()]);
  if (!tickets.ok) return <FormMessage tone="error" message={t(tickets.error.message)} />;
  if (tickets.value === null) return <InactiveNotice />;
  const s = partnerB05.support;
  const c = support.client;
  const common = support.common;

  return (
    <div className="grid max-w-4xl gap-8">
      <section aria-labelledby="pb-suporte-novo" className={card}>
        <h2 id="pb-suporte-novo" className="text-lg font-semibold">
          {t(s.newTitle)}
        </h2>
        <AttachmentsBlocked />
        {services.ok ? (
          <ActionForm
            id="pb-suporte-pedido"
            action={openPartnerSupportAction}
            hidden={{ idempotencyKey: crypto.randomUUID() }}
            submit={t(s.submit)}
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
                options: options(SD_IMPACTS, sdImpactLabels),
              },
              {
                kind: "select",
                name: "urgency",
                label: t(common.urgency),
                options: options(SD_URGENCIES, sdUrgencyLabels),
              },
            ]}
          />
        ) : (
          <FormMessage tone="error" message={t(services.error.message)} />
        )}
      </section>

      <section aria-labelledby="pb-suporte-meus" className={card}>
        <h2 id="pb-suporte-meus" className="text-lg font-semibold">
          {t(s.mine)}
        </h2>
        <p className="text-muted-foreground text-sm">{t(s.followUp)}</p>
        {tickets.value.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(partner.common.none)}</p>
        ) : (
          <ul className="divide-border divide-y text-sm" data-testid="pb-suporte">
            {tickets.value.map((ticket) => (
              <li
                key={ticket.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <Link
                  href={supportTicketPath(ticket.id)}
                  className="text-primary font-semibold underline-offset-4 hover:underline"
                >
                  {ticket.reference}
                </Link>
                <span>{ticket.subject}</span>
                <span className="text-muted-foreground text-xs">
                  {label(sdStatusLabels, ticket.status)} · {when(ticket.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
