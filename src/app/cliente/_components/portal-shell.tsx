import type { ReactNode } from "react";

import { buttonClasses } from "@/components/button";
import { WorkspaceShell } from "@/components/workspace-shell";
import { myKilvora } from "@/content/my-kilvora";
import { webPremium } from "@/content/web-premium";
import { portalClient, portalClientStatus, ticketStatusLabels } from "@/content/portal-client";
import type { TicketStatus } from "@/domain/portal/types";
import { cx } from "@/lib/cx";

import { signOutAction } from "../actions";
import { portalPaths } from "../_lib/paths";
import { t } from "../_lib/text";

/**
 * Enquadramento da área autenticada do cliente (A3): navegação, título, aviso «Em validação» e
 * conteúdo. Componente de servidor SEM leitura de sessão — cada página verifica o cliente na DAL
 * dentro do seu `<Suspense>`.
 */
export function PortalShell({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: ReactNode;
}) {
  const nav = portalClient.nav;
  const links = [
    { href: portalPaths.home, label: t(nav.tickets) },
    { href: portalPaths.newTicket, label: t(nav.newTicket) },
    { href: portalPaths.organization, label: t(nav.organization) },
    { href: portalPaths.services, label: t(nav.services) },
    { href: portalPaths.documents, label: t(nav.documents) },
    { href: portalPaths.notifications, label: t(nav.notifications) },
    { href: portalPaths.support, label: t(nav.support) },
    // WEB-PREMIUM-02: relacionamento, avaliações e Academy.
    { href: portalPaths.relationship, label: "Relacionamento" },
    { href: portalPaths.reviews, label: t(webPremium.clientReviews.title) },
    { href: portalPaths.academy, label: "Academy" },
    { href: portalPaths.account, label: t(nav.account) },
  ];
  return (
    <WorkspaceShell
      headingId="portal-titulo"
      brand={myKilvora.brand}
      navLabel={t(nav.label)}
      links={links}
      title={title}
      intro={intro}
      provisional={portalClientStatus === "provisorio"}
      signOut={
        // Saída só por POST (Server Action da A2).
        <form action={signOutAction}>
          <button type="submit" className={buttonClasses("outline", "sm")}>
            {t(nav.signOut)}
          </button>
        </form>
      }
    >
      {children}
    </WorkspaceShell>
  );
}

const STATUS_TONE: Readonly<Record<TicketStatus, string>> = {
  recebido: "border-border",
  em_analise: "border-primary",
  aguarda_cliente: "border-warning bg-warning/15",
  em_preparacao_proposta: "border-primary",
  proposta_enviada: "border-primary bg-primary/10",
  aceite: "border-success bg-success/10",
  concluido: "border-success bg-success/10",
  recusado: "border-danger bg-danger/10",
  cancelado: "border-border bg-muted",
};

export function StatusBadge({ status }: { status: TicketStatus }) {
  return (
    <span
      className={cx(
        "inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        STATUS_TONE[status],
      )}
    >
      {t(ticketStatusLabels[status])}
    </span>
  );
}
