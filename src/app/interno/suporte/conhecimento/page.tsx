import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { portalAuth } from "@/content/portal-auth";
import { sdKbStatusLabels, sdProductLabels, sdVisibilityLabels, support } from "@/content/support";
import { SD_KB_PRODUCTS, SD_VISIBILITIES } from "@/domain/portal/support";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { getAgentContext, listKbStaff } from "@/services/portal/support-agent";

import { type FieldSpec, ActionForm } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import { ConsoleShell } from "../../_components/console-shell";
import { supportPaths } from "../../_lib/paths";
import {
  kbArchiveAction,
  kbReviewAction,
  kbSaveAction,
  kbSubmitAction,
} from "../../support-actions";

export const metadata: Metadata = { title: t(support.kb.title) };

type Labels = Readonly<Record<string, Parameters<typeof t>[0]>>;
const options = (list: readonly string[], labels: Labels) =>
  list.map((value) => ({ value, label: t(labels[value] ?? value) }));

/**
 * Base de conhecimento — gestão (KG-G2, RF13): rascunho → revisão (N2+, nunca o autor) →
 * publicação; arquivo pela gestão. Editar um artigo publicado cria nova versão em rascunho.
 */
export default function KnowledgeAdminPage() {
  const kb = support.kb;
  return (
    <ConsoleShell title={t(kb.title)} intro={t(kb.intro)}>
      <Suspense fallback={<Loading />}>
        <KnowledgeAdmin />
      </Suspense>
    </ConsoleShell>
  );
}

function articleFields(defaults?: {
  slug: string;
  title: string;
  body: string;
  product: string;
  visibility: string;
}): FieldSpec[] {
  const kb = support.kb;
  return [
    {
      kind: "text",
      name: "slug",
      label: t(kb.slug),
      hint: t(kb.slugHint),
      maxLength: 80,
      required: true,
      defaultValue: defaults?.slug,
    },
    {
      kind: "text",
      name: "title",
      label: t(kb.articleTitle),
      maxLength: 160,
      required: true,
      defaultValue: defaults?.title,
    },
    {
      kind: "textarea",
      name: "body",
      label: t(kb.body),
      maxLength: 20000,
      rows: 8,
      required: true,
    },
    {
      kind: "select",
      name: "product",
      label: t(kb.product),
      defaultValue: defaults?.product ?? "geral",
      options: options(SD_KB_PRODUCTS, sdProductLabels),
    },
    {
      kind: "select",
      name: "visibility",
      label: t(kb.visibility),
      defaultValue: defaults?.visibility ?? "publico",
      options: options(SD_VISIBILITIES, sdVisibilityLabels),
    },
  ];
}

async function KnowledgeAdmin() {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const context = await getAgentContext();
  if (!context.ok) return <FormMessage tone="error" message={t(context.error.message)} />;
  if (!context.value) return <FormMessage tone="error" message={t(support.agent.noAccess)} />;
  const agent = context.value;
  const articles = await listKbStaff();
  if (!articles.ok) return <FormMessage tone="error" message={t(articles.error.message)} />;
  const kb = support.kb;
  const sending = t(portalAuth.common.sending);
  const canReview = agent.level >= 2;

  return (
    <div className="grid max-w-4xl gap-8">
      <details className="border-border grid gap-3 rounded-xl border p-6">
        <summary className="text-primary cursor-pointer text-sm font-semibold">
          {t(kb.newTitle)}
        </summary>
        <ActionForm
          id="kb-novo"
          action={kbSaveAction}
          submit={t(kb.save)}
          sending={sending}
          fields={articleFields()}
        />
      </details>

      {articles.value.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t(kb.empty)}</p>
      ) : (
        <ul className="grid gap-4" data-testid="kb-artigos">
          {articles.value.map((article) => (
            <li key={article.id} className="border-border grid gap-3 rounded-xl border p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold">
                  {article.title}{" "}
                  <span className="text-muted-foreground font-mono text-xs">
                    {article.slug} · v{article.version}
                  </span>
                </p>
                <p className="text-sm">
                  {t(
                    sdKbStatusLabels[article.status as keyof typeof sdKbStatusLabels] ??
                      article.status,
                  )}{" "}
                  ·{" "}
                  {t(
                    sdVisibilityLabels[article.visibility as keyof typeof sdVisibilityLabels] ??
                      article.visibility,
                  )}
                </p>
              </div>
              <p className="text-muted-foreground text-xs">
                {t(kb.author)}: {article.authorName ?? "—"} {article.isAuthor && t(kb.yours)}
              </p>
              {article.reviewNote && (
                <p className="border-warning bg-warning/15 rounded-lg border p-3 text-sm">
                  {article.reviewNote}
                </p>
              )}
              <div className="flex flex-wrap gap-4">
                {article.isAuthor && article.status === "rascunho" && (
                  <ActionForm
                    id={`kb-submeter-${article.id}`}
                    action={kbSubmitAction}
                    hidden={{ id: article.id }}
                    submit={t(kb.submit)}
                    sending={sending}
                    inline
                  />
                )}
                {canReview && !article.isAuthor && article.status === "em_revisao" && (
                  <>
                    <ActionForm
                      id={`kb-aprovar-${article.id}`}
                      action={kbReviewAction}
                      hidden={{ id: article.id, decision: "aprovar" }}
                      submit={t(kb.approve)}
                      sending={sending}
                      inline
                    />
                    <ActionForm
                      id={`kb-devolver-${article.id}`}
                      action={kbReviewAction}
                      hidden={{ id: article.id, decision: "devolver" }}
                      submit={t(kb.reject)}
                      sending={sending}
                      variant="outline"
                      fields={[
                        {
                          kind: "textarea",
                          name: "note",
                          label: t(kb.reviewNote),
                          maxLength: 1000,
                          rows: 2,
                          required: true,
                        },
                      ]}
                    />
                  </>
                )}
                {agent.isManager && article.status !== "arquivado" && (
                  <ActionForm
                    id={`kb-arquivar-${article.id}`}
                    action={kbArchiveAction}
                    hidden={{ id: article.id }}
                    submit={t(kb.archive)}
                    sending={sending}
                    variant="outline"
                    fields={[
                      {
                        kind: "text",
                        name: "reason",
                        label: t(support.common.reason),
                        maxLength: 1000,
                        required: true,
                      },
                    ]}
                  />
                )}
              </div>
              {(article.isAuthor || agent.isManager) &&
                (article.status === "rascunho" || article.status === "publicado") && (
                  <details className="grid gap-3">
                    <summary className="text-primary cursor-pointer text-sm font-semibold">
                      {t(kb.edit)}
                    </summary>
                    <ActionForm
                      id={`kb-editar-${article.id}`}
                      action={kbSaveAction}
                      hidden={{ id: article.id }}
                      submit={t(kb.save)}
                      sending={sending}
                      fields={articleFields(article)}
                    />
                  </details>
                )}
            </li>
          ))}
        </ul>
      )}
      <Link
        href={supportPaths.queue}
        className="text-primary text-sm font-semibold underline-offset-4 hover:underline"
      >
        {t(support.common.back)}
      </Link>
    </div>
  );
}
