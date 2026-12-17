import Link from "next/link";
import type { ReactNode } from "react";

import { buttonClasses } from "@/components/button";
import { Container } from "@/components/container";
import { site } from "@/config/site";
import { getContent } from "@/content";
import {
  partner,
  partnerBrand,
  partnerStatus,
  ptActorLabels,
  ptAgreementStatusLabels,
  ptConflictStatusLabels,
  ptEventLabels,
  ptPartnerStatusLabels,
  ptProposalStatusLabels,
  ptStageLabels,
} from "@/content/partner";
import { partnerB05 } from "@/content/partner-b05";
import { portalClient } from "@/content/portal-client";
import type { Text } from "@/content/types";
import type {
  PtAgreementStatus,
  PtConflictStatus,
  PtPartnerStatus,
  PtProposalStatus,
  PtStage,
} from "@/domain/portal/partner";
import { formatDateTime } from "@/domain/portal/tickets";
import { cx } from "@/lib/cx";
import type { PartnerEvent } from "@/services/portal/partner";

import { signOutAction } from "../../cliente/actions";
import { portalPaths } from "../../cliente/_lib/paths";
import { t } from "../../cliente/_lib/text";
import { partnerPaths } from "../_lib/paths";

/**
 * Peças do KILVORA PARTNER PORTAL (KG-G3), partilhadas com a consola comercial. Mesma identidade
 * visual G1/G2: só utilitários semânticos dos tokens; textos resolvidos no servidor.
 * Componentes de servidor SEM leitura de sessão.
 */

export const card = "border-border grid gap-4 rounded-xl border p-6";

const badge =
  "inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap";

const PARTNER_TONE: Readonly<Record<PtPartnerStatus, string>> = {
  pendente: "border-warning bg-warning/15",
  activo: "border-success bg-success/10",
  recusado: "border-border bg-muted",
  suspenso: "border-danger bg-danger/10",
  cessado: "border-border bg-muted",
};

export function PartnerStatusBadge({ status }: { status: PtPartnerStatus }) {
  return (
    <span className={cx(badge, PARTNER_TONE[status])} data-testid="estado-parceiro">
      {t(ptPartnerStatusLabels[status])}
    </span>
  );
}

const STAGE_TONE: Readonly<Record<PtStage, string>> = {
  identificada: "border-border",
  qualificada: "border-primary",
  em_negociacao: "border-primary bg-primary/10",
  ganha: "border-success bg-success/10",
  perdida: "border-border bg-muted",
  cancelada: "border-border bg-muted",
};

export function StageBadge({ stage }: { stage: PtStage }) {
  return <span className={cx(badge, STAGE_TONE[stage])}>{t(ptStageLabels[stage])}</span>;
}

const PROPOSAL_TONE: Readonly<Record<PtProposalStatus, string>> = {
  rascunho: "border-border",
  submetida: "border-warning bg-warning/15",
  aprovada: "border-success bg-success/10",
  recusada: "border-danger bg-danger/10",
  cancelada: "border-border bg-muted",
};

export function ProposalBadge({ status }: { status: PtProposalStatus }) {
  return (
    <span className={cx(badge, PROPOSAL_TONE[status])} data-testid="estado-proposta">
      {t(ptProposalStatusLabels[status])}
    </span>
  );
}

const AGREEMENT_TONE: Readonly<Record<PtAgreementStatus, string>> = {
  registado: "border-warning bg-warning/15",
  aprovado: "border-success bg-success/10",
  recusado: "border-danger bg-danger/10",
  substituido: "border-border bg-muted",
  revogado: "border-border bg-muted",
};

export function AgreementBadge({ status }: { status: PtAgreementStatus }) {
  return (
    <span className={cx(badge, AGREEMENT_TONE[status])}>{t(ptAgreementStatusLabels[status])}</span>
  );
}

export function ConflictBadge({ status }: { status: PtConflictStatus }) {
  return (
    <span
      className={cx(badge, status === "aberto" ? "border-warning bg-warning/15" : "border-border")}
    >
      {t(ptConflictStatusLabels[status])}
    </span>
  );
}

export function when(iso: string | null): string {
  return iso ? formatDateTime(iso, site.locale) : "—";
}

