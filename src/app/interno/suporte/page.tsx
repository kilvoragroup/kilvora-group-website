import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { portalAuth } from "@/content/portal-auth";
import { sdQueueLabels, support } from "@/content/support";
import { SD_QUEUE_VIEWS, queueViewOf } from "@/domain/portal/support";
import { cx } from "@/lib/cx";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { listSupportNotifications } from "@/services/portal/support";
import {
  type Dashboard,
  getAgentContext,
  getDashboard,
  listQueue,
} from "@/services/portal/support-agent";

import { ActionForm } from "../../cliente/_components/action-form";
import { Loading } from "../../cliente/_components/auth-shell";
import {
  PriorityBadge,
  SlaBadge,
  SupportNotifications,
  SupportStatusBadge,
  when,
} from "../../cliente/_components/support-parts";
import { type SearchParams, firstParam, t } from "../../cliente/_lib/text";
import { ConsoleShell } from "../_components/console-shell";
import { staffSupportPath, supportPaths } from "../_lib/paths";
import { agentNotificationsReadAction, slaScanAction } from "../support-actions";

export const metadata: Metadata = { title: t(support.agent.title) };

/**
 * Agent Workspace (KG-G2): filas por vista, indicadores no âmbito do agente, monitorização SLA
 * (gestão) e notificações internas. Pessoal com `aal2` verificado na DAL; o papel de suporte é
 * verificado pela base (`sd_agent_context`): sem papel → «sem acesso», sem dados.
 */
export default function SupportQueuePage({ searchParams }: { searchParams: SearchParams }) {
  const a = support.agent;
  return (
    <ConsoleShell title={t(a.title)} intro={t(a.intro)}>
      <Suspense fallback={<Loading />}>
        <SupportQueue searchParams={searchParams} />
      </Suspense>
    </ConsoleShell>
  );
}

const card = "border-border grid gap-4 rounded-xl border p-6";
const minutes = (value: number | null) => (value === null ? "—" : `${Math.round(value)} min`);
const pct = (value: number | null) => (value === null ? "—" : `${value}%`);

function DashboardView({ d }: { d: Dashboard }) {
  const a = support.agent;
  const items: [string, string][] = [
    [t(a.backlog), String(d.backlog)],
    [t(a.overdue), String(d.openOverdue)],
    [t(a.firstResponse), `${minutes(d.firstResponse.median)} / ${minutes(d.firstResponse.p90)}`],
    [t(a.resolution), `${minutes(d.resolution.median)} / ${minutes(d.resolution.p90)}`],
    [t(a.slaCompliance), `${pct(d.sla.pct)} (${d.sla.met} ${t(a.ofEligible)} ${d.sla.eligible})`],
    [t(a.csat), `${pct(d.csat.pct)} (${d.csat.positive} ${t(a.ofEligible)} ${d.csat.responses})`],
    [
      t(a.responseRate),
      `${pct(d.csat.rate)} (${d.csat.responses} ${t(a.ofEligible)} ${d.csat.eligible})`,
    ],
  ];
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="sd-indicadores">
      {items.map(([label, value]) => (
        <div key={label} className="border-border rounded-lg border p-4">
          <dt className="text-muted-foreground text-xs">{label}</dt>
          <dd className="text-lg font-semibold">{value}</dd>
        </div>
      ))}
      <div className="border-border rounded-lg border p-4">
        <dt className="text-muted-foreground text-xs">{t(a.byPriority)}</dt>
        <dd className="text-sm font-semibold">
          {["P1", "P2", "P3", "P4"].map((p) => `${p}: ${d.byPriority[p] ?? 0}`).join(" · ")}
        </dd>
      </div>
    </dl>
  );
}

