import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { site } from "@/config/site";
import { portalAuth } from "@/content/portal-auth";
import {
  feedbackKindLabels,
  feedbackProductLabels,
  feedbackStatusLabels,
  priorityLabels,
  webPremium,
} from "@/content/web-premium";
import { formatDateTime } from "@/domain/portal/tickets";
import { FEEDBACK_PRIORITIES, FEEDBACK_STATUSES, type FeedbackStatus } from "@/domain/web/premium";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { sdStatusLabels } from "@/content/support";
import { adminFeedbackDetail, feedbackSdLink } from "@/services/web/premium";

import { ActionForm } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import { ConsoleShell } from "../../_components/console-shell";
import { updateFeedbackAction } from "../../web-actions";
import { opt } from "../../conteudos/_components/parts";

export const metadata: Metadata = { title: t(webPremium.admin.sections.feedback) };

/** Rota dinâmica sem `generateStaticParams` (ver `instant.md`). */
export const instant = false;

type Params = Promise<{ id: string }>;

/**
 * Tratamento de um registo: estado, prioridade, responsável, encaminhamento para o Service Desk
 * (por referência SD — sem segundo sistema de pedidos), notas internas/públicas e resolução.
 */
export default function RelationshipDetailPage({ params }: { params: Params }) {
  return (
    <ConsoleShell title={t(webPremium.admin.sections.feedback)}>
      <Suspense fallback={<Loading />}>
        <Detail params={params} />
      </Suspense>
    </ConsoleShell>
  );
}

async function Detail({ params }: { params: Params }) {
  if (!isPortalEnabled()) notFound();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  await requireConsoleStaff();
  const [result, link] = await Promise.all([adminFeedbackDetail(id), feedbackSdLink(id)]);
  if (!result.ok) {
    if (result.error.kind === "not_found") notFound();
    return <FormMessage tone="error" message={t(result.error.message)} />;
  }
  const f = result.value;
  const a = webPremium.admin;
  const r = webPremium.relationship;
  const statusLabel = (v: string | null) =>
    v && (FEEDBACK_STATUSES as readonly string[]).includes(v)
      ? t(feedbackStatusLabels[v as FeedbackStatus])
      : v;

  return (
    <div className="grid max-w-4xl gap-6">
      <section
        className="border-border grid gap-2 rounded-xl border p-6"
        data-testid="admin-feedback-detail"
      >
        <p className="text-muted-foreground text-xs">
          {r.protocol}: <span className="text-foreground font-mono">{f.protocol}</span> ·{" "}
          {t(feedbackKindLabels[f.kind])} · {feedbackProductLabels[f.product]} ·{" "}
          {t(priorityLabels[f.priority])}
          {f.sdReference && ` · ${f.sdReference}`}
        </p>
        <h2 className="text-title font-semibold">{f.subject}</h2>
        <p className="text-sm">
          {r.status}:{" "}
          <strong data-testid="admin-feedback-status">{t(feedbackStatusLabels[f.status])}</strong> ·{" "}
          {t(f.mine ? a.assignedToMe : f.assigned ? a.assigned : a.unassigned)}
        </p>
        <p className="text-sm whitespace-pre-line">{f.description}</p>
        <p className="text-muted-foreground text-xs">
          {a.contact}: {f.contactName} · {f.contactEmail}
          {f.contactPhone && f.consentContact ? ` · ${f.contactPhone}` : ""}
          {f.company ? ` · ${f.company}` : ""}
        </p>
        {link.ok && link.value.reference && (
          <p className="text-sm" data-testid="admin-feedback-sd">
            {t(a.sdStatus)} ({link.value.reference}):{" "}
            <strong>
              {link.value.visible && link.value.status
                ? t(
                    sdStatusLabels[link.value.status as keyof typeof sdStatusLabels] ??
                      link.value.status,
                  )
                : t(a.sdNotVisible)}
            </strong>
          </p>
        )}
        {f.resolution && <p className="border-gold border-l-2 pl-3 text-sm">{f.resolution}</p>}
      </section>
      <section aria-labelledby="rl-historico-interno">
        <h2 id="rl-historico-interno" className="text-title mb-3 font-semibold">
          {t(r.history)}
        </h2>
        <ol className="border-border grid gap-3 border-l pl-4">
          {f.events.map((e, i) => (
            <li key={i} className="text-sm">
              <p className="text-muted-foreground text-xs">
                {formatDateTime(e.createdAt, site.locale)} · {e.actorRole} ·{" "}
                {e.visibility === "interno" ? a.internal : t(a.public)}
              </p>
              <p className="font-semibold">
                {t(r.eventLabels[e.kind] ?? e.kind)}
                {e.toValue && `: ${statusLabel(e.toValue)}`}
              </p>
              {e.note && <p className="whitespace-pre-line">{e.note}</p>}
            </li>
          ))}
        </ol>
      </section>
      {f.status !== "encerrado" && (
        <section className="border-border rounded-xl border p-6">
          <h2 className="text-title mb-3 font-semibold">{t(a.feedbackUpdate)}</h2>
          <ActionForm
            id="web-feedback-update"
            action={updateFeedbackAction}
            submit={a.save}
            sending={t(portalAuth.common.sending)}
            hidden={{
              id: f.id,
              version: String(f.version),
              currentSd: f.sdReference ?? "",
              hasResolution: f.resolution ? "1" : "",
            }}
            fields={[
              {
                kind: "select",
                name: "status",
                label: r.status,
                options: [
                  opt("", a.keepStatus),
                  ...FEEDBACK_STATUSES.filter((s) => s !== f.status).map((s) =>
                    opt(s, feedbackStatusLabels[s]),
                  ),
                ],
              },
              {
                kind: "select",
                name: "priority",
                label: "Prioridade",
                options: [
                  opt("", a.keepPriority),
                  ...FEEDBACK_PRIORITIES.filter((p) => p !== f.priority).map((p) =>
                    opt(p, priorityLabels[p]),
                  ),
                ],
              },
              { kind: "checkbox", name: "assignSelf", label: t(a.assignSelf) },
              {
                kind: "text",
                name: "sdReference",
                label: t(a.sdReference),
                hint: t(a.sdHint),
                maxLength: 14,
                defaultValue: f.sdReference ?? undefined,
              },
              { kind: "textarea", name: "note", label: a.note, maxLength: 2000, rows: 3 },
              { kind: "checkbox", name: "notePublic", label: t(a.notePublic) },
              {
                kind: "textarea",
                name: "resolution",
                label: t(a.resolution),
                maxLength: 2000,
                rows: 3,
              },
            ]}
          />
        </section>
      )}
    </div>
  );
}
