import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { portalAuth } from "@/content/portal-auth";
import {
  sdCategoryLabels,
  sdEventLabels,
  sdKindLabels,
  sdStatusLabels,
  support,
} from "@/content/support";
import { requireClient } from "@/lib/portal/dal";
import { getClientSupportTicket } from "@/services/portal/support";

import { ActionForm } from "../../_components/action-form";
import { Loading } from "../../_components/auth-shell";
import { PortalShell } from "../../_components/portal-shell";
import {
  AttachmentsBlocked,
  PriorityBadge,
  SupportStatusBadge,
  when,
} from "../../_components/support-parts";
import { portalPaths } from "../../_lib/paths";
import { t } from "../../_lib/text";
import {
  cancelSupportAction,
  confirmSupportAction,
  rateSupportAction,
  reopenSupportAction,
  replySupportAction,
} from "../../support-actions";

export const metadata: Metadata = { title: t(support.client.title) };

/** Rota dinâmica sem parâmetros conhecidos no build (como o detalhe de pedidos da A3). */
export const instant = false;

type Params = Promise<{ id: string }>;

type Labels = Readonly<Record<string, Parameters<typeof t>[0]>>;
const label = (labels: Labels, key: string | null) => (key ? t(labels[key] ?? key) : "");

/**
 * Detalhe de um pedido de suporte para o CLIENTE: sem equipa, responsável, nível, notas nem
 * indicadores internos (a RPC não os devolve). Pedido de outra organização, de outro membro sem
 * autorização (G1.R) ou inexistente → o mesmo «não encontrado» neutro.
 */
export default function SupportTicketPage({ params }: { params: Params }) {
  return (
    <Suspense
      fallback={
        <PortalShell title={t(support.client.title)}>
          <Loading />
        </PortalShell>
      }
    >
      <SupportTicket params={params} />
    </Suspense>
  );
}

