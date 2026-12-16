import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { site } from "@/config/site";
import { myKilvora } from "@/content/my-kilvora";
import { formatDateTime } from "@/domain/portal/tickets";
import { requireClient } from "@/lib/portal/dal";
import { getActiveOrganization } from "@/services/portal/active-organization";
import { listDocuments } from "@/services/portal/my-kilvora";

import { Loading } from "../_components/auth-shell";
import { OrganizationBar } from "../_components/organization-bar";
import { PortalShell } from "../_components/portal-shell";
import { t } from "../_lib/text";

export const metadata: Metadata = { title: t(myKilvora.documents.title) };

/**
 * Documentos (KG-G1, CP06, D-4): só os registos da organização activa. Nenhum ficheiro nem upload
 * externo enquanto faltar armazenamento privado com validação segura; a visibilidade «só titular»
 * é aplicada na base (`account_documents_list`).
 */
export default function DocumentsPage() {
  const s = myKilvora.documents;
  return (
    <PortalShell title={t(s.title)} intro={t(s.intro)}>
      <Suspense fallback={<Loading />}>
        <Documents />
      </Suspense>
    </PortalShell>
  );
}

async function Documents() {
  if (!isPortalEnabled()) notFound();
  await requireClient();
  const context = await getActiveOrganization();
  if (!context.ok) return <FormMessage tone="error" message={t(context.error.message)} />;
  const { active } = context.value;
  const s = myKilvora.documents;
  if (!active) return <OrganizationBar context={context.value} />;
  const result = await listDocuments(active.id);

  return (
    <div className="grid max-w-4xl gap-6">
      <OrganizationBar context={context.value} />
      <p className="border-border bg-muted/40 rounded-xl border p-4 text-sm">
        {t(s.privateNotice)}
      </p>
      {!result.ok ? (
        <FormMessage tone="error" message={t(result.error.message)} />
      ) : result.value.length === 0 ? (
        <p className="text-muted-foreground">{t(s.none)}</p>
      ) : (
        <ul className="divide-border border-border divide-y rounded-xl border">
          {result.value.map((doc) => {
            const category = s.category[doc.category as keyof typeof s.category];
            return (
              <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="grid gap-1">
                  <p className="font-semibold">{doc.title}</p>
                  <p className="text-muted-foreground text-sm">
                    {category ? t(category) : doc.category} ·{" "}
                    {formatDateTime(doc.createdAt, site.locale)}
                    {doc.visibility === "titular" ? ` · ${t(s.ownerOnly)}` : ""}
                  </p>
                </div>
                <span className="border-border rounded-full border px-2.5 py-0.5 text-xs font-semibold">
                  {t(s.fileUnavailable)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
