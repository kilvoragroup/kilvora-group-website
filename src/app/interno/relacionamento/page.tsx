import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { site } from "@/config/site";
import {
  feedbackKindLabels,
  feedbackProductLabels,
  feedbackStatusLabels,
  priorityLabels,
  webPremium,
} from "@/content/web-premium";
import { formatDateTime } from "@/domain/portal/tickets";
import { FEEDBACK_STATUSES, type FeedbackStatus } from "@/domain/web/premium";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { adminFeedback } from "@/services/web/premium";

import { Loading } from "../../cliente/_components/auth-shell";
import { firstParam, type SearchParams, t } from "../../cliente/_lib/text";
import { ConsoleShell } from "../_components/console-shell";
import { staffRelationshipPath, webAdminPaths } from "../_lib/paths";

export const metadata: Metadata = { title: t(webPremium.admin.sections.feedback) };

/**
 * Fila de reclamações, sugestões, elogios e pedidos de informação (WEB-PREMIUM-02). Acesso da
 * equipa de suporte (agentes do Service Desk ou admin, aal2), decidido pela base; sem papel, 404.
 */
export default function RelationshipQueuePage({ searchParams }: { searchParams: SearchParams }) {
  const a = webPremium.admin;
  return (
    <ConsoleShell title={t(a.sections.feedback)} intro={t(a.segregation)}>
      <Suspense fallback={<Loading />}>
        <Queue searchParams={searchParams} />
      </Suspense>
    </ConsoleShell>
  );
}

async function Queue({ searchParams }: { searchParams: SearchParams }) {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const raw = firstParam((await searchParams).estado) ?? "";
  const status = (FEEDBACK_STATUSES as readonly string[]).includes(raw)
    ? (raw as FeedbackStatus)
    : null;
  const result = await adminFeedback(status);
  if (!result.ok) {
    if (result.error.kind === "not_found") notFound();
    return <FormMessage tone="error" message={t(result.error.message)} />;
  }
  const a = webPremium.admin;
  const r = webPremium.relationship;
  return (
    <div className="grid max-w-6xl gap-6">
      <nav aria-label={a.filter} className="flex flex-wrap gap-3 text-sm">
        {["", ...FEEDBACK_STATUSES].map((s) => (
          <Link
            key={s || "todos"}
            href={s ? `${webAdminPaths.relationship}?estado=${s}` : webAdminPaths.relationship}
            aria-current={(status ?? "") === s ? "page" : undefined}
            className="text-primary aria-[current=page]:font-semibold aria-[current=page]:underline"
          >
            {s ? t(feedbackStatusLabels[s as FeedbackStatus]) : a.all}
          </Link>
        ))}
      </nav>
      {result.value.length === 0 ? (
        <p className="text-muted-foreground">{t(a.empty)}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="admin-feedback">
            <thead className="text-muted-foreground text-xs">
              <tr>
                <th scope="col" className="py-2">
                  {r.protocol}
                </th>
                <th scope="col">{r.kind}</th>
                <th scope="col">{r.subject}</th>
                <th scope="col">{r.status}</th>
                <th scope="col">Prioridade</th>
                <th scope="col">{t(a.assigned)}</th>
                <th scope="col">Actualização</th>
              </tr>
            </thead>
            <tbody>
              {result.value.map((f) => (
                <tr key={f.id} className="border-border border-t">
                  <td className="py-2 font-mono">
                    <Link href={staffRelationshipPath(f.id)} className="text-primary underline">
                      {f.protocol}
                    </Link>
                  </td>
                  <td>
                    {t(feedbackKindLabels[f.kind])} · {feedbackProductLabels[f.product]}
                  </td>
                  <td>{f.subject}</td>
                  <td>{t(feedbackStatusLabels[f.status])}</td>
                  <td>{t(priorityLabels[f.priority])}</td>
                  <td>{t(f.mine ? a.assignedToMe : f.assigned ? a.assigned : a.unassigned)}</td>
                  <td>{formatDateTime(f.updatedAt, site.locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