async function SupportTicket({ params }: { params: Params }) {
  if (!isPortalEnabled()) notFound();
  await requireClient();
  const { id } = await params;
  const result = await getClientSupportTicket(id);
  if (!result.ok) {
    return (
      <PortalShell title={t(support.client.title)}>
        <FormMessage tone="error" message={t(result.error.message)} />
      </PortalShell>
    );
  }
  if (!result.value) notFound();
  const { ticket, messages, events } = result.value;
  const c = support.client;
  const common = support.common;
  const sending = t(portalAuth.common.sending);
  const hidden = { ticketId: ticket.id };

  return (
    <PortalShell title={ticket.subject}>
      <div className="grid max-w-4xl gap-8">
        <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">{t(common.reference)}</dt>
            <dd className="font-mono font-semibold" data-testid="sd-referencia">
              {ticket.reference}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t(common.status)}</dt>
            <dd data-testid="sd-estado">
              <SupportStatusBadge status={ticket.status} />
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t(common.priority)}</dt>
            <dd>
              <PriorityBadge priority={ticket.priority} />
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t(common.service)}</dt>
            <dd>{ticket.serviceName}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t(common.kind)}</dt>
            <dd>
              {label(sdKindLabels, ticket.kind)}
              {ticket.category && ` · ${label(sdCategoryLabels, ticket.category)}`}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t(common.created)}</dt>
            <dd>{when(ticket.createdAt)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              {ticket.firstRespondedAt ? t(c.firstResponded) : t(c.firstResponseDue)}
            </dt>
            <dd>{when(ticket.firstRespondedAt ?? ticket.firstResponseDueAt)}</dd>
          </div>
        </dl>
        <p className="text-muted-foreground text-xs">{t(common.slaNotice)}</p>

        <section aria-labelledby="sd-descricao" className="grid gap-3">
          <h2 id="sd-descricao" className="text-lg font-semibold">
            {t(common.description)}
          </h2>
          <p className="border-border rounded-lg border p-4 text-sm whitespace-pre-wrap">
            {ticket.description}
          </p>
        </section>

        {ticket.resolutionSummary && (
          <section
            aria-labelledby="sd-solucao"
            className="border-success bg-success/10 grid gap-3 rounded-xl border p-6"
          >
            <h2 id="sd-solucao" className="text-lg font-semibold">
              {t(c.solution)}
            </h2>
            <p className="text-sm whitespace-pre-wrap" data-testid="sd-solucao">
              {ticket.resolutionSummary}
            </p>
          </section>
        )}

        {ticket.canConfirm && (
          <section
            aria-labelledby="sd-confirmar"
            className="border-border grid gap-3 rounded-xl border p-6"
          >
            <h2 id="sd-confirmar" className="text-lg font-semibold">
              {t(c.confirmTitle)}
            </h2>
            <ActionForm
              id="sd-confirmar-form"
              action={confirmSupportAction}
              hidden={hidden}
              submit={t(c.confirmSubmit)}
              sending={sending}
            />
          </section>
        )}

        {ticket.canRate ? (
          <section
            aria-labelledby="sd-avaliar"
            className="border-border grid gap-3 rounded-xl border p-6"
          >
            <h2 id="sd-avaliar" className="text-lg font-semibold">
              {t(c.rateTitle)}
            </h2>
            <ActionForm
              id="sd-avaliar-form"
              action={rateSupportAction}
              hidden={hidden}
              submit={t(c.rateSubmit)}
              sending={sending}
              fields={[
                {
                  kind: "select",
                  name: "rating",
                  label: t(c.rating),
                  defaultValue: "5",
                  options: ["5", "4", "3", "2", "1"].map((value) => ({ value, label: value })),
                },
                {
                  kind: "textarea",
                  name: "comment",
                  label: t(c.comment),
                  maxLength: 1000,
                  rows: 3,
                },
              ]}
            />
          </section>
        ) : (
          ticket.rated && <p className="text-muted-foreground text-sm">{t(c.alreadyRated)}</p>
        )}

        <section aria-labelledby="sd-conversa" className="grid gap-4">
          <h2 id="sd-conversa" className="text-lg font-semibold">
            {t(c.messagesTitle)}
          </h2>
          {messages.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t(c.noMessages)}</p>
          ) : (
            <ol className="grid gap-3" data-testid="sd-mensagens">
              {messages.map((message) => (
                <li
                  key={message.id}
                  className={
                    message.fromStaff
                      ? "border-primary bg-primary/10 rounded-lg border p-4"
                      : "border-border rounded-lg border p-4"
                  }
                >
                  <p className="text-muted-foreground mb-2 text-xs">
                    {message.isOwn
                      ? t(c.you)
                      : message.fromStaff
                        ? t(c.team)
                        : (message.authorName ?? t(common.none))}{" "}
                    · {when(message.createdAt)}
                  </p>
                  <p className="text-sm whitespace-pre-wrap">{message.body}</p>
                </li>
              ))}
            </ol>
          )}
          {ticket.canReply && (
            <ActionForm
              id="sd-responder"
              action={replySupportAction}
              hidden={hidden}
              submit={t(c.replySubmit)}
              sending={sending}
              fields={[
                {
                  kind: "textarea",
                  name: "body",
                  label: t(c.replyLabel),
                  maxLength: 5000,
                  required: true,
                },
              ]}
            />
          )}
          <AttachmentsBlocked />
        </section>

        {ticket.canReopen && (
          <section
            aria-labelledby="sd-reabrir"
            className="border-border grid gap-3 rounded-xl border p-6"
          >
            <h2 id="sd-reabrir" className="text-lg font-semibold">
              {t(c.reopenTitle)}
            </h2>
            <ActionForm
              id="sd-reabrir-form"
              action={reopenSupportAction}
              hidden={hidden}
              submit={t(c.reopenSubmit)}
              sending={sending}
              variant="outline"
              fields={[
                {
                  kind: "textarea",
                  name: "reason",
                  label: t(common.reason),
                  hint: t(c.reopenHint),
                  maxLength: 1000,
                  required: true,
                },
              ]}
            />
          </section>
        )}

        {ticket.canCancel && (
          <details className="border-border grid gap-3 rounded-xl border p-6">
            <summary className="text-primary cursor-pointer text-sm font-semibold">
              {t(c.cancelTitle)}
            </summary>
            <ActionForm
              id="sd-cancelar"
              action={cancelSupportAction}
              hidden={hidden}
              submit={t(c.cancelSubmit)}
              sending={sending}
              variant="outline"
              fields={[
                {
                  kind: "textarea",
                  name: "reason",
                  label: t(common.reason),
                  maxLength: 1000,
                  required: true,
                },
              ]}
            />
          </details>
        )}

        <section aria-labelledby="sd-historico" className="grid gap-3">
          <h2 id="sd-historico" className="text-lg font-semibold">
            {t(c.historyTitle)}
          </h2>
          <ol className="divide-border divide-y text-sm">
            {events.map((event, index) => (
              <li key={`${event.createdAt}-${index}`} className="flex flex-wrap gap-3 py-2">
                <span className="text-muted-foreground">{when(event.createdAt)}</span>
                <span>
                  {label(sdEventLabels, event.type)}
                  {event.toStatus && ` → ${label(sdStatusLabels, event.toStatus)}`}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <Link
          href={portalPaths.support}
          className="text-primary text-sm font-semibold underline-offset-4 hover:underline"
        >
          {t(common.back)}
        </Link>
      </div>
    </PortalShell>
  );
}
