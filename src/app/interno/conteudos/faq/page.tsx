import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { faqInventory } from "@/content/faq";
import { portalAuth } from "@/content/portal-auth";
import {
  availabilityLabels,
  faqAreaLabels,
  faqCategoryLabels,
  webPremium,
} from "@/content/web-premium";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { adminFaq } from "@/services/web/premium";
import type { AdminFaqEntry } from "@/services/web/types";

import { ActionForm, type FieldSpec } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import { ConsoleShell } from "../../_components/console-shell";
import { saveFaqAction } from "../../web-actions";
import { ContentNav, card, opt, recordOptions } from "../_components/parts";

export const metadata: Metadata = { title: webPremium.admin.sections.faq };

/**
 * FAQ administrável: o catálogo versionado é a base; entradas na base com a mesma chave revêem
 * ou despublicam (arquivada) uma pergunta, e chaves novas acrescentam perguntas. Rascunhos nunca
 * são publicados. Votos de utilidade agregados por chave.
 */
export default function FaqAdminPage() {
  const a = webPremium.admin;
  return (
    <ConsoleShell title={a.sections.faq} intro={t(a.hubIntro)}>
      <Suspense fallback={<Loading />}>
        <FaqAdmin />
      </Suspense>
    </ConsoleShell>
  );
}

function fields(e: AdminFaqEntry | null): FieldSpec[] {
  const f = webPremium.admin.fields;
  const o = webPremium.admin.options;
  const areaOptions = (Object.keys(faqAreaLabels) as (keyof typeof faqAreaLabels)[]).map((k) =>
    opt(k, faqAreaLabels[k]),
  );
  return [
    {
      kind: "text",
      name: "key",
      label: t(f.key),
      maxLength: 80,
      required: true,
      defaultValue: e?.key,
    },
    { kind: "select", name: "area", label: t(f.area), options: areaOptions, defaultValue: e?.area },
    {
      kind: "select",
      name: "category",
      label: f.faqCategory,
      options: recordOptions(faqCategoryLabels),
      defaultValue: e?.category,
    },
    {
      kind: "text",
      name: "question_ao",
      label: f.questionAo,
      maxLength: 200,
      required: true,
      defaultValue: e?.questionAo,
    },
    {
      kind: "text",
      name: "question_br",
      label: f.questionBr,
      maxLength: 200,
      defaultValue: e?.questionBr ?? undefined,
    },
    {
      kind: "textarea",
      name: "answer_ao",
      label: f.answerAo,
      maxLength: 2000,
      rows: 4,
      defaultValue: e?.answerAo ?? undefined,
    },
    {
      kind: "textarea",
      name: "answer_br",
      label: f.answerBr,
      maxLength: 2000,
      rows: 4,
      defaultValue: e?.answerBr ?? undefined,
    },
    {
      kind: "select",
      name: "availability",
      label: f.availability,
      options: recordOptions(availabilityLabels),
      defaultValue: e?.availability,
    },
    {
      kind: "select",
      name: "status",
      label: t(f.status),
      options: [
        opt("rascunho", o.rascunho),
        opt("publicada", o.publicada),
        opt("arquivada", o.arquivada),
      ],
      defaultValue: e?.status ?? "rascunho",
    },
    {
      kind: "text",
      name: "source",
      label: f.source,
      maxLength: 200,
      required: true,
      defaultValue: e?.source,
    },
    {
      kind: "text",
      name: "owner",
      label: t(f.owner),
      maxLength: 80,
      required: true,
      defaultValue: e?.owner,
    },
    {
      kind: "number",
      name: "sort",
      label: f.sort,
      min: 0,
      max: 1000,
      defaultValue: String(e?.sort ?? 100),
    },
  ];
}

async function FaqAdmin() {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const result = await adminFaq();
  if (!result.ok) {
    if (result.error.kind === "not_found") notFound();
    return <FormMessage tone="error" message={t(result.error.message)} />;
  }
  const a = webPremium.admin;
  const sending = t(portalAuth.common.sending);
  const inventory = faqInventory().reduce(
    (acc, row) => ({ published: acc.published + row.published, drafts: acc.drafts + row.drafts }),
    { published: 0, drafts: 0 },
  );
  const { entries, votes } = result.value;
  return (
    <div className="grid max-w-5xl gap-6">
      <ContentNav current="faq" />
      <section className={card} data-testid="faq-catalog">
        <h2 className="text-lg font-semibold">{t(a.faqCatalog)}</h2>
        <p className="text-sm">{a.faqCatalogNote(inventory.published, inventory.drafts)}</p>
      </section>
      <details className={card}>
        <summary className="cursor-pointer font-semibold">{a.newItem}</summary>
        <ActionForm
          id="faq-nova"
          action={saveFaqAction}
          submit={a.create}
          sending={sending}
          fields={fields(null)}
        />
      </details>
      {entries.length === 0 ? (
        <p className="text-muted-foreground">{t(a.empty)}</p>
      ) : (
        <ul className="grid gap-4" data-testid="admin-faq">
          {entries.map((e) => (
            <li key={e.id} className={card}>
              <p className="font-semibold">{e.questionAo}</p>
              <p className="text-muted-foreground text-xs">
                <span className="font-mono">{e.key}</span> · {e.area} · {t(a.options[e.status])}
              </p>
              <details>
                <summary className="text-primary cursor-pointer text-sm">
                  {a.edit} · {t(a.version)} {e.version}
                </summary>
                <ActionForm
                  id={`faq-${e.id}`}
                  action={saveFaqAction}
                  submit={a.save}
                  sending={sending}
                  hidden={{ id: e.id, version: String(e.version) }}
                  fields={fields(e)}
                />
              </details>
            </li>
          ))}
        </ul>
      )}
      <section className={card} aria-labelledby="faq-votos">
        <h2 id="faq-votos" className="text-lg font-semibold">
          {t(a.votes)}
        </h2>
        {votes.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(a.empty)}</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th scope="col">FAQ</th>
                <th scope="col">{t(a.m.faqUseful)}</th>
                <th scope="col">{t(a.m.faqNotUseful)}</th>
              </tr>
            </thead>
            <tbody>
              {votes.map((v) => (
                <tr key={v.key} className="border-border border-t">
                  <td className="py-1 font-mono">{v.key}</td>
                  <td>{v.useful}</td>
                  <td>{v.notUseful}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
