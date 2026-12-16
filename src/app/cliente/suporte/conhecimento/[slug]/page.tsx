import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { support } from "@/content/support";
import { requireClient } from "@/lib/portal/dal";
import { getKnowledgeArticle } from "@/services/portal/support";

import { Loading } from "../../../_components/auth-shell";
import { PortalShell } from "../../../_components/portal-shell";
import { when } from "../../../_components/support-parts";
import { portalPaths } from "../../../_lib/paths";
import { t } from "../../../_lib/text";

export const metadata: Metadata = { title: t(support.common.kbTitle) };

export const instant = false;

type Params = Promise<{ slug: string }>;

/** Artigo publicado e PÚBLICO da base de conhecimento (internos → «não encontrado»). */
export default function KnowledgeArticlePage({ params }: { params: Params }) {
  return (
    <Suspense
      fallback={
        <PortalShell title={t(support.common.kbTitle)}>
          <Loading />
        </PortalShell>
      }
    >
      <KnowledgeArticle params={params} />
    </Suspense>
  );
}

async function KnowledgeArticle({ params }: { params: Params }) {
  if (!isPortalEnabled()) notFound();
  await requireClient();
  const { slug } = await params;
  const result = await getKnowledgeArticle(decodeURIComponent(slug));
  if (!result.ok) {
    return (
      <PortalShell title={t(support.common.kbTitle)}>
        <FormMessage tone="error" message={t(result.error.message)} />
      </PortalShell>
    );
  }
  if (!result.value) notFound();
  const article = result.value;
  return (
    <PortalShell title={article.title}>
      <article className="grid max-w-3xl gap-6">
        <p className="text-muted-foreground text-sm">
          {t(support.common.kbTitle)} · {when(article.publishedAt)} · v{article.version}
        </p>
        <div className="text-base whitespace-pre-wrap" data-testid="sd-artigo">
          {article.body}
        </div>
        <Link
          href={portalPaths.support}
          className="text-primary text-sm font-semibold underline-offset-4 hover:underline"
        >
          {t(support.client.articleBack)}
        </Link>
      </article>
    </PortalShell>
  );
}