/** Montante na moeda indicada (AOA/BRL), sem arredondamentos além das 2 casas da base. */
export function money(value: number | null, currency: string): string {
  if (value === null) return "—";
  try {
    return new Intl.NumberFormat(site.locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

type Labels = Readonly<Record<string, Text>>;
export const label = (labels: Labels, key: string | null) => (key ? t(labels[key] ?? key) : "—");

/** Histórico append-only (PP08). `showReason` só na consola comercial. */
export function EventList({
  events,
  stageLabels,
  showReason = false,
}: {
  events: readonly PartnerEvent[];
  stageLabels?: Labels;
  showReason?: boolean;
}) {
  if (events.length === 0) {
    return <p className="text-muted-foreground text-sm">{t(partner.common.none)}</p>;
  }
  return (
    <ol className="divide-border divide-y text-sm" data-testid="historico">
      {events.map((event, index) => (
        <li key={`${event.createdAt}-${index}`} className="grid gap-1 py-2">
          <p>
            <span className="font-semibold">{label(ptEventLabels, event.kind)}</span>
            {event.to && stageLabels && (
              <span className="text-muted-foreground"> → {label(stageLabels, event.to)}</span>
            )}
          </p>
          <p className="text-muted-foreground text-xs">
            {label(ptActorLabels, event.actorRole)} · {when(event.createdAt)}
          </p>
          {showReason && event.reason && <p className="text-xs">{event.reason}</p>}
        </li>
      ))}
    </ol>
  );
}

export function Notice({
  children,
  tone = "warning",
}: {
  children: ReactNode;
  tone?: "warning" | "info";
}) {
  return (
    <p
      className={cx(
        "rounded-xl border p-4 text-sm",
        tone === "warning" ? "border-warning bg-warning/15" : "border-border bg-muted",
      )}
    >
      {children}
    </p>
  );
}

/** Parceiro sem acesso comercial (pendente, recusado, suspenso, cessado ou sem registo). */
export function InactiveNotice() {
  return (
    <div className="grid max-w-3xl gap-3" data-testid="pt-sem-acesso">
      <Notice>{t(partner.common.inactiveAccess)}</Notice>
      <Link
        href={partnerPaths.home}
        className="text-primary text-sm font-semibold underline-offset-4 hover:underline"
      >
        {t(partner.common.seeStatus)}
      </Link>
    </div>
  );
}

export function DocumentsAsMetadata() {
  return (
    <p
      data-testid="anexos-bloqueados"
      className="border-warning bg-warning/15 rounded-xl border p-4 text-sm"
    >
      {t(partner.common.attachmentsBlocked)}
    </p>
  );
}

/**
 * Enquadramento do Partner Portal: navegação própria (rota `/parceiro`), título e aviso
 * «Em validação» (DP-G3 aprovadas, textos por fornecer).
 */
export function PartnerShell({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: ReactNode;
}) {
  const { common } = getContent();
  const nav = partner.nav;
  const links = [
    { href: partnerPaths.home, label: t(nav.home) },
    { href: partnerPaths.portfolio, label: t(nav.portfolio) },
    { href: partnerPaths.opportunities, label: t(nav.opportunities) },
    { href: partnerPaths.prices, label: t(nav.prices) },
    { href: partnerPaths.agreements, label: t(nav.agreements) },
    { href: partnerPaths.commissions, label: t(partnerB05.nav.commissions) },
    { href: partnerPaths.library, label: t(partnerB05.nav.library) },
    { href: partnerPaths.demos, label: t(partnerB05.nav.demos) },
    { href: partnerPaths.support, label: t(partnerB05.nav.support) },
    { href: partnerPaths.mfa, label: t(partnerB05.nav.mfa) },
    { href: portalPaths.home, label: t(nav.clientArea) },
  ];
  return (
    <section aria-labelledby="parceiro-titulo" className="py-section">
      <Container>
        <nav
          aria-label={t(nav.label)}
          className="border-border mb-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-b pb-4"
        >
          <p className="text-primary text-sm font-bold tracking-wide">{partnerBrand}</p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
            {links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-primary underline-offset-4 hover:underline">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          <form action={signOutAction} className="ml-auto">
            <button type="submit" className={buttonClasses("outline", "sm")}>
              {t(portalClient.nav.signOut)}
            </button>
          </form>
        </nav>
        <header className="mb-8 max-w-3xl">
          <h1 id="parceiro-titulo" className="text-heading font-semibold text-balance">
            {title}
          </h1>
          {intro && <p className="text-muted-foreground mt-3 text-pretty">{intro}</p>}
          {partnerStatus === "provisorio" && (
            <p className="border-warning bg-warning/15 mt-4 inline-flex rounded-full border px-3 py-1 text-xs font-semibold">
              {common.inValidation}
            </p>
          )}
        </header>
        {children}
      </Container>
    </section>
  );
}
