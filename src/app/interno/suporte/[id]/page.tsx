import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { portalAuth } from "@/content/portal-auth";
import {
  sdCategoryLabels,
  sdEventLabels,
  sdImpactLabels,
  sdKindLabels,
  sdStatusLabels,
  sdTierLabels,
  sdUrgencyLabels,
  support,
} from "@/content/support";
import { SD_DONE_STATUSES, SD_IMPACTS, SD_PRIORITIES, SD_URGENCIES } from "@/domain/portal/support";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { getStaffSupportTicket } from "@/services/portal/support-agent";

import { ActionForm } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import {
  AttachmentsBlocked,
  PriorityBadge,
  SupportStatusBadge,
  when,
} from "../../../cliente/_components/support-parts";
import { t } from "../../../cliente/_lib/text";
import { ConsoleShell } from "../../_components/console-shell";
import { supportPaths } from "../../_lib/paths";
import {
  agentReplyAction,
  assignAction,
  closeAction,
  escalateAction,
  linkAction,
  noteAction,
  resolveAction,
  staffCancelAction,
  staffReopenAction,
  triageAction,
  workStatusAction,
} from "../../support-actions";

export const metadata: Metadata = { title: t(support.agent.detailTitle) };

export const instant = false;

type Params = Promise<{ id: string }>;
type Labels = Readonly<Record<string, Parameters<typeof t>[0]>>;
const label = (labels: Labels, key: string | null) => (key ? t(labels[key] ?? key) : "—");
const options = (list: readonly string[], labels: Labels) =>
  list.map((value) => ({ value, label: t(labels[value] ?? value) }));

/**
 * Detalhe de um pedido no Agent Workspace (KG-G2): dados internos, SLA em minutos úteis,
 * cronologia pública e interna, e as operações que o agente pode fazer. As acções só aparecem
 * quando a base indica `can_work`; a RPC volta sempre a decidir (nível, equipa, versão).
 */
export default function StaffSupportTicketPage({ params }: { params: Params }) {
  return (
    <Suspense
      fallback={
        <ConsoleShell title={t(support.agent.detailTitle)}>
          <Loading />
        </ConsoleShell>
      }
    >
      <StaffSupportTicket params={params} />
    </Suspense>
  );
}

function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-border grid gap-3 rounded-xl border p-6">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

