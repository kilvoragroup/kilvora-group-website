import Link from "next/link";

import { FormMessage } from "@/components/form-message";
import { site } from "@/config/site";
import { portalAuth } from "@/content/portal-auth";
import { sdNotificationLabels, sdSlaStateLabels, sdStatusLabels, support } from "@/content/support";
import type { SdSlaState, SdStatus } from "@/domain/portal/support";
import { formatDateTime } from "@/domain/portal/tickets";
import { cx } from "@/lib/cx";
import type { Outcome } from "@/services/portal/client-portal";
import type { SupportNotification } from "@/services/portal/support";

import type { PortalFormState } from "../_lib/portal-form-state";
import { t } from "../_lib/text";
import { ActionForm } from "./action-form";

/**
 * Peças comuns do Service Desk (KG-G2) para o portal do cliente e o Agent Workspace.
 * Só utilitários semânticos dos tokens; textos resolvidos no servidor.
 */

const badge =
  "inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap";

const STATUS_TONE: Readonly<Record<SdStatus, string>> = {
  aberto: "border-border",
  triagem: "border-primary",
  atribuido: "border-primary",
  em_tratamento: "border-primary bg-primary/10",
  em_espera: "border-warning bg-warning/15",
  resolvido: "border-success bg-success/10",
  encerrado: "border-border bg-muted",
  cancelado: "border-border bg-muted",
};

export function SupportStatusBadge({ status }: { status: SdStatus }) {
  return <span className={cx(badge, STATUS_TONE[status])}>{t(sdStatusLabels[status])}</span>;
}

const PRIORITY_TONE: Readonly<Record<string, string>> = {
  P1: "border-danger bg-danger/10",
  P2: "border-warning bg-warning/15",
  P3: "border-primary",
  P4: "border-border",
};

export function PriorityBadge({ priority }: { priority: string }) {
  return <span className={cx(badge, PRIORITY_TONE[priority] ?? "border-border")}>{priority}</span>;
}

const SLA_TONE: Readonly<Record<SdSlaState, string>> = {
  ok: "border-success",
  aviso: "border-warning bg-warning/15",
  vencido: "border-danger bg-danger/10",
  violado: "border-danger bg-danger/10",
  cumprido: "border-success bg-success/10",
};

export function SlaBadge({ state }: { state: SdSlaState }) {
  return <span className={cx(badge, SLA_TONE[state])}>{t(sdSlaStateLabels[state])}</span>;
}

export function AttachmentsBlocked() {
  return (
    <p
      data-testid="anexos-bloqueados"
      className="border-warning bg-warning/15 rounded-xl border p-4 text-sm"
    >
      {t(support.common.attachmentsBlocked)}
    </p>
  );
}

export function when(iso: string | null): string {
  return iso ? formatDateTime(iso, site.locale) : t(support.common.none);
}

type ServerAction = (previous: PortalFormState, formData: FormData) => Promise<PortalFormState>;

/** Caixa de notificações internas do suporte (sem e-mail). */
export function SupportNotifications({
  result,
  pathOf,
  markAction,
}: {
  result: Outcome<SupportNotification[]>;
  pathOf: (ticketId: string) => string;
  markAction: ServerAction;
}) {
  const c = support.common;
  return (
    <section
      aria-labelledby="sd-notificacoes"
      className="border-border grid gap-4 rounded-xl border p-6"
    >
      <h2 id="sd-notificacoes" className="text-lg font-semibold">
        {t(c.notificationsTitle)}
      </h2>
      {!result.ok ? (
        <FormMessage tone="error" message={t(result.error.message)} />
      ) : result.value.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t(c.noNotifications)}</p>
      ) : (
        <>
          <ul className="divide-border divide-y" data-testid="sd-notificacoes-lista">
            {result.value.map((item) => {
              const label =
                (sdNotificationLabels as Record<string, Parameters<typeof t>[0]>)[item.kind] ??
                item.kind;
              return (
                <li key={item.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                  <span className={item.unread ? "font-semibold" : undefined}>{t(label)}</span>
                  {item.ticketId && item.reference && (
                    <Link
                      href={pathOf(item.ticketId)}
                      className="text-primary font-mono underline-offset-4 hover:underline"
                    >
                      {item.reference}
                    </Link>
                  )}
                  <span className="text-muted-foreground">{when(item.createdAt)}</span>
                  {item.unread && (
                    <span className="border-primary rounded-full border px-2 text-xs">
                      {t(c.unread)}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {result.value.some((item) => item.unread) && (
            <ActionForm
              id="sd-marcar-lidas"
              action={markAction}
              submit={t(c.markRead)}
              sending={t(portalAuth.common.sending)}
              variant="outline"
              inline
            />
          )}
        </>
      )}
    </section>
  );
}
