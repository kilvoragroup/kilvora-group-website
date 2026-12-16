import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { buttonClasses } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { site } from "@/config/site";
import { myKilvora, myKilvoraAdmin } from "@/content/my-kilvora";
import { portalAuth } from "@/content/portal-auth";
import {
  CAPACITY_DECISIONS,
  DOCUMENT_CATEGORIES,
  DOCUMENT_VISIBILITIES,
  SUBSCRIPTION_STATUSES,
} from "@/domain/portal/my-kilvora";
import { uuidSchema } from "@/domain/portal/schemas";
import { formatDateTime } from "@/domain/portal/tickets";
import { cx } from "@/lib/cx";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { getAccountDetailAdmin, getOrganizationsAdmin } from "@/services/portal/my-kilvora-admin";

import { ActionForm } from "../../../cliente/_components/action-form";
import { controlClasses } from "../../../cliente/_lib/control-classes";
import { Loading } from "../../../cliente/_components/auth-shell";
import { firstParam, type SearchParams, t } from "../../../cliente/_lib/text";
import { ConsoleShell } from "../../_components/console-shell";
import {
  decideCapacityAction,
  registerDocumentAction,
  upsertSubscriptionAction,
  withdrawDocumentAction,
} from "../../my-kilvora-admin-actions";

export const metadata: Metadata = { title: t(myKilvoraAdmin.organizations.title) };

/**
 * Organizações e serviços (KG-G1, CP04/CP06). Só ADMIN com `aal2`. Subscrições SINTÉTICAS;
 * decisões de ampliação só registadas (sem efeito comercial); documentos só como registo (D-4).
 */
export default function OrganizationsAdminPage({ searchParams }: { searchParams: SearchParams }) {
  const s = myKilvoraAdmin.organizations;
  return (
    <ConsoleShell title={t(s.title)} intro={t(s.intro)}>
      <Suspense fallback={<Loading />}>
        <OrganizationsAdmin searchParams={searchParams} />
      </Suspense>
    </ConsoleShell>
  );
}

const card = "border-border grid gap-4 rounded-xl border p-6";