async function SupportQueue({ searchParams }: { searchParams: SearchParams }) {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const a = support.agent;
  const common = support.common;
  const context = await getAgentContext();
  if (!context.ok) return <FormMessage tone="error" message={t(context.error.message)} />;
  if (!context.value) return <FormMessage tone="error" message={t(a.noAccess)} />;
  const agent = context.value;
  const view = queueViewOf(firstParam((await searchParams).vista));
  const [queue, dashboard, notifications] = await Promise.all([
    listQueue(view),
    getDashboard(),
    listSupportNotifications(),
  ]);

  return (
    <div className="grid gap-8">
      <p className="text-sm" data-testid="sd-contexto">
        {t(a.level)}: N{agent.level}
        {agent.isManager && ` (${t(a.manager)})`} · {t(a.teams)}:{" "}
        {agent.teams.length > 0 ? agent.teams.map((team) => team.name).join(", ") : t(common.none)}
        {" · "}
        <Link
          href={supportPaths.knowledge}
          className="text-primary font-semibold underline-offset-4 hover:underline"
        >
          {t(common.kbTitle)}
        </Link>
        {agent.isConfigAdmin && (
          <>
            {" · "}
            <Link
              href={supportPaths.configuration}
              className="text-primary font-semibold underline-offset-4 hover:underline"
            >
              {t(support.config.title)}
            </Link>
          </>
        )}
      </p>

      <section aria-labelledby="sd-fila" className={card}>
        <h2 id="sd-fila" className="text-lg font-semibold">
          {t(sdQueueLabels[view])}
        </h2>
        <nav aria-label={t(a.title)} className="flex flex-wrap gap-2">
          {SD_QUEUE_VIEWS.map((option) => (
            <Link
              key={option}
              href={`${supportPaths.queue}?vista=${option}`}
              aria-current={option === view ? "page" : undefined}
              className={cx(
                "rounded-full border px-3 py-1 text-sm",
                option === view ? "border-primary bg-primary/10 font-semibold" : "border-border",
              )}
            >
              {t(sdQueueLabels[option])}
            </Link>
          ))}
        </nav>
        {!queue.ok ? (
          <FormMessage tone="error" message={t(queue.error.message)} />
        ) : queue.value.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(a.queueEmpty)}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" data-testid="sd-fila-tabela">
              <thead className="text-muted-foreground">
                <tr>
                  {[
                    common.reference,
                    common.subject,
                    a.account,
                    common.priority,
                    common.status,
                    a.team,
                    a.assignee,
                    a.due,
                    a.sla,
                  ].map((heading, index) => (
                    <th key={index} scope="col" className="py-2 pr-4 font-medium">
                      {t(heading)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {queue.value.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 pr-4">
                      <Link
                        href={staffSupportPath(item.id)}
                        className="text-primary font-mono underline-offset-4 hover:underline"
                      >
                        {item.reference}
                      </Link>
                    </td>
                    <td className="py-2 pr-4">{item.subject}</td>
                    <td className="py-2 pr-4">{item.accountName}</td>
                    <td className="py-2 pr-4">
                      <PriorityBadge priority={item.priority} />
                      {!item.priorityValidated && (
                        <span className="text-danger block text-xs">{t(a.toValidate)}</span>
                      )}
                    </td>
                    <td className="py-2 pr-4">
                      <SupportStatusBadge status={item.status} />
                    </td>
                    <td className="py-2 pr-4">
                      {item.teamName ?? t(a.noTeam)} · N{item.supportLevel}
                    </td>
                    <td className="py-2 pr-4">{item.assigneeName ?? t(a.unassigned)}</td>
                    <td className="py-2 pr-4">{when(item.dueAt)}</td>
                    <td className="py-2">
                      <SlaBadge state={item.slaState} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {agent.isManager && (
        <section aria-labelledby="sd-monitorizacao" className={card}>
          <h2 id="sd-monitorizacao" className="text-lg font-semibold">
            {t(a.scanTitle)}
          </h2>
          <p className="text-muted-foreground text-sm">{t(a.scanHint)}</p>
          <ActionForm
            id="sd-monitorizar"
            action={slaScanAction}
            submit={t(a.scanSubmit)}
            sending={t(portalAuth.common.sending)}
            variant="outline"
            inline
          />
        </section>
      )}

      <section aria-labelledby="sd-indicadores-titulo" className={card}>
        <h2 id="sd-indicadores-titulo" className="text-lg font-semibold">
          {t(a.dashboardTitle)}
        </h2>
        <p className="text-muted-foreground text-sm">{t(a.dashboardScope)}</p>
        {dashboard.ok ? (
          <DashboardView d={dashboard.value} />
        ) : (
          <FormMessage tone="error" message={t(dashboard.error.message)} />
        )}
      </section>

      <SupportNotifications
        result={notifications}
        pathOf={staffSupportPath}
        markAction={agentNotificationsReadAction}
      />
    </div>
  );
}
