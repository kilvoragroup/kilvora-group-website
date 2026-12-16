import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { buttonClasses } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { sdProductLabels, support } from "@/content/support";
import { cx } from "@/lib/cx";
import { requireClient } from "@/lib/portal/dal";
import { getActiveOrganization } from "@/services/portal/active-organization";
import {
  listMySupportTickets,
  listSupportNotifications,
  searchKnowledge,
} from "@/services/portal/support";

import { Loading } from "../_components/auth-shell";
import { OrganizationBar } from "../_components/organization-bar";
import { PortalShell } from "../_components/portal-shell";
import {
  PriorityBadge,
  SupportNotifications,
  SupportStatusBadge,
  when,
} from "../_components/support-parts";
import { controlClasses } from "../_lib/control-classes";
import { knowledgePath, portalPaths, supportTicketPath } from "../_lib/paths";
import { type SearchParams, firstParam, t } from "../_lib/text";
import { markSupportReadAction } from "../support-actions";

export const metadata: Metadata = { title: t(support.client.title) };

/**
 * Suporte (KG-G2, CP05): pedidos de suporte da organização activa (regra G1.R aplicada pela base),
 * pesquisa na base de conhecimento pública e caixa de notificações. Domínio independente dos
 * pedidos comerciais (D-1). Anexos bloqueados.
 */
export default function SupportPage({ searchParams }: { searchParams: SearchParams }) {
  const c = support.client;
  return (
    <PortalShell title={t(c.title)} intro={t(c.intro)}>
      <Suspense fallback={<Loading />}>
        <Support searchParams={searchParams} />
      </Suspense>
    </PortalShell>
  );
}

const card = "border-border grid gap-4 rounded-xl border p-6";

async function Support({ searchParams }: { searchParams: SearchParams }) {
  if (!isPortalEnabled()) notFound();
  await requireClient();
  const query = (firstParam((await searchParams).q) ?? "").slice(0, 100);
  const context = await getActiveOrganization();
  if (!context.ok) return <FormMessage tone="error" message={t(context.error.message)} />;
  const { active } = context.value;
  const c = support.client;
  const common = support.common;

  const [tickets, articles, notifications] = await Promise.all([
    active ? listMySupportTickets(active.id) : null,
    searchKnowledge(query),
    listSupportNotifications(),
  ]);

  return (
    <div className="grid max-w-5xl gap-8">
      <OrganizationBar context={context.value} />

      {active && (
        <section aria-labelledby="sd-pedidos" className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="sd-pedidos" className="text-lg font-semibold">
              {t(c.listTitle)}
            </h2>
            <Link
              href={portalPaths.newSupportTicket}
              className={buttonClasses("primary", "md")}
              data-testid="sd-novo"
            >
              {t(c.newCta)}
            </Link>
          </div>
          {active.role === "membro" && (
            <p className="text-muted-foreground text-sm">{t(c.memberScope)}</p>
          )}
          {!tickets || !tickets.ok ? (
            <FormMessage
              tone="error"
              message={tickets ? t(tickets.error.message) : t(common.none)}
            />
          ) : tickets.value.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t(c.empty)}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm" data-testid="sd-lista">
                <thead className="text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      {t(common.reference)}
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      {t(common.subject)}
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      {t(common.priority)}
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      {t(common.status)}
                    </th>
                    <th scope="col" className="py-2 font-medium">
                      {t(common.updated)}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {tickets.value.map((ticket) => (
                    <tr key={ticket.id}>
                      <td className="py-2 pr-4">
                        <Link
                          href={supportTicketPath(ticket.id)}
                          className="text-primary font-mono underline-offset-4 hover:underline"
                        >
                          {ticket.reference}
                        </Link>
                      </td>
                      <td className="py-2 pr-4">
                        {ticket.subject}
                        <span className="text-muted-foreground block text-xs">
                          {ticket.serviceName}
                        </span>
                      </td>
                      <td className="py-2 pr-4">
                        <PriorityBadge priority={ticket.priority} />
                      </td>
                      <td className="py-2 pr-4">
                        <SupportStatusBadge status={ticket.status} />
                      </td>
                      <td className="text-muted-foreground py-2">{when(ticket.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="sd-conhecimento" className={card}>
        <h2 id="sd-conhecimento" className="text-lg font-semibold">
          {t(common.kbTitle)}
        </h2>
        {/* Pesquisa por GET: só lê artigos públicos publicados (a base filtra a visibilidade). */}
        <form role="search" className="flex flex-wrap items-end gap-3" action={portalPaths.support}>
          <label className="grid gap-1 text-sm font-medium" htmlFor="sd-kb-q">
            {t(c.searchLabel)}
            <input
              id="sd-kb-q"
              name="q"
              type="search"
              maxLength={100}
              defaultValue={query}
              className={cx(controlClasses(), "h-11")}
            />
          </label>
          <button type="submit" className={buttonClasses("outline", "sm")}>
            {t(c.searchSubmit)}
          </button>
        </form>
        {!articles.ok ? (
          <FormMessage tone="error" message={t(articles.error.message)} />
        ) : articles.value.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(c.searchEmpty)}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2" data-testid="sd-kb-resultados">
            {articles.value.map((article) => (
              <li key={article.slug} className="border-border grid gap-2 rounded-lg border p-4">
                <p className="font-semibold">{article.title}</p>
                <p className="text-muted-foreground text-xs">
                  {t(
                    (sdProductLabels as Record<string, Parameters<typeof t>[0]>)[article.product] ??
                      article.product,
                  )}
                </p>
                <p className="text-sm">{article.excerpt}</p>
                <Link
                  href={knowledgePath(article.slug)}
                  className="text-primary text-sm font-semibold underline-offset-4 hover:underline"
                >
                  {t(c.readArticle)}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <SupportNotifications
        result={notifications}
        pathOf={supportTicketPath}
        markAction={markSupportReadAction}
      />
    </div>
  );
}