async function OrganizationsAdmin({ searchParams }: { searchParams: SearchParams }) {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff(["admin"]);
  const params = await searchParams;
  const result = await getOrganizationsAdmin();
  const s = myKilvoraAdmin.organizations;
  if (!result.ok) return <FormMessage tone="error" message={t(result.error.message)} />;
  const { accounts, pending, catalog } = result.value;
  const sending = t(portalAuth.common.sending);

  const requested = firstParam(params.conta) ?? "";
  const selected = uuidSchema.safeParse(requested).success
    ? accounts.find((account) => account.id === requested)
    : undefined;
  const detail = selected ? await getAccountDetailAdmin(selected.id) : null;
  const statusLabel = myKilvora.services.subscriptionStatus;
  const categoryLabel = myKilvora.documents.category;

  return (
    <div className="grid max-w-5xl gap-8">
      <p className="border-warning bg-warning/15 rounded-xl border p-4 text-sm">
        {t(s.syntheticNotice)}
      </p>

      <section aria-labelledby="ampliacoes-pendentes" className={card}>
        <h2 id="ampliacoes-pendentes" className="text-lg font-semibold">
          {t(s.requestsTitle)}
        </h2>
        {pending.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(s.noRequests)}</p>
        ) : (
          <ul className="divide-border divide-y">
            {pending.map((request) => (
              <li key={request.id} className="grid gap-3 py-4 text-sm">
                <p>
                  <span className="font-semibold">{request.accountName}</span> ·{" "}
                  {request.serviceName}: {t(s.from)} {request.currentTotal} {t(s.to)}{" "}
                  {request.requestedTotal} · <span className="font-mono">{request.reference}</span>{" "}
                  · {formatDateTime(request.createdAt, site.locale)}
                </p>
                <p className="text-muted-foreground">{request.justification}</p>
                <ActionForm
                  id={`decidir-${request.id}`}
                  action={decideCapacityAction}
                  hidden={{ requestId: request.id }}
                  submit={t(s.decide)}
                  sending={sending}
                  fields={[
                    {
                      kind: "select",
                      name: "decision",
                      label: t(s.decision),
                      options: CAPACITY_DECISIONS.map((value) => ({
                        value,
                        label: t(value === "aprovado" ? s.approve : s.reject),
                      })),
                    },
                    { kind: "text", name: "note", label: t(s.note), maxLength: 1000 },
                  ]}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="escolher-organizacao" className={card}>
        <h2 id="escolher-organizacao" className="text-lg font-semibold">
          {t(s.account)}
        </h2>
        {/* GET simples: só escolhe que organização mostrar; nada é alterado. */}
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label htmlFor="conta" className="sr-only">
            {t(s.chooseAccount)}
          </label>
          <select
            id="conta"
            name="conta"
            defaultValue={selected?.id ?? ""}
            className={cx(controlClasses(), "h-11 w-auto")}
          >
            <option value="">{t(s.chooseAccount)}</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
          <button type="submit" className={buttonClasses("outline", "md")}>
            {t(s.show)}
          </button>
        </form>
      </section>

      {selected && detail && !detail.ok && (
        <FormMessage tone="error" message={t(detail.error.message)} />
      )}

      {selected && detail?.ok && (
        <>
          <section aria-labelledby="subscricoes-organizacao" className={card}>
            <h2 id="subscricoes-organizacao" className="text-lg font-semibold">
              {t(s.subscriptionsTitle)} — {selected.name}
            </h2>
            <ul className="divide-border divide-y text-sm">
              {detail.value.subscriptions.map((sub) => (
                <li key={sub.id} className="py-2">
                  <span className="font-semibold">{sub.serviceName}</span> · {sub.plan} · {sub.used}
                  /{sub.total} ·{" "}
                  {t(statusLabel[sub.status as keyof typeof statusLabel] ?? statusLabel.activa)}
                </li>
              ))}
            </ul>
            <h3 className="font-semibold">{t(s.subscriptionTitle)}</h3>
            <ActionForm
              id="definir-subscricao"
              action={upsertSubscriptionAction}
              hidden={{ accountId: selected.id }}
              submit={t(s.saveSubscription)}
              sending={sending}
              fields={[
                {
                  kind: "select",
                  name: "serviceCode",
                  label: t(s.service),
                  options: catalog.map((entry) => ({ value: entry.code, label: entry.name })),
                },
                { kind: "text", name: "plan", label: t(s.plan), maxLength: 80, required: true },
                {
                  kind: "number",
                  name: "licensesTotal",
                  label: t(s.total),
                  min: 0,
                  max: 100000,
                  required: true,
                },
                {
                  kind: "number",
                  name: "licensesUsed",
                  label: t(s.used),
                  min: 0,
                  max: 100000,
                  required: true,
                },
                {
                  kind: "select",
                  name: "status",
                  label: t(s.status),
                  options: SUBSCRIPTION_STATUSES.map((value) => ({
                    value,
                    label: t(statusLabel[value]),
                  })),
                },
              ]}
            />
          </section>

          <section aria-labelledby="documentos-organizacao" className={card}>
            <h2 id="documentos-organizacao" className="text-lg font-semibold">
              {t(s.documentsTitle)} — {selected.name}
            </h2>
            <ul className="divide-border divide-y text-sm">
              {detail.value.documents.map((doc) => (
                <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                  <span>
                    <span className="font-semibold">{doc.title}</span> ·{" "}
                    {t(
                      categoryLabel[doc.category as keyof typeof categoryLabel] ??
                        categoryLabel.outro,
                    )}{" "}
                    ·{" "}
                    {t(
                      s.visibilityOptions[doc.visibility as keyof typeof s.visibilityOptions] ??
                        s.visibilityOptions.organizacao,
                    )}
                  </span>
                  <ActionForm
                    id={`retirar-${doc.id}`}
                    inline
                    variant="outline"
                    action={withdrawDocumentAction}
                    hidden={{ documentId: doc.id }}
                    submit={t(s.withdraw)}
                    sending={sending}
                  />
                </li>
              ))}
            </ul>
            <h3 className="font-semibold">{t(s.documentTitle)}</h3>
            <p className="text-muted-foreground text-sm">{t(s.documentHint)}</p>
            <ActionForm
              id="registar-documento"
              action={registerDocumentAction}
              hidden={{ accountId: selected.id }}
              submit={t(s.register)}
              sending={sending}
              fields={[
                { kind: "text", name: "title", label: t(s.title_), maxLength: 160, required: true },
                {
                  kind: "select",
                  name: "category",
                  label: t(s.category),
                  options: DOCUMENT_CATEGORIES.map((value) => ({
                    value,
                    label: t(categoryLabel[value]),
                  })),
                },
                {
                  kind: "select",
                  name: "visibility",
                  label: t(s.visibility),
                  options: DOCUMENT_VISIBILITIES.map((value) => ({
                    value,
                    label: t(s.visibilityOptions[value]),
                  })),
                },
              ]}
            />
          </section>
        </>
      )}
    </div>
  );
}
