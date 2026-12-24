import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { buttonClasses } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { site } from "@/config/site";
import { portalAuth } from "@/content/portal-auth";
import { portalClient, ticketTypeLabels } from "@/content/portal-client";
import { myKilvora } from "@/content/my-kilvora";
import { formatDateTime } from "@/domain/portal/tickets";
import type { Viewer } from "@/domain/portal/types";
import { requireClientEntry } from "@/lib/portal/dal";
import { getActiveOrganization } from "@/services/portal/active-organization";
import { listClientTickets } from "@/services/portal/client-portal";
import { listMyInvitations, listNotifications } from "@/services/portal/my-kilvora";

import { EntryLoading, StaffAccountNotice } from "./_components/staff-account-notice";
import { OrganizationBar } from "./_components/organization-bar";
import { PortalShell, StatusBadge } from "./_components/portal-shell";
import { portalPaths, ticketPath } from "./_lib/paths";
import { t } from "./_lib/text";

export const metadata: Metadata = { title: t(portalClient.home.title) };

/**
 * Início MY KILVORA (A3 + KG-G1): organização activa, resumo e pedidos da organização activa.
 * A sessão é lida atrás de `<Suspense>` e verificada na DAL (`requireClientEntry`): sem sessão →
 * entrada; conta interna activa → orientação para a consola (R1); outro perfil não cliente ou
 * inactivo → «não encontrado» neutro. A lista vem da RLS.
 */
export default function ClientHomePage() {
  return (
    <Suspense fallback={<EntryLoading />}>
      <ClientEntry />
    </Suspense>
  );
}

/**
 * R2: o enquadramento do portal (navegação lateral, título) só é desenhado DEPOIS de o perfil ser
 * conhecido, para que uma conta interna nunca veja menus de cliente.
 */
async function ClientEntry() {
  // Layout e página são renderizados em paralelo: a barreira repete-se antes da sessão.
  if (!isPortalEnabled()) notFound();
  const viewer = await requireClientEntry();
  if (viewer === "staff_account") return <StaffAccountNotice />;
  const s = portalClient.home;
  return (
    <PortalShell title={t(s.title)} intro={t(s.intro)}>
      <ClientTickets viewer={viewer} />
    </PortalShell>
  );
}

async function ClientTickets({ viewer }: { viewer: Viewer }) {
  const context = await getActiveOrganization();
  if (!context.ok) return <FormMessage tone="error" message={t(context.error.message)} />;
  const active = context.value.active;
  const [result, invitations, notifications] = await Promise.all([
    active ? listClientTickets(active.id) : Promise.resolve(null),
    listMyInvitations(),
    listNotifications(50),
  ]);
  const s = portalClient.home;
  const m = myKilvora.home;
  const name = viewer.profile.fullName;
  const summary = [
    { label: t(m.organizations), value: String(context.value.organizations.length) },
    {
      label: t(m.invitations),
      value: invitations.ok ? String(invitations.value.length) : "—",
      href: invitations.ok && invitations.value.length > 0 ? portalPaths.organization : undefined,
    },
    {
      label: t(m.unread),
      value: notifications.ok ? String(notifications.value.filter((n) => n.unread).length) : "—",
      href: portalPaths.notifications,
    },
  ];

  return (
    <div className="grid gap-6">
      <OrganizationBar context={context.value} />
      <section aria-labelledby="resumo-titulo" className="grid gap-3">
        <h2 id="resumo-titulo" className="sr-only">
          {t(m.summaryTitle)}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {summary.map((item) => (
            <li key={item.label} className="border-border rounded-xl border p-4">
              <p className="text-muted-foreground text-sm">{item.label}</p>
              {item.href ? (
                <Link
                  href={item.href}
                  className="text-primary text-2xl font-semibold underline-offset-4 hover:underline"
                >
                  {item.value}
                </Link>
              ) : (
                <p className="text-2xl font-semibold">{item.value}</p>
              )}
            </li>
          ))}
        </ul>
      </section>
      <div className="flex flex-wrap items-center gap-4">
        {name && (
          <p className="text-sm">
            {t(portalAuth.home.signedInAs)} <strong>{name}</strong>
          </p>
        )}
        <Link href={portalPaths.newTicket} className={buttonClasses("primary", "md", "ml-auto")}>
          {t(portalClient.nav.newTicket)}
        </Link>
      </div>

      {active?.role === "membro" && (
        <p className="text-muted-foreground text-sm">
          {t(myKilvora.organization.memberTicketsNotice)}
        </p>
      )}

      {!result ? (
        <p className="text-muted-foreground">{t(myKilvora.common.noActiveOrganization)}</p>
      ) : !result.ok ? (
        <FormMessage tone="error" message={t(result.error.message)} />
      ) : result.value.length === 0 ? (
        <p className="text-muted-foreground">{t(s.empty)}</p>
      ) : (
        <ul className="divide-border border-border divide-y rounded-xl border">
          {result.value.map((ticket) => (
            <li key={ticket.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="grid gap-1">
                <Link
                  href={ticketPath(ticket.id)}
                  className="text-primary font-semibold underline-offset-4 hover:underline"
                >
                  {ticket.subject}
                </Link>
                <p className="text-muted-foreground text-sm">
                  <span className="font-mono">{ticket.reference}</span> ·{" "}
                  {t(ticketTypeLabels[ticket.type])} · {t(s.updated)}:{" "}
                  {formatDateTime(ticket.updatedAt, site.locale)}
                </p>
              </div>
              <StatusBadge status={ticket.status} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