async function StaffSupportTicket({ params }: { params: Params }) {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const { id } = await params;
  const result = await getStaffSupportTicket(id);
  const a = support.agent;
  const common = support.common;
  if (!result.ok) {
    return (
      <ConsoleShell title={t(a.detailTitle)}>
        <FormMessage tone="error" message={t(result.error.message)} />
      </ConsoleShell>
    );
  }
  if (!result.value) notFound();
  const { ticket, timeline, agents, teams } = result.value;
  const sending = t(portalAuth.common.sending);
  const hidden = { ticketId: ticket.id, version: String(ticket.version) };
  const done = SD_DONE_STATUSES.includes(ticket.status);
  const work = ticket.canWork;
  const remaining = (value: number | null, breached: boolean) =>
    `${value === null ? "" : `${value} ${t(a.remaining)}`}${breached ? ` · ${t(a.breached)}` : ""}`;

  return (
    <ConsoleShell title={ticket.subject}>
      <div className="grid max-w-5xl gap-8">
        <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-3" data-testid="sd-ficha">
          <Fact term={t(common.reference)}>
            <span className="font-mono font-semibold">{ticket.reference}</span>
          </Fact>
          <Fact term={t(common.status)}>
            <SupportStatusBadge status={ticket.status} />
          </Fact>
          <Fact term={t(common.priority)}>
            <PriorityBadge priority={ticket.priority} />
            {!ticket.priorityValidated && (
              <span className="text-danger ml-2 text-xs">{t(a.toValidate)}</span>
            )}
          </Fact>
          <Fact term={t(a.account)}>{ticket.accountName}</Fact>
          <Fact term={t(a.requester)}>{ticket.requesterName ?? t(common.none)}</Fact>
          <Fact term={t(common.service)}>{ticket.serviceName}</Fact>
          <Fact term={t(common.kind)}>
            {label(sdKindLabels, ticket.kind)}
            {ticket.category && ` · ${label(sdCategoryLabels, ticket.category)}`}
          </Fact>
          <Fact term={`${t(common.impact)} / ${t(common.urgency)}`}>
            {ticket.impact} / {ticket.urgency}
          </Fact>
          <Fact term={`${t(a.team)} · ${t(a.level)}`}>
            {ticket.teamName ?? t(a.noTeam)} · N{ticket.supportLevel}
          </Fact>
          <Fact term={t(a.assignee)}>{ticket.assigneeName ?? t(a.unassigned)}</Fact>
          <Fact term={`${t(a.tier)} · ${t(a.policy)} · ${t(a.calendar)}`}>
            {label(sdTierLabels, ticket.tier)} · v{ticket.policyVersion ?? "?"} ·{" "}
            {ticket.calendarCode}
          </Fact>
          <Fact term={t(a.cycle)}>{ticket.cycle}</Fact>
          <Fact term={t(a.firstResponseDue)}>
            {ticket.firstRespondedAt
              ? `${when(ticket.firstRespondedAt)}${ticket.firstResponseBreached ? ` · ${t(a.breached)}` : ""}`
              : `${when(ticket.firstResponseDueAt)} ${remaining(ticket.firstResponseRemaining, ticket.firstResponseBreached)}`}
          </Fact>
          <Fact term={t(a.resolutionDue)}>
            {ticket.resolutionDueAt
              ? `${when(ticket.resolutionDueAt)} ${remaining(ticket.resolutionRemaining, ticket.resolutionBreached)}${ticket.pausedAt ? ` · ${t(a.paused)}` : ""}`
              : t(support.config.notDefined)}
          </Fact>
          {ticket.parentReference && <Fact term={t(a.parent)}>{ticket.parentReference}</Fact>}
          {ticket.surveyRating !== null && (
            <Fact term={t(a.csatRating)}>{ticket.surveyRating}/5</Fact>
          )}
          <Fact term={t(a.version)}>{ticket.version}</Fact>
        </dl>

        <Panel id="sd-agente-descricao" title={t(common.description)}>
          <p className="text-sm whitespace-pre-wrap">{ticket.description}</p>
          {ticket.resolutionSummary && (
            <p className="border-success bg-success/10 rounded-lg border p-4 text-sm whitespace-pre-wrap">
              {ticket.resolutionSummary}
            </p>
          )}
        </Panel>

        {!work && <FormMessage tone="error" message={t(a.readOnly)} />}

        {work && !done && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel id="sd-triagem" title={t(a.triageTitle)}>
              <ActionForm
                id="sd-triagem-form"
                action={triageAction}
                hidden={hidden}
                submit={t(a.triageSubmit)}
                sending={sending}
                fields={[
                  {
                    kind: "select",
                    name: "impact",
                    label: t(common.impact),
                    defaultValue: ticket.impact,
                    options: options(SD_IMPACTS, sdImpactLabels),
                  },
                  {
                    kind: "select",
                    name: "urgency",
                    label: t(common.urgency),
                    defaultValue: ticket.urgency,
                    options: options(SD_URGENCIES, sdUrgencyLabels),
                  },
                  {
                    kind: "select",
                    name: "priority",
                    label: t(common.priority),
                    hint: t(a.priorityHint),
                    options: [
                      { value: "", label: t(a.matrix) },
                      ...SD_PRIORITIES.map((p) => ({ value: p, label: p })),
                    ],
                  },
                  {
                    kind: "textarea",
                    name: "reason",
                    label: t(common.reason),
                    maxLength: 1000,
                    rows: 2,
                  },
                ]}
              />
            </Panel>

            <Panel id="sd-atribuicao" title={t(a.assignTitle)}>
              <p className="text-muted-foreground text-sm">{t(a.assignHint)}</p>
              <ActionForm
                id="sd-atribuir"
                action={assignAction}
                hidden={hidden}
                submit={t(a.assignSubmit)}
                sending={sending}
                fields={[
                  {
                    kind: "select",
                    name: "teamId",
                    label: t(a.team),
                    defaultValue: ticket.teamId ?? "",
                    options: [
                      { value: ticket.teamId ?? "", label: t(a.keepTeam) },
                      ...teams
                        .filter(
                          (team) =>
                            team.id !== ticket.teamId &&
                            (team.product === ticket.product || team.product === "geral"),
                        )
                        .map((team) => ({ value: team.id, label: team.name })),
                    ],
                  },
                  {
                    kind: "select",
                    name: "assigneeId",
                    label: t(a.assignee),
                    defaultValue: ticket.assigneeId ?? "",
                    options: [
                      { value: "", label: t(a.noAssignee) },
                      ...agents.map((agent) => ({ value: agent.id, label: agent.name })),
                    ],
                  },
                  {
                    kind: "textarea",
                    name: "reason",
                    label: t(common.reason),
                    maxLength: 1000,
                    rows: 2,
                  },
                ]}
              />
            </Panel>

            <Panel id="sd-trabalho" title={t(a.statusTitle)}>
              {ticket.status === "atribuido" && (
                <ActionForm
                  id="sd-iniciar"
                  action={workStatusAction}
                  hidden={{ ...hidden, to: "em_tratamento" }}
                  submit={t(a.startSubmit)}
                  sending={sending}
                  inline
                />
              )}
              {ticket.status === "em_tratamento" && (
                <ActionForm
                  id="sd-aguardar"
                  action={workStatusAction}
                  hidden={{ ...hidden, to: "em_espera" }}
                  submit={t(a.waitSubmit)}
                  sending={sending}
                  variant="outline"
                  fields={[
                    {
                      kind: "textarea",
                      name: "reason",
                      label: t(common.reason),
                      maxLength: 1000,
                      rows: 2,
                      required: true,
                    },
                  ]}
                />
              )}
              {ticket.status === "em_espera" && (
                <ActionForm
                  id="sd-retomar"
                  action={workStatusAction}
                  hidden={{ ...hidden, to: "em_tratamento" }}
                  submit={t(a.resumeSubmit)}
                  sending={sending}
                  inline
                />
              )}
            </Panel>

            {ticket.supportLevel < 4 && (
              <Panel id="sd-escalonar" title={t(a.escalateTitle)}>
                <p className="text-muted-foreground text-sm">{t(a.escalateHint)}</p>
                <ActionForm
                  id="sd-escalonar-form"
                  action={escalateAction}
                  hidden={hidden}
                  submit={t(a.escalateSubmit)}
                  sending={sending}
                  variant="outline"
                  fields={[
                    {
                      kind: "select",
                      name: "level",
                      label: t(a.level),
                      options: [2, 3, 4]
                        .filter((level) => level > ticket.supportLevel)
                        .map((level) => ({ value: String(level), label: `N${level}` })),
                    },
                    {
                      kind: "textarea",
                      name: "reason",
                      label: t(common.reason),
                      maxLength: 1000,
                      rows: 2,
                      required: true,
                    },
                  ]}
                />
              </Panel>
            )}

            {(ticket.status === "em_tratamento" || ticket.status === "em_espera") && (
              <Panel id="sd-resolver" title={t(a.resolveTitle)}>
                <p className="text-muted-foreground text-sm">{t(a.resolveHint)}</p>
                <ActionForm
                  id="sd-resolver-form"
                  action={resolveAction}
                  hidden={hidden}
                  submit={t(a.resolveSubmit)}
                  sending={sending}
                  fields={[
                    {
                      kind: "textarea",
                      name: "solution",
                      label: t(support.client.solution),
                      maxLength: 5000,
                      required: true,
                    },
                  ]}
                />
              </Panel>
            )}

            {ticket.kind === "incidente" && !ticket.parentReference && (
              <Panel id="sd-ligar" title={t(a.linkTitle)}>
                <ActionForm
                  id="sd-ligar-form"
                  action={linkAction}
                  hidden={{ ticketId: ticket.id }}
                  submit={t(a.linkSubmit)}
                  sending={sending}
                  variant="outline"
                  fields={[
                    {
                      kind: "text",
                      name: "parentId",
                      label: t(a.parent),
                      hint: t(a.linkHint),
                      maxLength: 36,
                      required: true,
                    },
                    {
                      kind: "textarea",
                      name: "reason",
                      label: t(common.reason),
                      maxLength: 1000,
                      rows: 2,
                    },
                  ]}
                />
              </Panel>
            )}
          </div>
        )}

        {work && ticket.status === "resolvido" && (
          <Panel id="sd-encerrar" title={t(a.closeSubmit)}>
            <ActionForm
              id="sd-encerrar-form"
              action={closeAction}
              hidden={hidden}
              submit={t(a.closeSubmit)}
              sending={sending}
              inline
            />
          </Panel>
        )}

        {work && (ticket.status === "resolvido" || ticket.status === "encerrado") && (
          <Panel id="sd-agente-reabrir" title={t(a.reopenTitle)}>
            <ActionForm
              id="sd-agente-reabrir-form"
              action={staffReopenAction}
              hidden={{ ticketId: ticket.id }}
              submit={t(a.reopenSubmit)}
              sending={sending}
              variant="outline"
              fields={[
                {
                  kind: "textarea",
                  name: "reason",
                  label: t(common.reason),
                  maxLength: 1000,
                  rows: 2,
                  required: true,
                },
              ]}
            />
          </Panel>
        )}

        {ticket.status !== "encerrado" && ticket.status !== "cancelado" && work && (
          <Panel id="sd-agente-resposta" title={t(a.replyTitle)}>
            <p className="text-muted-foreground text-sm">{t(a.replyHint)}</p>
            <ActionForm
              id="sd-agente-responder"
              action={agentReplyAction}
              hidden={{ ticketId: ticket.id }}
              submit={t(a.replySubmit)}
              sending={sending}
              fields={[
                {
                  kind: "textarea",
                  name: "body",
                  label: t(a.replyTitle),
                  maxLength: 5000,
                  required: true,
                },
              ]}
            />
            <AttachmentsBlocked />
          </Panel>
        )}

        <Panel id="sd-nota" title={t(a.noteTitle)}>
          <p className="text-muted-foreground text-sm">{t(a.noteHint)}</p>
          <ActionForm
            id="sd-nota-form"
            action={noteAction}
            hidden={{ ticketId: ticket.id }}
            submit={t(a.noteSubmit)}
            sending={sending}
            variant="outline"
            fields={[
              {
                kind: "textarea",
                name: "body",
                label: t(a.noteTitle),
                maxLength: 5000,
                required: true,
              },
            ]}
          />
        </Panel>

        {ticket.isManager && !done && (
          <details className="border-border grid gap-3 rounded-xl border p-6">
            <summary className="text-primary cursor-pointer text-sm font-semibold">
              {t(a.cancelTitle)}
            </summary>
            <ActionForm
              id="sd-agente-cancelar"
              action={staffCancelAction}
              hidden={{ ticketId: ticket.id }}
              submit={t(a.cancelSubmit)}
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

        <Panel id="sd-cronologia" title={t(a.timelineTitle)}>
          <ol className="grid gap-3" data-testid="sd-cronologia">
            {timeline.map((entry) => (
              <li
                key={`${entry.entry}-${entry.id}`}
                className={
                  entry.entry === "nota"
                    ? "border-warning bg-warning/15 rounded-lg border p-3 text-sm"
                    : entry.entry === "mensagem"
                      ? "border-primary rounded-lg border p-3 text-sm"
                      : "border-border rounded-lg border p-3 text-sm"
                }
              >
                <p className="text-muted-foreground text-xs">
                  {when(entry.createdAt)} · {entry.actorName ?? t(common.none)} ·{" "}
                  {entry.visibility === "interno" ? t(a.internal) : t(a.publicLabel)}
                </p>
                {entry.entry === "evento" ? (
                  <p>
                    {label(sdEventLabels, entry.eventType)}
                    {entry.toStatus && ` → ${label(sdStatusLabels, entry.toStatus)}`}
                    {entry.reason && ` — ${entry.reason}`}
                  </p>
                ) : (
                  <p className="whitespace-pre-wrap">{entry.body}</p>
                )}
              </li>
            ))}
          </ol>
        </Panel>

        <Link
          href={supportPaths.queue}
          className="text-primary text-sm font-semibold underline-offset-4 hover:underline"
        >
          {t(common.back)}
        </Link>
      </div>
    </ConsoleShell>
  );
}
