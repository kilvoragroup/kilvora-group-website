import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { site } from "@/config/site";
import { myKilvora } from "@/content/my-kilvora";
import { portalAuth } from "@/content/portal-auth";
import { formatDateTime } from "@/domain/portal/tickets";
import { requireClient } from "@/lib/portal/dal";
import { getActiveOrganization } from "@/services/portal/active-organization";
import { getServicesOverview } from "@/services/portal/my-kilvora";

import { ActionForm } from "../_components/action-form";
import { Loading } from "../_components/auth-shell";
import { OrganizationBar } from "../_components/organization-bar";
import { PortalShell } from "../_components/portal-shell";
import { portalPaths, ticketPath } from "../_lib/paths";
import { t } from "../_lib/text";
import { requestCapacityAction } from "../my-kilvora-actions";

export const metadata: Metadata = { title: t(myKilvora.services.title) };

/**
 * Serviços (KG-G1, CP02 + CP04): subscrições e capacidade da organização activa, catálogo e pedidos de
 * ampliação. Tudo SINTÉTICO — sem cobrança nem integração com HCM/Core/POS — e assinalado.
 */
export default function ServicesPage() {
  const s = myKilvora.services;
  return (
    <PortalShell title={t(s.title)} intro={t(s.intro)}>
      <Suspense fallback={<Loading />}>
        <Services />
      </Suspense>
    </PortalShell>
  );
}

const card = "border-border grid gap-4 rounded-xl border p-6";

function label<K extends string>(map: Readonly<Record<string, Parameters<typeof t>[0]>>, key: K) {
  const entry = map[key];
  return entry ? t(entry) : key;
}

async function Services() {
  if (!isPortalEnabled()) notFound();
  await requireClient();
  const context = await getActiveOrganization();
  if (!context.ok) return <FormMessage tone="error" message={t(context.error.message)} />;
  const { active } = context.value;
  const s = myKilvora.services;
  if (!active) return <OrganizationBar context={context.value} />;

  const isOwner = active.role === "titular";
  const result = await getServicesOverview(active.id, isOwner);
  if (!result.ok) {
    return (
      <div className="grid gap-6">
        <OrganizationBar context={context.value} />
        <FormMessage tone="error" message={t(result.error.message)} />
      </div>
    );
  }
  const { catalog, subscriptions, requests } = result.value;
  const sending = t(portalAuth.common.sending);

  return (
    <div className="grid max-w-4xl gap-8">
      <OrganizationBar context={context.value} />
      <p className="border-warning bg-warning/15 rounded-xl border p-4 text-sm">
        {t(s.syntheticNotice)}
      </p>

      <section aria-labelledby="subscricoes-titulo" className={card}>
        <h2 id="subscricoes-titulo" className="text-lg font-semibold">
          {t(s.subscriptionsTitle)}
        </h2>
        {subscriptions.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(s.noSubscriptions)}</p>
        ) : (
          <ul className="grid gap-4">
            {subscriptions.map((sub) => (
              <li key={sub.id} className="border-border grid gap-3 rounded-lg border p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">{sub.serviceName}</p>
                  <p className="text-muted-foreground text-sm">
                    {t(s.status)}: {label(s.subscriptionStatus, sub.status)}
                  </p>
                </div>
                <p className="text-sm">
                  {t(s.plan)}: {sub.plan} · {t(s.capacity)}: {sub.total} {sub.unit} ({sub.used}{" "}
                  {t(s.inUse)})
                </p>
                {sub.pendingRequest && <p className="text-sm font-semibold">{t(s.pending)}</p>}
                {isOwner && sub.status === "activa" && !sub.pendingRequest && (
                  <details className="grid gap-3">
                    <summary className="text-primary cursor-pointer text-sm font-semibold">
                      {t(s.requestTitle)}
                    </summary>
                    <ActionForm
                      id={`ampliar-${sub.id}`}
                      action={requestCapacityAction}
                      hidden={{ subscriptionId: sub.id }}
                      submit={t(s.requestSubmit)}
                      sending={sending}
                      fields={[
                        {
                          kind: "number",
                          name: "requestedTotal",
                          label: t(s.requestedTotal),
                          min: sub.total + 1,
                          max: 100000,
                          required: true,
                        },
                        {
                          kind: "textarea",
                          name: "justification",
                          label: t(s.justification),
                          hint: t(s.justificationHint),
                          maxLength: 1000,
                          required: true,
                        },
                      ]}
                    />
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
        {!isOwner && subscriptions.length > 0 && (
          <p className="text-muted-foreground text-sm">{t(s.requestOnlyOwner)}</p>
        )}
      </section>

      {isOwner && (
        <section aria-labelledby="ampliacoes-titulo" className={card}>
          <h2 id="ampliacoes-titulo" className="text-lg font-semibold">
            {t(s.requestsTitle)}
          </h2>
          {requests.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t(s.noRequests)}</p>
          ) : (
            <ul className="divide-border divide-y">
              {requests.map((request) => (
                <li
                  key={request.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <p>
                    <span className="font-semibold">{request.serviceName}</span>:{" "}
                    {request.currentTotal} → {request.requestedTotal} ·{" "}
                    {formatDateTime(request.createdAt, site.locale)}
                  </p>
                  <p className="flex items-center gap-3">
                    <span>{label(s.requestStatus, request.status)}</span>
                    <Link
                      href={ticketPath(request.ticketId)}
                      className="text-primary font-mono underline-offset-4 hover:underline"
                    >
                      {request.reference}
                    </Link>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="catalogo-titulo" className={card}>
        <h2 id="catalogo-titulo" className="text-lg font-semibold">
          {t(s.catalogTitle)}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {catalog.map((entry) => (
            <li key={entry.code} className="border-border rounded-lg border p-4">
              <p className="font-semibold">{entry.name}</p>
              <p className="text-muted-foreground text-sm">{entry.description}</p>
            </li>
          ))}
        </ul>
        <p className="text-sm">
          {t(s.catalogHint)}{" "}
          <Link
            href={portalPaths.newTicket}
            className="text-primary font-semibold underline-offset-4 hover:underline"
          >
            {t(myKilvora.support.cta)}
          </Link>
        </p>
      </section>
    </div>
  );
}
